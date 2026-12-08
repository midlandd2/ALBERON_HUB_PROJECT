import { randomUUID } from 'node:crypto';
import { GoogleGenAI, Modality } from '@google/genai';
import { and, eq, or } from 'drizzle-orm';
import type { AppDatabase } from '@/db';
import {
  entities,
  entityEraStates,
  entityRelations,
  entitySources,
  eras,
  maps,
} from '@/db/schema';
import { getContainmentChildEntityId } from '@/lib/atlas/helpers';
import { getEnv } from '@/lib/env';
import type { StorageAdapter } from '@/lib/storage';

const GROUNDED_CANON_STATUSES = new Set(['CONFIRMADO', 'CAMPANHA']);

export class EntityNotFoundError extends Error {
  constructor(entityId: string) {
    super(`Entity not found: ${entityId}`);
    this.name = 'EntityNotFoundError';
  }
}

export interface ImageGenerationInput {
  prompt: string;
  kind: 'region' | 'city_panorama';
  entityName: string;
}

export interface GeneratedImageOutput {
  data: Buffer;
  contentType: string;
  width: number;
  height: number;
}

export interface ImageGeneratorClient {
  generate(input: ImageGenerationInput): Promise<GeneratedImageOutput>;
}

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readPngDimensions(
  data: Buffer
): { width: number; height: number } | null {
  if (data.length < 24) {
    return null;
  }
  if (!data.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return null;
  }
  const ihdr = data.subarray(12, 16).toString('ascii');
  if (ihdr !== 'IHDR') {
    return null;
  }
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  if (width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

/**
 * Creates a @google/genai backed ImageGeneratorClient using GEMINI_IMAGE_MODEL.
 */
export function createGeminiImageGeneratorClient(options?: {
  apiKey?: string;
  model?: string;
}): ImageGeneratorClient {
  const env = getEnv();
  const apiKey = options?.apiKey ?? env.GEMINI_API_KEY;
  const model = options?.model ?? env.GEMINI_IMAGE_MODEL;

  return {
    async generate(input: ImageGenerationInput): Promise<GeneratedImageOutput> {
      if (!apiKey) {
        throw new Error(
          'GEMINI_API_KEY is required to generate regional maps or city panoramas.'
        );
      }

      const ai = new GoogleGenAI({ apiKey });

      if (model.toLowerCase().startsWith('imagen')) {
        const response = await ai.models.generateImages({
          model,
          prompt: input.prompt,
          config: {
            numberOfImages: 1,
            outputMimeType: 'image/png',
            aspectRatio: '4:3',
          },
        });
        const imageBytes = response.generatedImages?.[0]?.image?.imageBytes;
        if (!imageBytes) {
          throw new Error('Imagen returned no image bytes.');
        }
        const data = Buffer.from(imageBytes, 'base64');
        const dims = readPngDimensions(data) ?? { width: 1024, height: 768 };
        return {
          data,
          contentType: 'image/png',
          width: dims.width,
          height: dims.height,
        };
      }

      const response = await ai.models.generateContent({
        model,
        contents: input.prompt,
        config: {
          responseModalities: [Modality.IMAGE],
        },
      });

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const imagePart = parts.find((part) => part.inlineData?.data);
      const b64Data = imagePart?.inlineData?.data;
      if (!b64Data) {
        throw new Error('Gemini image generation returned no inline image data.');
      }

      const data = Buffer.from(b64Data, 'base64');
      const contentType = imagePart?.inlineData?.mimeType || 'image/png';
      const dims = readPngDimensions(data) ?? { width: 1024, height: 768 };

      return {
        data,
        contentType,
        width: dims.width,
        height: dims.height,
      };
    },
  };
}

export interface GenerateRegionOrCityVisualParams {
  db: AppDatabase;
  storage: StorageAdapter;
  worldId: string;
  entityId: string;
  kind: 'region' | 'city_panorama';
  parentMapId?: string;
  aiClient?: ImageGeneratorClient;
}

export interface GeneratedMapRecord {
  id: string;
  worldId: string;
  parentMapId: string | null;
  regionEntityId: string | null;
  kind: 'continent' | 'region' | 'city_panorama';
  title: string;
  assetKey: string;
  assetUrl: string;
  width: number;
  height: number;
  eraId: string | null;
  yearSnapshot: number | null;
  generatedByAi: number;
  promptSnapshot: string | null;
}

/**
 * Generates an on-demand regional map or city panorama strictly from CONFIRMADO
 * and CAMPANHA facts of the target entity and its confirmed child settlements,
 * stores the image via StorageAdapter, and registers a child map in `maps`.
 */
export async function generateRegionOrCityVisual(
  params: GenerateRegionOrCityVisualParams
): Promise<GeneratedMapRecord> {
  const { db, storage, worldId, entityId, kind, parentMapId } = params;

  const [entity] = await db
    .select()
    .from(entities)
    .where(and(eq(entities.id, entityId), eq(entities.worldId, worldId)))
    .limit(1);

  if (!entity) {
    throw new EntityNotFoundError(entityId);
  }

  const [
    worldEras,
    entitySourceRows,
    entityStateRows,
    relatedRows,
    worldEntities,
  ] = await Promise.all([
    db.select().from(eras).where(eq(eras.worldId, worldId)),
    db
      .select()
      .from(entitySources)
      .where(
        and(
          eq(entitySources.worldId, worldId),
          eq(entitySources.entityId, entityId)
        )
      ),
    db
      .select()
      .from(entityEraStates)
      .where(
        and(
          eq(entityEraStates.worldId, worldId),
          eq(entityEraStates.entityId, entityId)
        )
      ),
    db
      .select()
      .from(entityRelations)
      .where(
        and(
          eq(entityRelations.worldId, worldId),
          or(
            eq(entityRelations.fromEntityId, entityId),
            eq(entityRelations.toEntityId, entityId)
          )
        )
      ),
    db.select().from(entities).where(eq(entities.worldId, worldId)),
  ]);

  const eraById = new Map(worldEras.map((e) => [e.id, e]));
  const entityById = new Map(worldEntities.map((e) => [e.id, e]));

  const factLines: string[] = [];

  if (GROUNDED_CANON_STATUSES.has(entity.canonStatus)) {
    if (entity.summary.trim()) {
      factLines.push(`Resumo [${entity.canonStatus}]: ${entity.summary.trim()}`);
    }
    if (entity.hubNotesMd.trim()) {
      factLines.push(
        `Registros do Hub [${entity.canonStatus}]: ${entity.hubNotesMd.trim()}`
      );
    }
  }

  for (const src of entitySourceRows) {
    if (!GROUNDED_CANON_STATUSES.has(src.canonStatus)) continue;
    const excerpt = src.excerptMd.trim();
    if (excerpt) {
      factLines.push(`Fonte [${src.canonStatus}]: ${excerpt}`);
    }
  }

  for (const state of entityStateRows) {
    if (!GROUNDED_CANON_STATUSES.has(state.canonStatus)) continue;
    const eraCode = eraById.get(state.eraId)?.code ?? '';
    const period =
      state.yearFrom !== null && state.yearFrom !== undefined
        ? `${state.yearFrom} ${eraCode}`.trim()
        : eraCode;
    const notesPart = state.notes?.trim() ? ` — ${state.notes.trim()}` : '';
    factLines.push(
      `Estado [${state.canonStatus}] (${period}): ${state.statusLabel}${notesPart}`
    );
  }

  const childSettlementIds = new Set<string>();
  for (const rel of relatedRows) {
    if (!GROUNDED_CANON_STATUSES.has(rel.canonStatus)) continue;
    const childId = getContainmentChildEntityId(rel, entityId);
    if (childId) {
      childSettlementIds.add(childId);
    }
  }

  const childLines: string[] = [];
  for (const childId of childSettlementIds) {
    const child = entityById.get(childId);
    if (!child || !GROUNDED_CANON_STATUSES.has(child.canonStatus)) {
      continue;
    }
    if (child.type !== 'settlement' && child.type !== 'region') {
      continue;
    }
    const detail = child.summary.trim() || child.hubNotesMd.trim();
    childLines.push(
      detail
        ? `- ${child.name} (${child.type}, ${child.canonStatus}): ${detail}`
        : `- ${child.name} (${child.type}, ${child.canonStatus})`
    );
  }

  const styleDirective =
    kind === 'region'
      ? 'Hand-drawn fantasy regional cartographic map illustration, parchment texture, crisp inked coastlines, terrain relief, roads, and settlement markers, matching the Alberon atlas style.'
      : 'Detailed fantasy architectural city panorama illustration, painted concept art vista, atmospheric lighting, medieval-renaissance worldbuilding.';

  const promptSections = [
    styleDirective,
    `Target: ${entity.name} (${entity.type}, kind=${kind}).`,
    'Constraint: Depict ONLY the CONFIRMADO and CAMPANHA facts listed below. Do NOT invent unconfirmed lore, rumors, or missing landmarks.',
    factLines.length > 0
      ? `Confirmed & Campaign Facts:\n${factLines.map((l) => `- ${l}`).join('\n')}`
      : 'Confirmed & Campaign Facts:\n- Keep terrain natural and uncluttered; no speculative landmarks.',
  ];

  if (childLines.length > 0) {
    promptSections.push(
      `Confirmed & Campaign Child Settlements:\n${childLines.join('\n')}`
    );
  }

  const prompt = promptSections.join('\n\n');
  const aiClient = params.aiClient ?? createGeminiImageGeneratorClient();
  const generated = await aiClient.generate({
    prompt,
    kind,
    entityName: entity.name,
  });

  const mapId = randomUUID();
  const ext = generated.contentType.includes('jpeg')
    ? 'jpg'
    : generated.contentType.includes('webp')
      ? 'webp'
      : 'png';
  const assetKey = `worlds/${worldId}/maps/${mapId}.${ext}`;
  const storedKey = await storage.put(
    assetKey,
    generated.data,
    generated.contentType
  );

  const title =
    kind === 'region'
      ? `Mapa Regional: ${entity.name}`
      : `Panorama: ${entity.name}`;

  const row = {
    id: mapId,
    worldId,
    parentMapId: parentMapId ?? null,
    regionEntityId: entity.id,
    kind,
    title,
    assetKey: storedKey,
    width: generated.width,
    height: generated.height,
    eraId: null,
    yearSnapshot: null,
    generatedByAi: 1,
    promptSnapshot: prompt,
  };

  await db.insert(maps).values(row);

  return {
    ...row,
    assetUrl: storage.getPublicUrl(storedKey),
  };
}
