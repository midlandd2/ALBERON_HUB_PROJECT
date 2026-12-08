import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDb, ensureSchema } from '@/db';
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
import { DEFAULT_CANON_PROTOCOL } from '@/lib/canon/protocol';
import type { DocsSyncAdapter } from '@/lib/docs-sync/types';
import { LocalFsStorage } from '@/lib/storage/local-fs';
import {
  ALBERON_MAP_ASSET_KEY,
  assertValidPngBuffer,
  CAIRUS_PANORAMA_ASSET_KEY,
  DEFAULT_ALBERON_PDF_PATH,
  extractPdfAssets,
  readPngDimensions,
} from '../../scripts/extract-pdf-assets';
import { promotePdfDocs } from '../../scripts/promote-pdf-docs';
import { seedAlberonWorld } from '../../scripts/seed-alberon';

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true });
  }
});

function createMockDocsAdapter(): DocsSyncAdapter {
  let seq = 0;
  return {
    mode: 'local-cli',
    getDocMetadata: vi.fn(async () => ({
      revisionId: 'rev-1',
      modifiedTime: '2026-12-08T12:00:00.000Z',
    })),
    readDocWithTabs: vi.fn(async (googleDocId: string) => ({
      googleDocId,
      title: `Mock ${googleDocId}`,
      revisionId: 'rev-1',
      modifiedTime: '2026-12-08T12:00:00.000Z',
      tabs: [{ tabId: 't.0', title: 'Tab 1', text: 'Conteúdo canônico.' }],
    })),
    ensureHubTab: vi.fn(async () => ({
      tabId: 't.hub',
      title: 'Registros do Hub',
    })),
    appendToTab: vi.fn(async () => ({ revisionId: 'rev-2' })),
    createDocInFolder: vi.fn(async (_folderId: string, title: string) => {
      seq += 1;
      return { googleDocId: `mock-doc-${seq}-${title.slice(0, 8)}` };
    }),
  };
}

describe('Alberon bootstrap scripts', () => {
  it('seeds Alberon world idempotently with 14 active_canon docs, 24 open_questions, placed & unplaced markers, and Stonehaven era transitions', async () => {
    const assetsDir = await makeTempDir('alberon-seed-assets-');
    const db = createDb(':memory:');
    await ensureSchema(db.$client);
    const storage = new LocalFsStorage(assetsDir);

    const first = await seedAlberonWorld(db, storage, { skipLiveDocs: true });
    expect(first.worldSlug).toBe('alberon');

    const worldRows = await db.select().from(worlds);
    expect(worldRows).toHaveLength(1);
    const world = worldRows[0];
    expect(world.slug).toBe('alberon');
    expect(world.ownerEmail).toBe('midlandd2@gmail.com');
    expect(world.driveFolderId).toBe('1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5');
    expect(JSON.parse(world.canonProtocolJson)).toEqual(DEFAULT_CANON_PROTOCOL);
    const palette = JSON.parse(world.factionPaletteJson) as Record<
      string,
      unknown
    >;
    expect(Object.keys(palette)).toEqual(
      expect.arrayContaining(['vermelho', 'azul', 'amarelo', 'verde', 'neutro'])
    );

    const calRows = await db.select().from(calendarSystems);
    expect(calRows).toHaveLength(1);
    expect(calRows[0].name).toBe('Calendário Gariano');

    const eraRows = await db.select().from(eras);
    expect(eraRows).toHaveLength(5);
    expect(eraRows.map((e) => e.code)).toEqual([
      'E.I.',
      'E.A.',
      'E.F.A.',
      'E.P.',
      'E.E.',
    ]);

    const bindingRows = await db.select().from(docBindings);
    const activeCanonBindings = bindingRows.filter(
      (b) => b.role === 'active_canon'
    );
    expect(activeCanonBindings).toHaveLength(14);
    expect(activeCanonBindings.map((b) => b.googleDocId)).toEqual(
      expect.arrayContaining([
        '1sFKuMhopxGv_Y-pNWn_8LgG6iKQXYpkQqpp2X9jv6vo',
        '1TgkVxp4SYbSADafq209Rgqq9t0geyvi2-roWX_uhqFU',
        '1mx5KL-NJ-gUtuPpQSX9PEGWPGASi3zl5tUeIzZzR_wA',
        '1PVHS6kJZfj75IsKKcaD0qQ3r3KccCMMUuycFQfQjpvg',
        '1m3BRoICLwVXygQWKzur64rhq23Pg5YlgWr1WpUyavpE',
        '1V1k2gSlOczJE0GV_2QX1_PX1uso3s3pRHV_3e9_m7KQ',
        '1SpuyHwSpXLUp0p40SgRWAeGm9u1_o8HAKTvRqHNkbDA',
        '11xD_s-_B672qq55eUySSnd4XoXGqdwinF08-n_Gbv1E',
        '1rm1bUcxZLxA2VryfSCAkozWY6n2l6o4vpg3kbBvPuQ4',
        '1oe0PHJUN-vf5pR6rAt1IMG7yTJoYZPqllmj0rDxs2as',
        '1HsiaUAoJ5KFGgo35dR5oPqEk0UUWdCNK2gk2Jh1KiYo',
        '1tfV8NTmjziyCTNHmsl7lNDk5-0Be0ilpb0vEVDU3VJA',
        '16p6CBMeN8o5Eh5psGROL05ig1i9MSylIXih3jc0ptdU',
        '1Hprku3l2he5FyDU_1D-4mhqWELp7-32tD-XH7liyq6Q',
      ])
    );

    const questionRows = await db.select().from(openQuestions);
    expect(questionRows).toHaveLength(24);
    expect(
      questionRows.filter((q) => q.status === 'EM_ABERTO')
    ).toHaveLength(19);
    expect(questionRows.filter((q) => q.status === 'PARCIAL')).toHaveLength(1);
    expect(
      questionRows.filter((q) => q.status === 'RESPONDIDA')
    ).toHaveLength(4);

    const mapRows = await db.select().from(maps);
    const continentMap = mapRows.find((m) => m.kind === 'continent');
    const cairusMap = mapRows.find((m) => m.kind === 'city_panorama');
    expect(continentMap).toBeDefined();
    expect(continentMap?.assetKey).toBe('alberon/alberon-84ee.png');
    expect(cairusMap).toBeDefined();
    expect(cairusMap?.assetKey).toBe('alberon/cairus-panorama.png');
    expect(cairusMap?.parentMapId).toBe(continentMap?.id);

    const entityRows = await db.select().from(entities);
    const entityById = new Map(entityRows.map((e) => [e.id, e]));

    const markerRows = await db.select().from(mapMarkers);
    const placedMarkers = markerRows.filter(
      (m) => m.placementStatus === 'PLACED'
    );
    const unplacedMarkers = markerRows.filter(
      (m) => m.placementStatus === 'UNPLACED'
    );
    expect(placedMarkers.length).toBeGreaterThanOrEqual(16);
    expect(unplacedMarkers).toHaveLength(5);
    const unplacedNames = unplacedMarkers
      .map((m) => entityById.get(m.entityId)?.name)
      .sort();
    expect(unplacedNames).toEqual(
      ['Arkha-Dum', 'Norgüm', 'Oatgrave', 'Sino da Lua', 'Turnarus'].sort()
    );

    const stonehaven = entityRows.find((e) => e.name === 'Stonehaven');
    expect(stonehaven).toBeDefined();
    const stonehavenStates = await db
      .select()
      .from(entityEraStates)
      .where(eq(entityEraStates.entityId, stonehaven!.id));
    const seq0 = stonehavenStates.find((s) => s.sequenceOrder === 0);
    const seq1 = stonehavenStates.find((s) => s.sequenceOrder === 1);
    expect(seq0?.alignmentColorKey).toBe('azul');
    expect(seq1?.alignmentColorKey).toBe('vermelho');

    const timelineRows = await db.select().from(timelineEvents);
    expect(timelineRows.length).toBeGreaterThanOrEqual(5);
    expect(timelineRows.some((t) => t.title.includes('Qiseris Delzira'))).toBe(
      true
    );

    const relationRows = await db.select().from(entityRelations);
    expect(relationRows.length).toBeGreaterThan(0);

    // Blackwood must have located_in containment relations for turnarus, oatgrave, and sino-da-lua
    const blackwood = entityRows.find((e) => e.slug === 'blackwood');
    expect(blackwood).toBeDefined();
    for (const childSlug of ['turnarus', 'oatgrave', 'sino-da-lua']) {
      const child = entityRows.find((e) => e.slug === childSlug);
      expect(child).toBeDefined();
      expect(
        relationRows.some(
          (r) =>
            r.fromEntityId === child!.id &&
            r.toEntityId === blackwood!.id &&
            r.relationType === 'located_in'
        )
      ).toBe(true);
    }

    // entity_sources must be populated for seeded entities so Encyclopedia pages show provenance Docs
    const sourceRows = await db.select().from(entitySources);
    expect(sourceRows.length).toBe(entityRows.length);
    const blackwoodSources = sourceRows.filter(
      (s) => s.entityId === blackwood!.id
    );
    expect(blackwoodSources).toHaveLength(1);
    expect(
      bindingRows.some((b) => b.id === blackwoodSources[0].docBindingId)
    ).toBe(true);

    const eraStateRowsBefore = await db.select().from(entityEraStates);
    expect(eraStateRowsBefore.length).toBeGreaterThan(0);

    // Secret lore must live on dedicated isSecret=1 entities & relations, never inside public hubNotesMd
    const igreja = entityRows.find((e) => e.slug === 'igreja-dos-nove-divinos');
    const folha = entityRows.find((e) => e.slug === 'folha-de-prata');
    expect(igreja?.isSecret).toBe(0);
    expect(igreja?.hubNotesMd).toBe('');
    expect(folha?.isSecret).toBe(0);
    expect(folha?.hubNotesMd).toBe('');

    const secretChurchTopic = entityRows.find(
      (e) => e.slug === 'ambicao-secreta-igreja-dos-nove'
    );
    const secretLeafTopic = entityRows.find(
      (e) => e.slug === 'alianca-secreta-folha-culto-plaxus'
    );
    expect(secretChurchTopic?.isSecret).toBe(1);
    expect(secretChurchTopic?.type).toBe('lore_topic');
    expect(secretLeafTopic?.isSecret).toBe(1);
    expect(secretLeafTopic?.type).toBe('lore_topic');
    expect(
      relationRows.some(
        (r) =>
          r.fromEntityId === igreja?.id &&
          r.toEntityId === secretChurchTopic?.id &&
          r.isSecret === 1
      )
    ).toBe(true);
    expect(
      relationRows.some(
        (r) =>
          r.fromEntityId === folha?.id &&
          r.toEntityId === secretLeafTopic?.id &&
          r.isSecret === 1
      )
    ).toBe(true);

    // Run a second time — must be 100% idempotent
    await seedAlberonWorld(db, storage, { skipLiveDocs: true });

    expect(await db.select().from(worlds)).toHaveLength(worldRows.length);
    expect(await db.select().from(calendarSystems)).toHaveLength(
      calRows.length
    );
    expect(await db.select().from(eras)).toHaveLength(eraRows.length);
    expect(await db.select().from(docBindings)).toHaveLength(bindingRows.length);
    expect(await db.select().from(openQuestions)).toHaveLength(
      questionRows.length
    );
    expect(await db.select().from(maps)).toHaveLength(mapRows.length);
    expect(await db.select().from(entities)).toHaveLength(entityRows.length);
    expect(await db.select().from(mapMarkers)).toHaveLength(markerRows.length);
    expect(await db.select().from(entityEraStates)).toHaveLength(
      eraStateRowsBefore.length
    );
    expect(await db.select().from(timelineEvents)).toHaveLength(
      timelineRows.length
    );
    expect(await db.select().from(entityRelations)).toHaveLength(
      relationRows.length
    );
    expect(await db.select().from(entitySources)).toHaveLength(
      sourceRows.length
    );
  });

  it('promotePdfDocs --dry-run returns the 4 planned Docs without calling createDocInFolder', async () => {
    const tmpDir = await makeTempDir('alberon-promote-dry-');
    const outputPath = path.join(tmpDir, 'promoted-docs.json');
    const mockAdapter = createMockDocsAdapter();

    const result = await promotePdfDocs({
      dryRun: true,
      docsAdapter: mockAdapter,
      outputPath,
    });

    expect(result.dryRun).toBe(true);
    expect(result.planned).toHaveLength(4);
    expect(result.planned.map((d) => d.title)).toEqual([
      'Calendário Gariano e Protocolo de Cânone',
      'Cairus e o Pentáculo',
      'Questões em Aberto de Alberon',
      'Atlas de Alberon (Hub)',
    ]);
    expect(result.planned.map((d) => d.role)).toEqual([
      'promoted_pdf',
      'promoted_pdf',
      'promoted_pdf',
      'hub_atlas',
    ]);
    expect(mockAdapter.createDocInFolder).not.toHaveBeenCalled();
  });

  it('promotePdfDocs live mode creates missing docs idempotently and seedAlberonWorld imports them', async () => {
    const tmpDir = await makeTempDir('alberon-promote-live-');
    const outputPath = path.join(tmpDir, 'promoted-docs.json');
    const mockAdapter = createMockDocsAdapter();

    const first = await promotePdfDocs({
      dryRun: false,
      docsAdapter: mockAdapter,
      outputPath,
    });
    expect(first.created).toHaveLength(4);
    expect(mockAdapter.createDocInFolder).toHaveBeenCalledTimes(4);

    const saved = JSON.parse(await readFile(outputPath, 'utf8')) as {
      docs: Array<{ title: string; googleDocId: string; role: string }>;
    };
    expect(saved.docs).toHaveLength(4);

    // Second run must skip existing docs
    const second = await promotePdfDocs({
      dryRun: false,
      docsAdapter: mockAdapter,
      outputPath,
    });
    expect(second.created).toHaveLength(0);
    expect(second.skipped).toHaveLength(4);
    expect(mockAdapter.createDocInFolder).toHaveBeenCalledTimes(4);

    // seedAlberonWorld consumes promoted-docs.json
    const assetsDir = await makeTempDir('alberon-seed-promoted-');
    const db = createDb(':memory:');
    await ensureSchema(db.$client);
    const storage = new LocalFsStorage(assetsDir);

    await seedAlberonWorld(db, storage, {
      skipLiveDocs: true,
      promotedDocsPath: outputPath,
    });

    const bindings = await db.select().from(docBindings);
    expect(bindings).toHaveLength(18);
    expect(bindings.filter((b) => b.role === 'promoted_pdf')).toHaveLength(3);
    expect(bindings.filter((b) => b.role === 'hub_atlas')).toHaveLength(1);
  });

  it('assertValidPngBuffer rejects empty/corrupt buffers and extractPdfAssets produces valid PNGs when PDF exists', async () => {
    expect(() => assertValidPngBuffer(Buffer.alloc(0), 'empty')).toThrow();
    expect(() =>
      assertValidPngBuffer(Buffer.from('not-a-png-header-at-all-123456'), 'bad')
    ).toThrow();

    if (!existsSync(DEFAULT_ALBERON_PDF_PATH)) {
      return;
    }

    const assetsDir = await makeTempDir('alberon-extract-assets-');
    const storage = new LocalFsStorage(assetsDir);
    const extracted = await extractPdfAssets({ storage });

    expect(extracted.alberonMap.key).toBe(ALBERON_MAP_ASSET_KEY);
    expect(extracted.alberonMap.width).toBe(1448);
    expect(extracted.alberonMap.height).toBe(1086);
    expect(extracted.alberonMap.bytes).toBeGreaterThan(100_000);

    expect(extracted.cairusPanorama.key).toBe(CAIRUS_PANORAMA_ASSET_KEY);
    expect(extracted.cairusPanorama.width).toBe(1942);
    expect(extracted.cairusPanorama.height).toBe(809);
    expect(extracted.cairusPanorama.bytes).toBeGreaterThan(100_000);

    const mapObj = await storage.get(ALBERON_MAP_ASSET_KEY);
    expect(mapObj).not.toBeNull();
    expect(readPngDimensions(mapObj!.data)).toEqual({ width: 1448, height: 1086 });
  }, 20_000);

  it('promotePdfDocs persists created Doc IDs incrementally even if a later Doc creation fails', async () => {
    const tmpDir = await makeTempDir('alberon-promote-partial-');
    const outputPath = path.join(tmpDir, 'promoted-docs.json');
    const mockAdapter = createMockDocsAdapter();
    let callCount = 0;
    mockAdapter.createDocInFolder = vi.fn(async (_folderId, title) => {
      callCount += 1;
      if (callCount === 3) {
        throw new Error('Simulated Drive timeout on Doc 3');
      }
      return { googleDocId: `partial-doc-${callCount}-${title.slice(0, 6)}` };
    });

    await expect(
      promotePdfDocs({
        dryRun: false,
        docsAdapter: mockAdapter,
        outputPath,
      })
    ).rejects.toThrow('Simulated Drive timeout on Doc 3');

    const partialManifest = JSON.parse(await readFile(outputPath, 'utf8')) as {
      docs: Array<{ title: string; googleDocId: string }>;
    };
    expect(partialManifest.docs).toHaveLength(2);

    // Retry with working adapter — must skip Docs 1-2 and only create Docs 3-4
    const retryAdapter = createMockDocsAdapter();
    const resumed = await promotePdfDocs({
      dryRun: false,
      docsAdapter: retryAdapter,
      outputPath,
    });
    expect(resumed.skipped).toHaveLength(2);
    expect(resumed.created).toHaveLength(2);
    expect(retryAdapter.createDocInFolder).toHaveBeenCalledTimes(2);
  });
});
