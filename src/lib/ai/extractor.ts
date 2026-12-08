import { randomUUID } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { eq, asc } from 'drizzle-orm';
import type { AppDatabase } from '@/db';
import {
  worlds,
  eras,
  entities,
  docBindings,
  openQuestions,
  syncProposals,
  syncProposalDocWrites,
} from '@/db/schema';
import { getEnv } from '@/lib/env';
import {
  detectCanonSeverity,
  isValidCanonStatus,
  type CanonStatus,
} from '@/lib/canon/protocol';
import { formatHubEntryBlock, DEFAULT_HUB_TAB_TITLE } from '@/lib/docs-sync';
import {
  EXTRACTION_RESULT_JSON_SCHEMA,
  ExtractionResultSchema,
  type CanonConflict,
  type EntityUpsertInput,
  type ExtractionResult,
  type SyncProposalDocWriteRecord,
  type SyncProposalWithWrites,
} from './schemas';

export interface ExtractorEntityContext {
  id: string;
  name: string;
  type: string;
  aliases: string[];
  canonStatus: CanonStatus;
  summary: string;
}

export interface ExtractorDocBindingContext {
  id: string;
  googleDocId: string;
  title: string;
  role: string;
  defaultEntityTypes: string[];
}

export interface ExtractorQuestionContext {
  id: string;
  code: string | null;
  question: string;
  status: string;
}

export interface ExtractorEntitySourceContext {
  id: string;
  entityId: string;
  entityName: string;
  docBindingId: string;
  excerptMd: string;
  canonStatus: string;
}

export interface ExtractStructuredUpdateInput {
  mode: 'HUB_INPUT' | 'GOOGLE_DOC_DIFF' | 'QUESTION_RESOLUTION';
  worldName: string;
  rawText: string;
  eras: Array<{ code: string; name: string; sortOrder: number }>;
  canonProtocol: Array<{ key: string; label: string; description: string }>;
  entities: ExtractorEntityContext[];
  docBindings: ExtractorDocBindingContext[];
  openQuestions: ExtractorQuestionContext[];
  linkedQuestion?: ExtractorQuestionContext | null;
  entitySources?: ExtractorEntitySourceContext[];
  diffContext?: {
    docBindingId: string;
    googleDocId: string;
    docTitle: string;
    removedLines: string[];
    addedLines: string[];
    summaryPatch: string;
    previousText?: string;
    currentText?: string;
  };
}

export interface TextExtractorClient {
  extract(input: ExtractStructuredUpdateInput): Promise<ExtractionResult>;
}

/**
 * Normalizes an entity name or alias for fuzzy matching across casing, diacritics,
 * spacing, and punctuation (e.g., "Stone Haven" === "Stonehaven").
 */
export function normalizeEntityLookupKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/**
 * Produces a clean URL/DB slug from an entity name.
 */
export function slugifyEntityName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'entidade';
}

export function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function buildSystemInstruction(input: ExtractStructuredUpdateInput): string {
  return [
    `Você é o extrator canônico estruturado do mundo "${input.worldName}" (Alberon Hub).`,
    'Regras obrigatórias:',
    '1. NUNCA invente datas, coordenadas ou detalhes de lore ausentes; preserve lacunas com canonStatus "INCERTO" e datePrecision "UNDATED" / "ERA_ONLY" / "YEAR_ONLY" conforme apropriado.',
    '2. Preserve rigorosamente canonStatus ("CONFIRMADO", "INFERIDO", "TRADIÇÃO", "INCERTO", "CAMPANHA") e isSecret.',
    '3. Sempre reutilize existingEntityId quando uma entidade corresponder a uma entidade existente (por nome, variação de espaçamento/acento ou alias).',
    '4. Se a atualização contradizer ou alterar um fato "CONFIRMADO", registre em canonConflicts com severity "CONFLICT" (ou "WARNING" para níveis inferiores).',
    '5. Em modo HUB_INPUT ou QUESTION_RESOLUTION, gere docWrites[] para os docBindings[].id apropriados (ex.: sessões para ALBERON (SESSÕES), geografia/assentamentos para Atlas de Alberon (Hub), respostas para Questões em Aberto).',
    '6. Em modo GOOGLE_DOC_DIFF, analise diffContext e entitySources; se um trecho da Aba 1 foi removido ou retratado, proponha archiveReason na entidade afetada em vez de exclusão silenciosa, e retorne docWrites: [].',
  ].join('\n');
}

function buildUserPrompt(input: ExtractStructuredUpdateInput): string {
  const payload = {
    mode: input.mode,
    rawText: input.rawText,
    eras: input.eras,
    canonProtocol: input.canonProtocol,
    existingEntities: input.entities,
    docBindings: input.docBindings,
    openQuestions: input.openQuestions,
    linkedQuestion: input.linkedQuestion ?? null,
    entitySources: input.entitySources ?? [],
    diffContext: input.diffContext ?? null,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Creates a @google/genai backed TextExtractorClient using GEMINI_TEXT_MODEL.
 */
export function createGeminiTextExtractorClient(options?: {
  apiKey?: string;
  model?: string;
}): TextExtractorClient {
  const env = getEnv();
  const apiKey = options?.apiKey ?? env.GEMINI_API_KEY;
  const model = options?.model ?? env.GEMINI_TEXT_MODEL;

  return {
    async extract(input: ExtractStructuredUpdateInput): Promise<ExtractionResult> {
      if (!apiKey) {
        throw new Error(
          'GEMINI_API_KEY is required to run structured lore extraction.'
        );
      }

      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model,
        contents: buildUserPrompt(input),
        config: {
          systemInstruction: buildSystemInstruction(input),
          responseMimeType: 'application/json',
          responseJsonSchema: EXTRACTION_RESULT_JSON_SCHEMA,
          temperature: 0.1,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty extraction response.');
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch (err) {
        throw new Error(
          `Gemini extraction returned invalid JSON: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }

      return ExtractionResultSchema.parse(parsed);
    },
  };
}

export interface WorldEntityLookupRow {
  id: string;
  name: string;
  aliasesJson: string;
  canonStatus: string;
}

/**
 * Resolves incoming entitiesToUpsert against existing world entities via fuzzy
 * lookup (ignoring case, diacritics, punctuation, and whitespace), deduplicates
 * repeated entries in the same batch, and preserves/augments canon conflicts.
 */
export function resolveEntitiesAndConflicts(
  extraction: ExtractionResult,
  existingEntities: readonly WorldEntityLookupRow[]
): ExtractionResult {
  const byId = new Map<string, WorldEntityLookupRow>();
  const byKey = new Map<string, WorldEntityLookupRow>();

  for (const entity of existingEntities) {
    byId.set(entity.id, entity);
    const nameKey = normalizeEntityLookupKey(entity.name);
    if (nameKey && !byKey.has(nameKey)) {
      byKey.set(nameKey, entity);
    }
    const aliases = safeJsonParse<string[]>(entity.aliasesJson, []);
    for (const alias of aliases) {
      const aliasKey = normalizeEntityLookupKey(alias);
      if (aliasKey && !byKey.has(aliasKey)) {
        byKey.set(aliasKey, entity);
      }
    }
  }

  const deduped = new Map<string, EntityUpsertInput>();

  for (const item of extraction.entitiesToUpsert) {
    let matched: WorldEntityLookupRow | undefined;
    if (item.existingEntityId && byId.has(item.existingEntityId)) {
      matched = byId.get(item.existingEntityId);
    }
    if (!matched) {
      matched = byKey.get(normalizeEntityLookupKey(item.name));
    }
    if (!matched && item.aliases) {
      for (const alias of item.aliases) {
        matched = byKey.get(normalizeEntityLookupKey(alias));
        if (matched) break;
      }
    }

    const resolvedId = matched ? matched.id : null;
    const dedupeKey = resolvedId
      ? `id:${resolvedId}`
      : `name:${normalizeEntityLookupKey(item.name)}`;

    const prev = deduped.get(dedupeKey);
    if (!prev) {
      deduped.set(dedupeKey, {
        ...item,
        existingEntityId: resolvedId,
        aliases: Array.from(new Set(item.aliases ?? [])),
      });
    } else {
      const mergedNotes = [prev.hubNoteMd.trim(), item.hubNoteMd.trim()]
        .filter(Boolean)
        .filter((val, idx, arr) => arr.indexOf(val) === idx)
        .join('\n\n');
      deduped.set(dedupeKey, {
        ...prev,
        aliases: Array.from(
          new Set([...(prev.aliases ?? []), ...(item.aliases ?? [])])
        ),
        summary: item.summary.trim() || prev.summary,
        hubNoteMd: mergedNotes,
        isSecret: prev.isSecret || item.isSecret,
        archiveReason: item.archiveReason ?? prev.archiveReason ?? null,
      });
    }
  }

  const resolvedEntities = Array.from(deduped.values());
  const conflicts: CanonConflict[] = [...extraction.canonConflicts];
  const existingConflictKeys = new Set(
    conflicts.map((c) => normalizeEntityLookupKey(c.entityName))
  );

  for (const item of resolvedEntities) {
    if (!item.existingEntityId) continue;
    const existing = byId.get(item.existingEntityId);
    if (!existing || !isValidCanonStatus(existing.canonStatus)) continue;

    const statusDowngradeOrChange =
      existing.canonStatus === 'CONFIRMADO' &&
      item.canonStatus !== 'CONFIRMADO';
    const hasArchiveReason = Boolean(item.archiveReason?.trim());

    if (
      (statusDowngradeOrChange || hasArchiveReason) &&
      !existingConflictKeys.has(normalizeEntityLookupKey(item.name))
    ) {
      conflicts.push({
        severity: detectCanonSeverity(existing.canonStatus, item.canonStatus),
        entityName: existing.name,
        existingCanonStatus: existing.canonStatus,
        message: hasArchiveReason
          ? `Remoção/arquivamento proposto para registro ${existing.canonStatus}: ${item.archiveReason}`
          : `Atualização propõe alterar canon_status de ${existing.canonStatus} para ${item.canonStatus}.`,
      });
      existingConflictKeys.add(normalizeEntityLookupKey(item.name));
    }
  }

  return {
    ...extraction,
    entitiesToUpsert: resolvedEntities,
    canonConflicts: conflicts,
  };
}

function resolveDocBinding<
  T extends { id: string; googleDocId: string; title: string },
>(targetDocBindingId: string, bindings: readonly T[]): T | undefined {
  const byExactId = bindings.find((b) => b.id === targetDocBindingId);
  if (byExactId) return byExactId;

  const byGoogleDocId = bindings.find(
    (b) => b.googleDocId === targetDocBindingId
  );
  if (byGoogleDocId) return byGoogleDocId;

  const targetKey = normalizeEntityLookupKey(targetDocBindingId);
  return bindings.find((b) => normalizeEntityLookupKey(b.title) === targetKey);
}

export interface AnalyzeFreeformUpdateParams {
  db: AppDatabase;
  worldId: string;
  text: string;
  linkedQuestionId?: string;
  aiClient?: TextExtractorClient;
}

/**
 * Fluxo A Step 1: extracts structured mutations & 1:N Doc writes from freeform text
 * and persists a PENDING sync_proposal with sync_proposal_doc_writes children.
 */
export async function analyzeFreeformUpdate(
  params: AnalyzeFreeformUpdateParams
): Promise<SyncProposalWithWrites> {
  const { db, worldId, text, linkedQuestionId } = params;
  const trimmedText = text.trim();
  if (!trimmedText) {
    throw new Error('Update text must not be empty.');
  }

  const [world] = await db
    .select()
    .from(worlds)
    .where(eq(worlds.id, worldId))
    .limit(1);
  if (!world) {
    throw new Error(`World not found: ${worldId}`);
  }

  const [worldEras, worldEntities, worldBindings, worldQuestions] =
    await Promise.all([
      db
        .select()
        .from(eras)
        .where(eq(eras.worldId, worldId))
        .orderBy(asc(eras.sortOrder)),
      db.select().from(entities).where(eq(entities.worldId, worldId)),
      db.select().from(docBindings).where(eq(docBindings.worldId, worldId)),
      db.select().from(openQuestions).where(eq(openQuestions.worldId, worldId)),
    ]);

  const linkedQuestion = linkedQuestionId
    ? worldQuestions.find((q) => q.id === linkedQuestionId) ?? null
    : null;

  const aiClient = params.aiClient ?? createGeminiTextExtractorClient();
  const rawExtraction = await aiClient.extract({
    mode: linkedQuestionId ? 'QUESTION_RESOLUTION' : 'HUB_INPUT',
    worldName: world.name,
    rawText: trimmedText,
    eras: worldEras.map((e) => ({
      code: e.code,
      name: e.name,
      sortOrder: e.sortOrder,
    })),
    canonProtocol: safeJsonParse<
      Array<{ key: string; label: string; description: string }>
    >(world.canonProtocolJson, []),
    entities: worldEntities.map((e) => ({
      id: e.id,
      name: e.name,
      type: e.type,
      aliases: safeJsonParse<string[]>(e.aliasesJson, []),
      canonStatus: isValidCanonStatus(e.canonStatus)
        ? e.canonStatus
        : 'INCERTO',
      summary: e.summary,
    })),
    docBindings: worldBindings.map((b) => ({
      id: b.id,
      googleDocId: b.googleDocId,
      title: b.title,
      role: b.role,
      defaultEntityTypes: safeJsonParse<string[]>(
        b.defaultEntityTypesJson,
        []
      ),
    })),
    openQuestions: worldQuestions.map((q) => ({
      id: q.id,
      code: q.code,
      question: q.question,
      status: q.status,
    })),
    linkedQuestion: linkedQuestion
      ? {
          id: linkedQuestion.id,
          code: linkedQuestion.code,
          question: linkedQuestion.question,
          status: linkedQuestion.status,
        }
      : null,
  });

  const validated = ExtractionResultSchema.parse(rawExtraction);
  const resolved = resolveEntitiesAndConflicts(validated, worldEntities);

  const now = new Date().toISOString();
  const proposalId = randomUUID();
  const origin: SyncProposalWithWrites['origin'] = linkedQuestionId
    ? 'QUESTION_RESOLUTION'
    : 'HUB_INPUT';

  const docWriteRows: SyncProposalDocWriteRecord[] = resolved.docWrites.map(
    (write) => {
      const binding = resolveDocBinding(
        write.targetDocBindingId,
        worldBindings
      );
      if (!binding) {
        throw new Error(
          `Unknown targetDocBindingId in extraction output: ${write.targetDocBindingId}`
        );
      }

      const hubEntryUuid = randomUUID();
      const proposedDocAppendMd = formatHubEntryBlock({
        uuid: hubEntryUuid,
        isoTimestamp: now,
        canonStatus: write.canonStatus,
        title: write.entryTitle,
        bodyMarkdown: write.bodyMarkdown,
      });

      return {
        id: randomUUID(),
        proposalId,
        targetDocId: binding.googleDocId,
        targetTabTitle: binding.hubTabTitle || DEFAULT_HUB_TAB_TITLE,
        hubEntryUuid,
        proposedDocAppendMd,
        applyStatus: 'PENDING',
        docRevisionAfter: null,
        errorMessage: null,
      };
    }
  );

  await db.transaction(async (tx) => {
    await tx.insert(syncProposals).values({
      id: proposalId,
      worldId,
      origin,
      rawInput: trimmedText,
      proposedMutationsJson: JSON.stringify(resolved),
      canonConflictsJson: JSON.stringify(resolved.canonConflicts),
      status: 'PENDING',
      createdAt: now,
      resolvedAt: null,
    });

    if (docWriteRows.length > 0) {
      await tx.insert(syncProposalDocWrites).values(docWriteRows);
    }
  });

  return {
    id: proposalId,
    worldId,
    origin,
    rawInput: trimmedText,
    proposedMutations: resolved,
    canonConflicts: resolved.canonConflicts,
    status: 'PENDING',
    createdAt: now,
    resolvedAt: null,
    docWrites: docWriteRows,
  };
}
