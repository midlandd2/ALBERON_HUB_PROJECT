import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, eq } from 'drizzle-orm';
import { createDb, ensureSchema, type AppDatabase } from '@/db';
import {
  calendarSystems,
  docBindings,
  entities,
  entityEraStates,
  entityRelations,
  entitySources,
  eras,
  mapMarkers,
  maps,
  openQuestions,
  timelineEvents,
  worlds,
} from '@/db/schema';
import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import { DEFAULT_CANON_PROTOCOL } from '@/lib/canon/protocol';
import {
  DEFAULT_HUB_TAB_TITLE,
  getDocsSyncAdapter,
  type DocsSyncAdapter,
} from '@/lib/docs-sync';
import { hashSemanticText } from '@/lib/domain/sync-puller';
import { getEnv } from '@/lib/env';
import { getStorageAdapter, type StorageAdapter } from '@/lib/storage';
import {
  ALBERON_ACTIVE_CANON_DOCS,
  ALBERON_DRIVE_FOLDER_ID,
  ALBERON_ENTITY_RELATIONS,
  ALBERON_ERAS,
  ALBERON_FACTION_PALETTE,
  ALBERON_FACTIONS_AND_HOUSE_ENTITIES,
  ALBERON_MAP_LOCATIONS,
  ALBERON_OPEN_QUESTIONS,
  ALBERON_OWNER_EMAIL,
  ALBERON_TIMELINE_EVENTS,
  ALBERON_WORLD_NAME,
  ALBERON_WORLD_SLUG,
  type SeedDocBindingSpec,
} from './alberon-seed-data';
import {
  ALBERON_MAP_ASSET_KEY,
  CAIRUS_PANORAMA_ASSET_KEY,
  readPngDimensions,
} from './extract-pdf-assets';
import {
  DEFAULT_PROMOTED_DOCS_PATH,
  type PromotedDocsManifest,
} from './promote-pdf-docs';

export interface SeedAlberonOptions {
  skipLiveDocs?: boolean;
  docsAdapter?: DocsSyncAdapter;
  promotedDocsPath?: string;
}

export interface SeedAlberonResult {
  worldId: string;
  worldSlug: string;
  erasCount: number;
  docBindingsCount: number;
  entitiesCount: number;
  mapsCount: number;
  markersCount: number;
  eraStatesCount: number;
  relationsCount: number;
  entitySourcesCount: number;
  timelineEventsCount: number;
  openQuestionsCount: number;
  liveDocsSynced: number;
}

async function resolveImageDimensions(
  storage: StorageAdapter,
  assetKey: string,
  fallback: { width: number; height: number }
): Promise<{ width: number; height: number }> {
  try {
    const obj = await storage.get(assetKey);
    if (!obj) return fallback;
    return readPngDimensions(obj.data);
  } catch {
    return fallback;
  }
}

async function loadPromotedDocSpecs(
  promotedDocsPath: string
): Promise<SeedDocBindingSpec[]> {
  try {
    const raw = await readFile(promotedDocsPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PromotedDocsManifest>;
    if (!Array.isArray(parsed.docs)) return [];
    return parsed.docs
      .filter(
        (d): d is NonNullable<PromotedDocsManifest['docs']>[number] =>
          Boolean(d && d.googleDocId && d.title && d.role)
      )
      .map((d) => ({
        googleDocId: d.googleDocId,
        title: d.title,
        role: d.role,
        defaultEntityTypes: Array.isArray(d.defaultEntityTypes)
          ? d.defaultEntityTypes
          : ['lore_topic'],
      }));
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'ENOENT'
    ) {
      return [];
    }
    throw err;
  }
}

/**
 * Idempotently seeds the Alberon world, Garian calendar, 5 eras, 14 active_canon
 * doc_bindings (+ promoted docs if present), maps, entities, markers, era states,
 * relations, timeline events, and all 24 Section 10 open questions.
 */
export async function seedAlberonWorld(
  db: AppDatabase,
  storage: StorageAdapter,
  options: SeedAlberonOptions = {}
): Promise<SeedAlberonResult> {
  const now = new Date().toISOString();

  // 1. World
  const [existingWorld] = await db
    .select()
    .from(worlds)
    .where(eq(worlds.slug, ALBERON_WORLD_SLUG))
    .limit(1);

  const worldId = existingWorld?.id ?? 'world-alberon';
  const canonProtocolJson = JSON.stringify(DEFAULT_CANON_PROTOCOL);
  const factionPaletteJson = JSON.stringify(ALBERON_FACTION_PALETTE);

  if (existingWorld) {
    await db
      .update(worlds)
      .set({
        name: ALBERON_WORLD_NAME,
        ownerEmail: ALBERON_OWNER_EMAIL,
        canonProtocolJson,
        factionPaletteJson,
        driveFolderId: ALBERON_DRIVE_FOLDER_ID,
      })
      .where(eq(worlds.id, worldId));
  } else {
    await db.insert(worlds).values({
      id: worldId,
      slug: ALBERON_WORLD_SLUG,
      name: ALBERON_WORLD_NAME,
      ownerEmail: ALBERON_OWNER_EMAIL,
      canonProtocolJson,
      factionPaletteJson,
      driveFolderId: ALBERON_DRIVE_FOLDER_ID,
      createdAt: now,
    });
  }

  // 2. Calendar System
  const [existingCal] = await db
    .select()
    .from(calendarSystems)
    .where(eq(calendarSystems.worldId, worldId))
    .limit(1);

  const calPayload = {
    name: ALBERON_GARIAN_CALENDAR.name,
    monthsJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.months),
    weekdaysJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.weekdays),
    intercalaryDaysJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.intercalaryDays),
    leapRuleJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.leapRule),
  };

  if (existingCal) {
    await db
      .update(calendarSystems)
      .set(calPayload)
      .where(eq(calendarSystems.id, existingCal.id));
  } else {
    await db.insert(calendarSystems).values({
      id: 'cal-alberon-garian',
      worldId,
      ...calPayload,
    });
  }

  // 3. Eras (5)
  const eraIdByKey = new Map<string, string>();
  for (const spec of ALBERON_ERAS) {
    const [existingEra] = await db
      .select()
      .from(eras)
      .where(and(eq(eras.worldId, worldId), eq(eras.code, spec.code)))
      .limit(1);

    const eraId = existingEra?.id ?? `era-alberon-${spec.key}`;
    if (existingEra) {
      await db
        .update(eras)
        .set({
          name: spec.name,
          sortOrder: spec.sortOrder,
          startNote: spec.startNote,
          endNote: spec.endNote,
        })
        .where(eq(eras.id, eraId));
    } else {
      await db.insert(eras).values({
        id: eraId,
        worldId,
        code: spec.code,
        name: spec.name,
        sortOrder: spec.sortOrder,
        startNote: spec.startNote,
        endNote: spec.endNote,
      });
    }
    eraIdByKey.set(spec.key, eraId);
  }

  // 4. Doc bindings (14 active_canon + promoted docs if present)
  const promotedDocsPath =
    options.promotedDocsPath ?? DEFAULT_PROMOTED_DOCS_PATH;
  const promotedSpecs = await loadPromotedDocSpecs(promotedDocsPath);
  const allDocSpecs: SeedDocBindingSpec[] = [...ALBERON_ACTIVE_CANON_DOCS];
  for (const p of promotedSpecs) {
    if (!allDocSpecs.some((d) => d.googleDocId === p.googleDocId)) {
      allDocSpecs.push(p);
    }
  }

  let liveDocsSynced = 0;
  const bindingIdByGoogleDocId = new Map<string, string>();
  const bindingHashByGoogleDocId = new Map<string, string | null>();
  const docsAdapter =
    options.skipLiveDocs
      ? null
      : (options.docsAdapter ??
          getDocsSyncAdapter(getEnv(), db, ALBERON_OWNER_EMAIL));

  for (const spec of allDocSpecs) {
    const [existingBinding] = await db
      .select()
      .from(docBindings)
      .where(
        and(
          eq(docBindings.worldId, worldId),
          eq(docBindings.googleDocId, spec.googleDocId)
        )
      )
      .limit(1);

    let lastRevisionId = existingBinding?.lastRevisionId ?? null;
    let lastModifiedTime = existingBinding?.lastModifiedTime ?? null;
    let lastSyncedHash = existingBinding?.lastSyncedHash ?? null;
    let lastSyncedText = existingBinding?.lastSyncedText ?? null;
    let hubTabId = existingBinding?.hubTabId ?? null;

    if (docsAdapter) {
      const snapshot = await docsAdapter.readDocWithTabs(spec.googleDocId);
      const aba1Text = snapshot.tabs[0]?.text ?? '';
      const hubTab = snapshot.tabs.find(
        (tab, idx) =>
          idx > 0 &&
          tab.title.trim().toLowerCase() ===
            DEFAULT_HUB_TAB_TITLE.trim().toLowerCase()
      );
      lastRevisionId = snapshot.revisionId ?? lastRevisionId;
      lastModifiedTime = snapshot.modifiedTime ?? lastModifiedTime;
      lastSyncedText = aba1Text;
      lastSyncedHash = hashSemanticText(aba1Text);
      hubTabId = hubTab?.tabId ?? hubTabId;
      liveDocsSynced += 1;
    }

    const bindingId = existingBinding?.id ?? `doc-${spec.googleDocId}`;
    if (existingBinding) {
      await db
        .update(docBindings)
        .set({
          title: spec.title,
          role: spec.role,
          defaultEntityTypesJson: JSON.stringify(spec.defaultEntityTypes),
          hubTabId,
          lastRevisionId,
          lastModifiedTime,
          lastSyncedHash,
          lastSyncedText,
        })
        .where(eq(docBindings.id, existingBinding.id));
    } else {
      await db.insert(docBindings).values({
        id: bindingId,
        worldId,
        googleDocId: spec.googleDocId,
        title: spec.title,
        role: spec.role,
        defaultEntityTypesJson: JSON.stringify(spec.defaultEntityTypes),
        hubTabId,
        hubTabTitle: DEFAULT_HUB_TAB_TITLE,
        lastRevisionId,
        lastModifiedTime,
        lastSyncedHash,
        lastSyncedText,
      });
    }
    bindingIdByGoogleDocId.set(spec.googleDocId, bindingId);
    bindingHashByGoogleDocId.set(spec.googleDocId, lastSyncedHash);
  }

  // 5. Entities (Factions, Houses, Characters + Map Locations)
  const entityIdBySlug = new Map<string, string>();
  const entitySourceSpecs: Array<{
    slug: string;
    entityId: string;
    primaryDocId?: string;
    excerptMd: string;
    canonStatus: string;
  }> = [];

  for (const spec of ALBERON_FACTIONS_AND_HOUSE_ENTITIES) {
    const [existing] = await db
      .select()
      .from(entities)
      .where(and(eq(entities.worldId, worldId), eq(entities.slug, spec.slug)))
      .limit(1);

    const id = existing?.id ?? `ent-alberon-${spec.slug}`;
    if (!existing) {
      await db.insert(entities).values({
        id,
        worldId,
        type: spec.type,
        slug: spec.slug,
        name: spec.name,
        aliasesJson: JSON.stringify(spec.aliases ?? []),
        summary: spec.summary,
        hubNotesMd: spec.hubNotesMd ?? '',
        canonStatus: spec.canonStatus,
        isSecret: spec.isSecret ? 1 : 0,
        updatedAt: now,
      });
    }
    entityIdBySlug.set(spec.slug, id);
    entitySourceSpecs.push({
      slug: spec.slug,
      entityId: id,
      primaryDocId: spec.primaryDocId,
      excerptMd: spec.summary,
      canonStatus: spec.canonStatus,
    });
  }

  for (const loc of ALBERON_MAP_LOCATIONS) {
    const [existing] = await db
      .select()
      .from(entities)
      .where(and(eq(entities.worldId, worldId), eq(entities.slug, loc.slug)))
      .limit(1);

    const id = existing?.id ?? `ent-alberon-${loc.slug}`;
    if (!existing) {
      await db.insert(entities).values({
        id,
        worldId,
        type: loc.entityType,
        slug: loc.slug,
        name: loc.name,
        aliasesJson: '[]',
        summary: loc.summary,
        hubNotesMd: '',
        canonStatus: loc.canonStatus,
        isSecret: 0,
        updatedAt: now,
      });
    }
    entityIdBySlug.set(loc.slug, id);
    entitySourceSpecs.push({
      slug: loc.slug,
      entityId: id,
      primaryDocId: loc.primaryDocId,
      excerptMd: loc.summary,
      canonStatus: loc.canonStatus,
    });
  }

  // 5b. Initial entity_sources provenance (idempotent: only insert when absent)
  let entitySourcesCount = 0;
  for (const srcSpec of entitySourceSpecs) {
    if (!srcSpec.primaryDocId) continue;
    const docBindingId = bindingIdByGoogleDocId.get(srcSpec.primaryDocId);
    if (!docBindingId) continue;

    const [existingSource] = await db
      .select({ id: entitySources.id })
      .from(entitySources)
      .where(
        and(
          eq(entitySources.entityId, srcSpec.entityId),
          eq(entitySources.docBindingId, docBindingId)
        )
      )
      .limit(1);

    if (!existingSource) {
      await db.insert(entitySources).values({
        id: `src-alberon-${srcSpec.slug}`,
        worldId,
        entityId: srcSpec.entityId,
        docBindingId,
        excerptMd: srcSpec.excerptMd,
        canonStatus: srcSpec.canonStatus,
        lastReconciledHash:
          bindingHashByGoogleDocId.get(srcSpec.primaryDocId) ?? 'seed-initial',
      });
    }
    entitySourcesCount += 1;
  }

  // 6. Maps (continent + Cairus panorama)
  const eraEeId = eraIdByKey.get('ee')!;
  const continentDims = await resolveImageDimensions(
    storage,
    ALBERON_MAP_ASSET_KEY,
    { width: 1448, height: 1086 }
  );
  const panoramaDims = await resolveImageDimensions(
    storage,
    CAIRUS_PANORAMA_ASSET_KEY,
    { width: 1942, height: 809 }
  );

  const [existingContinentMap] = await db
    .select()
    .from(maps)
    .where(
      and(eq(maps.worldId, worldId), eq(maps.assetKey, ALBERON_MAP_ASSET_KEY))
    )
    .limit(1);

  const continentMapId = existingContinentMap?.id ?? 'map-alberon-84ee';
  if (existingContinentMap) {
    await db
      .update(maps)
      .set({
        title: 'Alberon — 84 E.E.',
        kind: 'continent',
        width: continentDims.width,
        height: continentDims.height,
        eraId: eraEeId,
        yearSnapshot: 84,
      })
      .where(eq(maps.id, continentMapId));
  } else {
    await db.insert(maps).values({
      id: continentMapId,
      worldId,
      parentMapId: null,
      regionEntityId: null,
      kind: 'continent',
      title: 'Alberon — 84 E.E.',
      assetKey: ALBERON_MAP_ASSET_KEY,
      width: continentDims.width,
      height: continentDims.height,
      eraId: eraEeId,
      yearSnapshot: 84,
      generatedByAi: 0,
      promptSnapshot: null,
    });
  }

  const cairusEntityId = entityIdBySlug.get('cairus') ?? null;
  const [existingCairusMap] = await db
    .select()
    .from(maps)
    .where(
      and(
        eq(maps.worldId, worldId),
        eq(maps.assetKey, CAIRUS_PANORAMA_ASSET_KEY)
      )
    )
    .limit(1);

  const cairusMapId = existingCairusMap?.id ?? 'map-alberon-cairus-panorama';
  if (existingCairusMap) {
    await db
      .update(maps)
      .set({
        parentMapId: continentMapId,
        regionEntityId: cairusEntityId,
        kind: 'city_panorama',
        title: 'Cairus — 84 E.E. (Panorama Conceitual)',
        width: panoramaDims.width,
        height: panoramaDims.height,
        eraId: eraEeId,
        yearSnapshot: 84,
      })
      .where(eq(maps.id, cairusMapId));
  } else {
    await db.insert(maps).values({
      id: cairusMapId,
      worldId,
      parentMapId: continentMapId,
      regionEntityId: cairusEntityId,
      kind: 'city_panorama',
      title: 'Cairus — 84 E.E. (Panorama Conceitual)',
      assetKey: CAIRUS_PANORAMA_ASSET_KEY,
      width: panoramaDims.width,
      height: panoramaDims.height,
      eraId: eraEeId,
      yearSnapshot: 84,
      generatedByAi: 0,
      promptSnapshot: null,
    });
  }

  // 7. Map Markers (19 PLACED + 5 UNPLACED)
  let markersCount = 0;
  for (const loc of ALBERON_MAP_LOCATIONS) {
    const entityId = entityIdBySlug.get(loc.slug)!;
    const [existingMarker] = await db
      .select()
      .from(mapMarkers)
      .where(
        and(
          eq(mapMarkers.worldId, worldId),
          eq(mapMarkers.mapId, continentMapId),
          eq(mapMarkers.entityId, entityId)
        )
      )
      .limit(1);

    if (!existingMarker) {
      await db.insert(mapMarkers).values({
        id: `mkr-alberon-${loc.slug}`,
        worldId,
        mapId: continentMapId,
        entityId,
        xNorm: loc.xNorm,
        yNorm: loc.yNorm,
        placementStatus: loc.placementStatus,
        iconType: loc.iconType,
        overrideColorKey: null,
      });
    }
    markersCount += 1;
  }

  // 8. Timeline Events
  const milestoneIdByKey = new Map<string, string>();
  for (const evt of ALBERON_TIMELINE_EVENTS) {
    const eraId = eraIdByKey.get(evt.eraKey)!;
    const eventId = `tl-alberon-${evt.key}`;
    const linkedIds = evt.linkedEntitySlugs
      .map((slug) => entityIdBySlug.get(slug))
      .filter((id): id is string => Boolean(id));

    const [existingEvt] = await db
      .select()
      .from(timelineEvents)
      .where(
        and(eq(timelineEvents.worldId, worldId), eq(timelineEvents.id, eventId))
      )
      .limit(1);

    const payload = {
      eraId,
      year: evt.year,
      monthIndex: evt.monthIndex,
      day: evt.day,
      sequenceOrder: evt.sequenceOrder,
      datePrecision: evt.datePrecision,
      dateDisplay: evt.dateDisplay,
      title: evt.title,
      description: evt.description,
      canonStatus: evt.canonStatus,
      isSecret: evt.isSecret ? 1 : 0,
      linkedEntitiesJson: JSON.stringify(linkedIds),
      sourceRef: evt.sourceRef,
    };

    if (existingEvt) {
      await db
        .update(timelineEvents)
        .set(payload)
        .where(eq(timelineEvents.id, eventId));
    } else {
      await db.insert(timelineEvents).values({
        id: eventId,
        worldId,
        ...payload,
      });
    }
    milestoneIdByKey.set(evt.key, eventId);
  }

  // 9. Entity Era States (Antes de 84 E.E. seq 0, Sessão 1 seq 1, Sessão 7 seq 7)
  const upsertEraState = async (stateId: string, values: typeof entityEraStates.$inferInsert) => {
    const [existing] = await db
      .select()
      .from(entityEraStates)
      .where(
        and(
          eq(entityEraStates.worldId, worldId),
          eq(entityEraStates.id, stateId)
        )
      )
      .limit(1);

    if (existing) {
      await db
        .update(entityEraStates)
        .set({
          entityId: values.entityId,
          eraId: values.eraId,
          yearFrom: values.yearFrom,
          yearTo: values.yearTo,
          timelineMilestoneId: values.timelineMilestoneId,
          sequenceOrder: values.sequenceOrder,
          controllingFactionId: values.controllingFactionId,
          alignmentColorKey: values.alignmentColorKey,
          statusLabel: values.statusLabel,
          notes: values.notes,
          canonStatus: values.canonStatus,
        })
        .where(eq(entityEraStates.id, stateId));
    } else {
      await db.insert(entityEraStates).values(values);
    }
  };

  let eraStatesCount = 0;
  const msAntes = milestoneIdByKey.get('evt-84ee-antes') ?? null;
  const msS1 = milestoneIdByKey.get('evt-84ee-sessao-1') ?? null;
  const msS7 = milestoneIdByKey.get('evt-84ee-sessao-7') ?? null;

  for (const loc of ALBERON_MAP_LOCATIONS) {
    const entityId = entityIdBySlug.get(loc.slug)!;
    const preFactionId = loc.preSessionFactionSlug
      ? entityIdBySlug.get(loc.preSessionFactionSlug) ?? null
      : null;

    await upsertEraState(`ees-alberon-${loc.slug}-seq0`, {
      id: `ees-alberon-${loc.slug}-seq0`,
      worldId,
      entityId,
      eraId: eraEeId,
      yearFrom: 84,
      yearTo: null,
      monthIndex: null,
      day: null,
      timelineMilestoneId: msAntes,
      sequenceOrder: 0,
      controllingFactionId: preFactionId,
      alignmentColorKey: loc.preSessionColor,
      statusLabel: loc.preSessionLabel,
      notes: null,
      canonStatus: loc.canonStatus,
    });
    eraStatesCount += 1;

    if (loc.session1Override) {
      const ov = loc.session1Override;
      const ovFactionId = ov.factionSlug
        ? entityIdBySlug.get(ov.factionSlug) ?? null
        : null;
      await upsertEraState(`ees-alberon-${loc.slug}-seq1`, {
        id: `ees-alberon-${loc.slug}-seq1`,
        worldId,
        entityId,
        eraId: eraEeId,
        yearFrom: 84,
        yearTo: null,
        monthIndex: null,
        day: null,
        timelineMilestoneId: msS1,
        sequenceOrder: 1,
        controllingFactionId: ovFactionId,
        alignmentColorKey: ov.color,
        statusLabel: ov.label,
        notes: ov.notes,
        canonStatus: 'CONFIRMADO',
      });
      eraStatesCount += 1;
    }

    if (loc.session7Override) {
      const ov = loc.session7Override;
      const ovFactionId = ov.factionSlug
        ? entityIdBySlug.get(ov.factionSlug) ?? null
        : null;
      await upsertEraState(`ees-alberon-${loc.slug}-seq7`, {
        id: `ees-alberon-${loc.slug}-seq7`,
        worldId,
        entityId,
        eraId: eraEeId,
        yearFrom: 84,
        yearTo: null,
        monthIndex: null,
        day: null,
        timelineMilestoneId: msS7,
        sequenceOrder: 7,
        controllingFactionId: ovFactionId,
        alignmentColorKey: ov.color,
        statusLabel: ov.label,
        notes: ov.notes,
        canonStatus: 'CONFIRMADO',
      });
      eraStatesCount += 1;
    }
  }

  // 10. Entity Relations
  let relationsCount = 0;
  for (let i = 0; i < ALBERON_ENTITY_RELATIONS.length; i += 1) {
    const rel = ALBERON_ENTITY_RELATIONS[i];
    const fromEntityId = entityIdBySlug.get(rel.fromSlug);
    const toEntityId = entityIdBySlug.get(rel.toSlug);
    if (!fromEntityId || !toEntityId) continue;

    const relId = `rel-alberon-${rel.fromSlug}-${rel.toSlug}-${rel.relationType}`;
    const [existingRel] = await db
      .select()
      .from(entityRelations)
      .where(
        and(
          eq(entityRelations.worldId, worldId),
          eq(entityRelations.id, relId)
        )
      )
      .limit(1);

    if (!existingRel) {
      await db.insert(entityRelations).values({
        id: relId,
        worldId,
        fromEntityId,
        toEntityId,
        relationType: rel.relationType,
        metadataJson: JSON.stringify(rel.metadata),
        canonStatus: rel.canonStatus,
        isSecret: rel.isSecret ? 1 : 0,
      });
    }
    relationsCount += 1;
  }

  // 11. Open Questions (24 Section 10 entries)
  for (const q of ALBERON_OPEN_QUESTIONS) {
    const qId = `oq-alberon-${q.key}`;
    const linkedIds = q.linkedEntitySlugs
      .map((slug) => entityIdBySlug.get(slug))
      .filter((id): id is string => Boolean(id));

    const [existingQ] = await db
      .select()
      .from(openQuestions)
      .where(and(eq(openQuestions.worldId, worldId), eq(openQuestions.id, qId)))
      .limit(1);

    if (!existingQ) {
      await db.insert(openQuestions).values({
        id: qId,
        worldId,
        code: q.code,
        category: q.category,
        priority: q.priority,
        status: q.status,
        question: q.question,
        whyItMatters: q.whyItMatters,
        answerSummary: q.answerSummary,
        linkedEntitiesJson: JSON.stringify(linkedIds),
        sourceDocId: null,
      });
    }
  }

  return {
    worldId,
    worldSlug: ALBERON_WORLD_SLUG,
    erasCount: ALBERON_ERAS.length,
    docBindingsCount: allDocSpecs.length,
    entitiesCount: entityIdBySlug.size,
    mapsCount: 2,
    markersCount,
    eraStatesCount,
    relationsCount,
    entitySourcesCount,
    timelineEventsCount: ALBERON_TIMELINE_EVENTS.length,
    openQuestionsCount: ALBERON_OPEN_QUESTIONS.length,
    liveDocsSynced,
  };
}

function parseCliArgs(argv: string[]): {
  skipLiveDocs: boolean;
  promotedDocsPath?: string;
} {
  let skipLiveDocs = false;
  let promotedDocsPath: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--skip-live-docs') {
      skipLiveDocs = true;
    } else if (arg === '--promoted-docs' && argv[i + 1]) {
      promotedDocsPath = argv[i + 1];
      i += 1;
    }
  }
  return { skipLiveDocs, promotedDocsPath };
}

async function main(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2));
  const env = getEnv();
  const db = createDb(env.DATABASE_URL, env.DATABASE_AUTH_TOKEN);
  try {
    await ensureSchema(db.$client);
    const storage = getStorageAdapter(env);

    const result = await seedAlberonWorld(db, storage, {
      skipLiveDocs: args.skipLiveDocs,
      promotedDocsPath: args.promotedDocsPath,
    });

    console.log(`Seeded world "${result.worldSlug}" (${result.worldId}):`);
    console.log(`  - Eras: ${result.erasCount}`);
    console.log(`  - Doc bindings: ${result.docBindingsCount} (live synced: ${result.liveDocsSynced})`);
    console.log(`  - Entities: ${result.entitiesCount}`);
    console.log(`  - Maps: ${result.mapsCount}, Markers: ${result.markersCount}`);
    console.log(`  - Era states: ${result.eraStatesCount}, Relations: ${result.relationsCount}, Entity sources: ${result.entitySourcesCount}`);
    console.log(`  - Timeline events: ${result.timelineEventsCount}, Open questions: ${result.openQuestionsCount}`);
  } finally {
    db.$client.close();
  }
}

const isEntry =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntry) {
  main().catch((err) => {
    console.error('seed-alberon failed:', err);
    process.exit(1);
  });
}
