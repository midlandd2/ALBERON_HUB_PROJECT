import { createHash, randomUUID } from 'node:crypto';
import { eq, and, asc, inArray } from 'drizzle-orm';
import type { AppDatabase } from '@/db';
import {
  worlds,
  eras,
  entities,
  entitySources,
  openQuestions,
  docBindings,
  syncProposals,
  syncProposalDocWrites,
  syncAuditLog,
} from '@/db/schema';
import { isValidCanonStatus } from '@/lib/canon/protocol';
import {
  computeAba1Diff,
  DEFAULT_HUB_TAB_TITLE,
  stripKnownHubEntries,
  type DocsSyncAdapter,
} from '@/lib/docs-sync';
import {
  createGeminiTextExtractorClient,
  resolveEntitiesAndConflicts,
  safeJsonParse,
  type TextExtractorClient,
} from '@/lib/ai/extractor';
import {
  ExtractionResultSchema,
  type GoogleDocDiffRawInput,
  type SyncProposalWithWrites,
} from '@/lib/ai/schemas';

export interface PullDocsParams {
  db: AppDatabase;
  worldId: string;
  docsAdapter: DocsSyncAdapter;
  docBindingIds?: string[];
  aiClient?: TextExtractorClient;
}

export interface PullDocsResult {
  checkedDocs: number;
  changedDocs: number;
  createdProposals: SyncProposalWithWrites[];
}

function normalizeTextForHash(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .filter((line) => line.trim().length > 0)
    .join('\n');
}

export function hashSemanticText(text: string): string {
  return createHash('sha256')
    .update(normalizeTextForHash(text), 'utf8')
    .digest('hex');
}

async function collectKnownHubEntryUuids(
  db: AppDatabase,
  worldId: string
): Promise<Set<string>> {
  const knownUuids = new Set<string>();

  const appliedWrites = await db
    .select({ hubEntryUuid: syncProposalDocWrites.hubEntryUuid })
    .from(syncProposalDocWrites)
    .innerJoin(
      syncProposals,
      eq(syncProposalDocWrites.proposalId, syncProposals.id)
    )
    .where(
      and(
        eq(syncProposals.worldId, worldId),
        eq(syncProposalDocWrites.applyStatus, 'APPLIED')
      )
    );

  for (const row of appliedWrites) {
    if (row.hubEntryUuid) {
      knownUuids.add(row.hubEntryUuid);
    }
  }

  const auditRows = await db
    .select({ resultsJson: syncAuditLog.resultsJson })
    .from(syncAuditLog)
    .where(eq(syncAuditLog.worldId, worldId));

  for (const row of auditRows) {
    const parsed = safeJsonParse<{
      appliedHubEntryUuids?: string[];
      hubEntryUuids?: string[];
    }>(row.resultsJson, {});
    for (const uuid of parsed.appliedHubEntryUuids ?? []) {
      if (uuid) knownUuids.add(uuid);
    }
    for (const uuid of parsed.hubEntryUuids ?? []) {
      if (uuid) knownUuids.add(uuid);
    }
  }

  return knownUuids;
}

/**
 * Fluxo B: Reads bound Google Docs, strips known HUB-ENTRY blocks in Registros do Hub,
 * diffs Aba 1 against lastSyncedText, and creates PENDING GOOGLE_DOC_DIFF proposals
 * without deleting or overwriting Hub DB records before user confirmation.
 */
export async function pullDocsForWorld(
  params: PullDocsParams
): Promise<PullDocsResult> {
  const { db, worldId, docsAdapter, docBindingIds } = params;

  const [world] = await db
    .select()
    .from(worlds)
    .where(eq(worlds.id, worldId))
    .limit(1);

  if (!world) {
    throw new Error(`World not found: ${worldId}`);
  }

  const targetBindings =
    docBindingIds && docBindingIds.length > 0
      ? await db
          .select()
          .from(docBindings)
          .where(
            and(
              eq(docBindings.worldId, worldId),
              inArray(docBindings.id, docBindingIds)
            )
          )
      : await db
          .select()
          .from(docBindings)
          .where(eq(docBindings.worldId, worldId));

  if (targetBindings.length === 0) {
    return { checkedDocs: 0, changedDocs: 0, createdProposals: [] };
  }

  const [
    knownUuids,
    worldEras,
    worldEntities,
    allBindings,
    worldQuestions,
    pendingDiffProposals,
  ] = await Promise.all([
    collectKnownHubEntryUuids(db, worldId),
    db
      .select()
      .from(eras)
      .where(eq(eras.worldId, worldId))
      .orderBy(asc(eras.sortOrder)),
    db.select().from(entities).where(eq(entities.worldId, worldId)),
    db.select().from(docBindings).where(eq(docBindings.worldId, worldId)),
    db.select().from(openQuestions).where(eq(openQuestions.worldId, worldId)),
    db
      .select()
      .from(syncProposals)
      .where(
        and(
          eq(syncProposals.worldId, worldId),
          eq(syncProposals.origin, 'GOOGLE_DOC_DIFF'),
          eq(syncProposals.status, 'PENDING')
        )
      ),
  ]);

  const entityNameById = new Map(worldEntities.map((e) => [e.id, e.name]));
  const existingPendingHashes = new Set<string>();
  for (const prop of pendingDiffProposals) {
    const parsed = safeJsonParse<Partial<GoogleDocDiffRawInput> | null>(
      prop.rawInput,
      null
    );
    if (parsed?.docBindingId && parsed?.newHash) {
      existingPendingHashes.add(`${parsed.docBindingId}::${parsed.newHash}`);
    }
  }

  let aiClient: TextExtractorClient | null = params.aiClient ?? null;
  let checkedDocs = 0;
  let changedDocs = 0;
  const createdProposals: SyncProposalWithWrites[] = [];

  for (const binding of targetBindings) {
    checkedDocs += 1;

    if (binding.lastSyncedHash) {
      const meta = await docsAdapter.getDocMetadata(binding.googleDocId);
      const hasComparableModTime = Boolean(
        meta.modifiedTime && binding.lastModifiedTime
      );
      const hasComparableRev = Boolean(
        meta.revisionId && binding.lastRevisionId
      );
      const modTimeMatches =
        !hasComparableModTime ||
        meta.modifiedTime === binding.lastModifiedTime;
      const revMatches =
        !hasComparableRev || meta.revisionId === binding.lastRevisionId;
      if (
        (hasComparableModTime || hasComparableRev) &&
        modTimeMatches &&
        revMatches
      ) {
        continue;
      }
    }

    const snapshot = await docsAdapter.readDocWithTabs(binding.googleDocId);
    const aba1Tab = snapshot.tabs[0];
    const aba1Text = aba1Tab?.text ?? '';

    const hubTab = snapshot.tabs.find(
      (tab, idx) =>
        idx > 0 &&
        ((binding.hubTabId && tab.tabId === binding.hubTabId) ||
          tab.title.trim().toLowerCase() ===
            (binding.hubTabTitle || DEFAULT_HUB_TAB_TITLE)
              .trim()
              .toLowerCase())
    );

    const strippedHub = stripKnownHubEntries(hubTab?.text ?? '', knownUuids);
    const previousAba1 = binding.lastSyncedText ?? '';
    const aba1Diff = computeAba1Diff(previousAba1, aba1Text);

    const hasManualHubAdditions = strippedHub.cleanedText.length > 0;
    const newHash = hashSemanticText(
      hasManualHubAdditions
        ? `${aba1Text}\n${strippedHub.cleanedText}`
        : aba1Text
    );

    const syncMetadataIfUnchangedHash = async () => {
      const nextRevisionId = snapshot.revisionId ?? binding.lastRevisionId;
      const nextModifiedTime =
        snapshot.modifiedTime ?? binding.lastModifiedTime;
      if (
        binding.lastSyncedHash &&
        binding.lastSyncedHash === newHash &&
        (nextRevisionId !== binding.lastRevisionId ||
          nextModifiedTime !== binding.lastModifiedTime)
      ) {
        await db
          .update(docBindings)
          .set({
            lastRevisionId: nextRevisionId,
            lastModifiedTime: nextModifiedTime,
          })
          .where(eq(docBindings.id, binding.id));
      }
    };

    if (!aba1Diff.hasChanges && !hasManualHubAdditions) {
      await syncMetadataIfUnchangedHash();
      continue;
    }

    if (binding.lastSyncedHash === newHash) {
      await syncMetadataIfUnchangedHash();
      continue;
    }
    const dedupeKey = `${binding.id}::${newHash}`;
    if (existingPendingHashes.has(dedupeKey)) {
      continue;
    }

    changedDocs += 1;

    const sourcesForBinding = await db
      .select()
      .from(entitySources)
      .where(
        and(
          eq(entitySources.worldId, worldId),
          eq(entitySources.docBindingId, binding.id)
        )
      );

    if (!aiClient) {
      aiClient = createGeminiTextExtractorClient();
    }

    const diffRawInput: GoogleDocDiffRawInput = {
      type: 'GOOGLE_DOC_DIFF',
      docBindingId: binding.id,
      googleDocId: binding.googleDocId,
      docTitle: binding.title,
      revisionId: snapshot.revisionId,
      modifiedTime: snapshot.modifiedTime,
      newHash,
      newAba1Text: aba1Text,
      summaryPatch: aba1Diff.summaryPatch,
      removedLines: aba1Diff.removedLines,
      addedLines: aba1Diff.addedLines,
      ...(hasManualHubAdditions
        ? { manualHubNotes: strippedHub.cleanedText }
        : {}),
    };

    const rawTextSummary = [
      `Documento: ${binding.title} (${binding.googleDocId})`,
      aba1Diff.summaryPatch
        ? `Alterações na Aba 1:\n${aba1Diff.summaryPatch}`
        : '',
      hasManualHubAdditions
        ? `Notas manuais em Registros do Hub:\n${strippedHub.cleanedText}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const rawExtraction = await aiClient.extract({
      mode: 'GOOGLE_DOC_DIFF',
      worldName: world.name,
      rawText: rawTextSummary,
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
      docBindings: allBindings.map((b) => ({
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
      entitySources: sourcesForBinding.map((src) => ({
        id: src.id,
        entityId: src.entityId,
        entityName: entityNameById.get(src.entityId) ?? src.entityId,
        docBindingId: src.docBindingId,
        excerptMd: src.excerptMd,
        canonStatus: src.canonStatus,
      })),
      diffContext: {
        docBindingId: binding.id,
        googleDocId: binding.googleDocId,
        docTitle: binding.title,
        removedLines: aba1Diff.removedLines,
        addedLines: aba1Diff.addedLines,
        summaryPatch: aba1Diff.summaryPatch,
        previousText: previousAba1,
        currentText: aba1Text,
      },
    });

    const validated = ExtractionResultSchema.parse(rawExtraction);
    const resolved = resolveEntitiesAndConflicts(
      { ...validated, docWrites: [] },
      worldEntities
    );

    const now = new Date().toISOString();
    const proposalId = randomUUID();
    const serializedRawInput = JSON.stringify(diffRawInput);

    await db.insert(syncProposals).values({
      id: proposalId,
      worldId,
      origin: 'GOOGLE_DOC_DIFF',
      rawInput: serializedRawInput,
      proposedMutationsJson: JSON.stringify(resolved),
      canonConflictsJson: JSON.stringify(resolved.canonConflicts),
      status: 'PENDING',
      createdAt: now,
      resolvedAt: null,
    });

    existingPendingHashes.add(dedupeKey);

    createdProposals.push({
      id: proposalId,
      worldId,
      origin: 'GOOGLE_DOC_DIFF',
      rawInput: serializedRawInput,
      proposedMutations: resolved,
      canonConflicts: resolved.canonConflicts,
      status: 'PENDING',
      createdAt: now,
      resolvedAt: null,
      docWrites: [],
    });
  }

  return {
    checkedDocs,
    changedDocs,
    createdProposals,
  };
}
