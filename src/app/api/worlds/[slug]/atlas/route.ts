import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import {
  entities,
  entityEraStates,
  eras,
  mapMarkers,
  mapRegions,
  maps,
  timelineEvents,
} from '@/db/schema';
import { safeJsonParse } from '@/lib/ai/extractor';
import {
  DEFAULT_FACTION_PALETTE,
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';
import {
  buildTimeCheckpoints,
  resolveEntityStateAtCheckpoint,
  type MapCheckpoint,
} from '@/lib/domain/checkpoints';

function parseOptionalIntParam(
  raw: string | null,
  name: string
): number | null {
  if (raw === null || raw.trim() === '' || raw.trim().toLowerCase() === 'null') {
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed)) {
    throw new HttpError(400, `Query parameter "${name}" must be an integer`);
  }
  return parsed;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const [
      worldMaps,
      worldEras,
      worldEntities,
      worldEraStates,
      worldMilestones,
      worldMarkers,
      worldRegions,
    ] = await Promise.all([
      deps.db.select().from(maps).where(eq(maps.worldId, world.id)),
      deps.db
        .select()
        .from(eras)
        .where(eq(eras.worldId, world.id))
        .orderBy(asc(eras.sortOrder)),
      deps.db.select().from(entities).where(eq(entities.worldId, world.id)),
      deps.db
        .select()
        .from(entityEraStates)
        .where(eq(entityEraStates.worldId, world.id)),
      deps.db
        .select()
        .from(timelineEvents)
        .where(eq(timelineEvents.worldId, world.id)),
      deps.db
        .select()
        .from(mapMarkers)
        .where(eq(mapMarkers.worldId, world.id)),
      deps.db
        .select()
        .from(mapRegions)
        .where(eq(mapRegions.worldId, world.id)),
    ]);

    const checkpoints = buildTimeCheckpoints(
      worldEras,
      worldEraStates,
      worldMilestones.map((m) => ({
        id: m.id,
        eraId: m.eraId,
        year: m.year,
        sequenceOrder: m.sequenceOrder,
        title: m.title,
      }))
    );

    const eraById = new Map(worldEras.map((e) => [e.id, e]));
    const searchParams = req.nextUrl.searchParams;
    const eraIdParam = searchParams.get('eraId')?.trim() || null;
    const yearParam = parseOptionalIntParam(searchParams.get('year'), 'year');
    const seqParam = parseOptionalIntParam(
      searchParams.get('sequence'),
      'sequence'
    );

    let activeCheckpoint: MapCheckpoint | null = null;
    if (eraIdParam) {
      const matchedEra = eraById.get(eraIdParam);
      if (!matchedEra) {
        throw new HttpError(400, `Unknown eraId "${eraIdParam}"`);
      }
      const exactMatch = checkpoints.find(
        (cp) =>
          cp.eraId === eraIdParam &&
          (yearParam === null ? cp.year === null : cp.year === yearParam) &&
          (seqParam === null ? true : cp.sequenceOrder === seqParam)
      );
      activeCheckpoint = exactMatch ?? {
        id: `query:${matchedEra.id}:${yearParam ?? 'base'}:${seqParam ?? 0}`,
        eraId: matchedEra.id,
        eraCode: matchedEra.code,
        year: yearParam,
        sequenceOrder: seqParam ?? 0,
        label:
          yearParam !== null
            ? `${yearParam} ${matchedEra.code}`
            : `${matchedEra.code} (${matchedEra.name})`,
      };
    } else if (checkpoints.length > 0) {
      activeCheckpoint = checkpoints[checkpoints.length - 1];
    }

    const entityById = new Map(worldEntities.map((e) => [e.id, e]));
    const statesByEntityId = new Map<
      string,
      Array<(typeof worldEraStates)[number]>
    >();
    for (const state of worldEraStates) {
      const list = statesByEntityId.get(state.entityId) ?? [];
      list.push(state);
      statesByEntityId.set(state.entityId, list);
    }

    const resolvedStateByEntityId = new Map<
      string,
      (typeof worldEraStates)[number] | null
    >();
    for (const entity of worldEntities) {
      const entityStates = statesByEntityId.get(entity.id) ?? [];
      resolvedStateByEntityId.set(
        entity.id,
        resolveEntityStateAtCheckpoint(entityStates, eraById, activeCheckpoint)
      );
    }

    const enrichedMaps = worldMaps.map((m) => ({
      ...m,
      generatedByAi: Boolean(m.generatedByAi),
      assetUrl: deps.storage.getPublicUrl(m.assetKey),
    }));

    const enrichedMarkers = worldMarkers.map((marker) => {
      const entity = entityById.get(marker.entityId);
      const state = resolvedStateByEntityId.get(marker.entityId) ?? null;
      const faction = state?.controllingFactionId
        ? entityById.get(state.controllingFactionId) ?? null
        : null;
      return {
        ...marker,
        entityName: entity?.name ?? '',
        entitySlug: entity?.slug ?? '',
        entityType: entity?.type ?? 'settlement',
        canonStatus: entity?.canonStatus ?? 'INCERTO',
        isSecret: Boolean(entity?.isSecret),
        resolvedAlignmentColorKey:
          marker.overrideColorKey ?? state?.alignmentColorKey ?? 'neutro',
        resolvedStatusLabel: state?.statusLabel ?? null,
        resolvedFactionId: state?.controllingFactionId ?? null,
        resolvedFactionName: faction?.name ?? null,
      };
    });

    const enrichedRegions = worldRegions.map((region) => {
      const entity = region.entityId
        ? entityById.get(region.entityId) ?? null
        : null;
      const state = region.entityId
        ? resolvedStateByEntityId.get(region.entityId) ?? null
        : null;
      return {
        ...region,
        points: safeJsonParse<Array<[number, number]>>(region.pointsJson, []),
        entityName: entity?.name ?? null,
        resolvedColorKey: state?.alignmentColorKey ?? region.colorKey ?? 'neutro',
        resolvedStatusLabel: state?.statusLabel ?? null,
      };
    });

    return NextResponse.json({
      world: {
        id: world.id,
        slug: world.slug,
        name: world.name,
        factionPalette: safeJsonParse(
          world.factionPaletteJson,
          DEFAULT_FACTION_PALETTE
        ),
      },
      eras: worldEras,
      eraStates: worldEraStates,
      maps: enrichedMaps,
      markers: enrichedMarkers,
      regions: enrichedRegions,
      checkpoints,
      activeCheckpoint,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
