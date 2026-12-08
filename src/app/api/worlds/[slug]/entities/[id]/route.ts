import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, or } from 'drizzle-orm';
import {
  docBindings,
  entities,
  entityEraStates,
  entityRelations,
  entitySources,
  eras,
  mapMarkers,
  maps,
} from '@/db/schema';
import { safeJsonParse } from '@/lib/ai/extractor';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string; id: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug, id } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const [entityRow] = await deps.db
      .select()
      .from(entities)
      .where(
        and(
          eq(entities.worldId, world.id),
          or(eq(entities.id, id), eq(entities.slug, id))
        )
      )
      .limit(1);

    if (!entityRow) {
      throw new HttpError(404, `Entity "${id}" not found`);
    }

    const [
      sourceRows,
      bindingRows,
      eraStateRows,
      eraRows,
      relationRows,
      worldEntities,
      markerRows,
      worldMaps,
    ] = await Promise.all([
      deps.db
        .select()
        .from(entitySources)
        .where(
          and(
            eq(entitySources.worldId, world.id),
            eq(entitySources.entityId, entityRow.id)
          )
        ),
      deps.db
        .select()
        .from(docBindings)
        .where(eq(docBindings.worldId, world.id)),
      deps.db
        .select()
        .from(entityEraStates)
        .where(
          and(
            eq(entityEraStates.worldId, world.id),
            eq(entityEraStates.entityId, entityRow.id)
          )
        ),
      deps.db
        .select()
        .from(eras)
        .where(eq(eras.worldId, world.id))
        .orderBy(asc(eras.sortOrder)),
      deps.db
        .select()
        .from(entityRelations)
        .where(
          and(
            eq(entityRelations.worldId, world.id),
            or(
              eq(entityRelations.fromEntityId, entityRow.id),
              eq(entityRelations.toEntityId, entityRow.id)
            )
          )
        ),
      deps.db
        .select()
        .from(entities)
        .where(eq(entities.worldId, world.id)),
      deps.db
        .select()
        .from(mapMarkers)
        .where(
          and(
            eq(mapMarkers.worldId, world.id),
            eq(mapMarkers.entityId, entityRow.id)
          )
        ),
      deps.db.select().from(maps).where(eq(maps.worldId, world.id)),
    ]);

    const bindingById = new Map(bindingRows.map((b) => [b.id, b]));
    const eraById = new Map(eraRows.map((e) => [e.id, e]));
    const entityById = new Map(worldEntities.map((e) => [e.id, e]));
    const mapById = new Map(worldMaps.map((m) => [m.id, m]));

    const sources = sourceRows.map((src) => {
      const binding = bindingById.get(src.docBindingId);
      return {
        ...src,
        docTitle: binding?.title ?? '',
        googleDocId: binding?.googleDocId ?? '',
        docRole: binding?.role ?? 'active_canon',
      };
    });

    const eraStates = eraStateRows
      .map((state) => {
        const era = eraById.get(state.eraId);
        const faction = state.controllingFactionId
          ? entityById.get(state.controllingFactionId)
          : undefined;
        return {
          ...state,
          eraCode: era?.code ?? '',
          eraName: era?.name ?? '',
          eraSortOrder: era?.sortOrder ?? 999,
          controllingFactionName: faction?.name ?? null,
        };
      })
      .sort((a, b) => {
        if (a.eraSortOrder !== b.eraSortOrder) {
          return a.eraSortOrder - b.eraSortOrder;
        }
        const yearA = a.yearFrom ?? 0;
        const yearB = b.yearFrom ?? 0;
        if (yearA !== yearB) return yearA - yearB;
        return a.sequenceOrder - b.sequenceOrder;
      });

    const relations = relationRows.map((rel) => {
      const fromEnt = entityById.get(rel.fromEntityId);
      const toEnt = entityById.get(rel.toEntityId);
      return {
        id: rel.id,
        worldId: rel.worldId,
        fromEntityId: rel.fromEntityId,
        fromEntityName: fromEnt?.name ?? '',
        fromEntityType: fromEnt?.type ?? 'lore_topic',
        toEntityId: rel.toEntityId,
        toEntityName: toEnt?.name ?? '',
        toEntityType: toEnt?.type ?? 'lore_topic',
        relationType: rel.relationType,
        metadata: safeJsonParse<Record<string, unknown>>(rel.metadataJson, {}),
        canonStatus: rel.canonStatus,
        isSecret: Boolean(rel.isSecret),
      };
    });

    const markers = markerRows.map((m) => {
      const mapRow = mapById.get(m.mapId);
      return {
        ...m,
        mapTitle: mapRow?.title ?? '',
        mapKind: mapRow?.kind ?? 'continent',
      };
    });

    return NextResponse.json({
      entity: {
        id: entityRow.id,
        worldId: entityRow.worldId,
        type: entityRow.type,
        slug: entityRow.slug,
        name: entityRow.name,
        aliases: safeJsonParse<string[]>(entityRow.aliasesJson, []),
        summary: entityRow.summary,
        hubNotesMd: entityRow.hubNotesMd,
        canonStatus: entityRow.canonStatus,
        isSecret: Boolean(entityRow.isSecret),
        updatedAt: entityRow.updatedAt,
      },
      sources,
      eraStates,
      relations,
      markers,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
