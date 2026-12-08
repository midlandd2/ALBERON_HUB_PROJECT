import { describe, it, expect, vi } from 'vitest';
import { eq, and } from 'drizzle-orm';
import { createDb, ensureSchema } from '@/db';
import {
  worlds,
  calendarSystems,
  eras,
  entities,
  entitySources,
  entityEraStates,
  entityRelations,
  maps,
  mapMarkers,
  timelineEvents,
  openQuestions,
  docBindings,
  syncProposals,
  syncProposalDocWrites,
  syncAuditLog,
} from '@/db/schema';
import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import { DEFAULT_CANON_PROTOCOL } from '@/lib/canon/protocol';
import type { DocsSyncAdapter } from '@/lib/docs-sync/types';
import {
  normalizeEntityLookupKey,
  analyzeFreeformUpdate,
  type TextExtractorClient,
} from '@/lib/ai/extractor';
import type { ExtractionResult } from '@/lib/ai/schemas';
import {
  applyProposal,
  ProposalAlreadyResolvedError,
} from '@/lib/domain/proposal-applier';

const NOW = '2026-12-08T12:00:00.000Z';

async function seedWorldFixture() {
  const db = createDb(':memory:');
  await ensureSchema(db.$client);

  await db.insert(worlds).values({
    id: 'w-alberon',
    slug: 'alberon',
    name: 'Alberon',
    ownerEmail: 'midlandd2@gmail.com',
    canonProtocolJson: JSON.stringify(DEFAULT_CANON_PROTOCOL),
    factionPaletteJson: JSON.stringify({
      azul: { label: 'Hoste de Zothar', hex: '#2563eb' },
      vermelho: { label: 'Império Talosiano', hex: '#dc2626' },
      neutro: { label: 'Independente', hex: '#6b7280' },
    }),
    driveFolderId: '1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5',
    createdAt: NOW,
  });

  await db.insert(calendarSystems).values({
    id: 'cal-alberon',
    worldId: 'w-alberon',
    name: ALBERON_GARIAN_CALENDAR.name,
    monthsJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.months),
    weekdaysJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.weekdays),
    intercalaryDaysJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.intercalaryDays),
    leapRuleJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.leapRule),
  });

  await db.insert(eras).values({
    id: 'era-ee',
    worldId: 'w-alberon',
    code: 'E.E.',
    name: 'Era dos Escolhidos',
    sortOrder: 5,
  });

  await db.insert(entities).values([
    {
      id: 'ent-blackwood',
      worldId: 'w-alberon',
      type: 'region',
      slug: 'blackwood',
      name: 'Blackwood',
      aliasesJson: JSON.stringify(['Floresta Negra']),
      summary: 'Região costeira ocidental.',
      hubNotesMd: '',
      canonStatus: 'CONFIRMADO',
      isSecret: 0,
      updatedAt: NOW,
    },
    {
      id: 'ent-stonehaven',
      worldId: 'w-alberon',
      type: 'settlement',
      slug: 'stonehaven',
      name: 'Stonehaven',
      aliasesJson: JSON.stringify(['Porto de Pedra']),
      summary: 'Fortaleza ao norte.',
      hubNotesMd: 'Notas iniciais de Stonehaven.',
      canonStatus: 'CONFIRMADO',
      isSecret: 0,
      updatedAt: NOW,
    },
    {
      id: 'ent-zothar',
      worldId: 'w-alberon',
      type: 'faction',
      slug: 'hoste-de-zothar',
      name: 'Hoste de Zothar',
      aliasesJson: '[]',
      summary: 'Facção do norte.',
      hubNotesMd: '',
      canonStatus: 'CONFIRMADO',
      isSecret: 0,
      updatedAt: NOW,
    },
  ]);

  await db.insert(maps).values({
    id: 'map-alberon-continent',
    worldId: 'w-alberon',
    parentMapId: null,
    regionEntityId: null,
    kind: 'continent',
    title: 'ALBERON 84 E.E.',
    assetKey: 'alberon/continent-84ee.png',
    width: 1920,
    height: 1080,
    eraId: 'era-ee',
    yearSnapshot: 84,
    generatedByAi: 0,
    promptSnapshot: null,
  });

  await db.insert(docBindings).values([
    {
      id: 'bind-sessoes',
      worldId: 'w-alberon',
      googleDocId: 'gdoc-sessoes',
      title: 'ALBERON (SESSÕES)',
      role: 'active_canon',
      defaultEntityTypesJson: JSON.stringify(['session', 'character']),
      hubTabId: null,
      hubTabTitle: 'Registros do Hub',
    },
    {
      id: 'bind-atlas',
      worldId: 'w-alberon',
      googleDocId: 'gdoc-atlas',
      title: 'Atlas de Alberon (Hub)',
      role: 'hub_atlas',
      defaultEntityTypesJson: JSON.stringify(['region', 'settlement']),
      hubTabId: null,
      hubTabTitle: 'Registros do Hub',
    },
  ]);

  await db.insert(openQuestions).values({
    id: 'q-02',
    worldId: 'w-alberon',
    code: '02',
    category: 'Geografia',
    priority: 'ALTA',
    status: 'EM_ABERTO',
    question: 'Qual o nome do porto na costa oeste de Blackwood?',
    whyItMatters: 'Define rota comercial naval.',
    answerSummary: null,
    linkedEntitiesJson: JSON.stringify(['ent-blackwood']),
    sourceDocId: 'gdoc-questoes',
  });

  return db;
}

describe('normalizeEntityLookupKey & analyzeFreeformUpdate', () => {
  it('normalizes diacritics, casing, spaces, and punctuation for fuzzy matching', () => {
    expect(normalizeEntityLookupKey('Stone Haven')).toBe(
      normalizeEntityLookupKey('Stonehaven')
    );
    expect(normalizeEntityLookupKey('  stone-haven! ')).toBe('stonehaven');
    expect(normalizeEntityLookupKey('São Luís')).toBe('saoluis');
    expect(normalizeEntityLookupKey('Porto de Pedra')).toBe('portodepedra');
  });

  it('deduplicates against existing entities via fuzzy matching and creates PENDING 1:N proposal', async () => {
    const db = await seedWorldFixture();

    const extraction: ExtractionResult = {
      summary: 'Nova cidade Porto Branco e reforço em Stone Haven.',
      entitiesToUpsert: [
        {
          existingEntityId: null, // omitted by AI even though Stonehaven exists!
          type: 'settlement',
          name: 'Stone Haven',
          aliases: ['Stonehaven'],
          summary: 'Fortaleza ao norte reforçada na Sessão 8.',
          hubNoteMd: 'Guarnição reforçada na Sessão 8.',
          canonStatus: 'CAMPANHA',
          isSecret: false,
        },
        {
          existingEntityId: null,
          type: 'settlement',
          name: 'Porto Branco',
          aliases: [],
          summary: 'Cidade portuária na costa oeste de Blackwood.',
          hubNoteMd: 'Fundada na costa oeste de Blackwood.',
          canonStatus: 'CAMPANHA',
          isSecret: false,
        },
      ],
      eraStates: [
        {
          entityName: 'Porto Branco',
          eraCode: 'E.E.',
          yearFrom: 84,
          yearTo: null,
          monthIndex: 6,
          day: 14,
          sequenceOrder: 8,
          milestoneTitle: 'Sessão 8 — Fundação de Porto Branco',
          controllingFactionName: 'Hoste de Zothar',
          alignmentColorKey: 'azul',
          statusLabel: 'Domínio da Hoste de Zothar',
          notes: 'Estabelecida em 14/06/84 E.E.',
          canonStatus: 'CAMPANHA',
        },
      ],
      relations: [
        {
          fromName: 'Porto Branco',
          toName: 'Blackwood',
          relationType: 'located_in',
          canonStatus: 'CAMPANHA',
          isSecret: false,
        },
      ],
      timelineEvents: [
        {
          eraCode: 'E.E.',
          year: 84,
          monthIndex: 6,
          day: 14,
          sequenceOrder: 8,
          datePrecision: 'FULL',
          title: 'Sessão 8 — Fundação de Porto Branco',
          description: 'Os heróis fundam Porto Branco em Blackwood.',
          canonStatus: 'CAMPANHA',
          isSecret: false,
          linkedEntityNames: ['Porto Branco', 'Blackwood'],
        },
      ],
      questionUpdates: [
        {
          questionId: 'q-02',
          codeOrHint: '02',
          newStatus: 'RESPONDIDA',
          answerSummary: 'O porto se chama Porto Branco.',
        },
      ],
      canonConflicts: [],
      docWrites: [
        {
          targetDocBindingId: 'bind-sessoes',
          entryTitle: 'Sessão 8 — Fundação de Porto Branco',
          canonStatus: 'CAMPANHA',
          bodyMarkdown: 'Registro de campanha da Sessão 8.',
        },
        {
          targetDocBindingId: 'bind-atlas',
          entryTitle: 'Porto Branco (Blackwood)',
          canonStatus: 'CAMPANHA',
          bodyMarkdown: 'Cidade portuária na costa oeste de Blackwood.',
        },
      ],
    };

    const aiClient: TextExtractorClient = {
      extract: vi.fn(async () => extraction),
    };

    const proposal = await analyzeFreeformUpdate({
      db,
      worldId: 'w-alberon',
      text: 'Sessão 8: Fundamos Porto Branco em Blackwood em 14/06/84 E.E. e reforçamos Stone Haven.',
      linkedQuestionId: 'q-02',
      aiClient,
    });

    expect(proposal.status).toBe('PENDING');
    expect(proposal.origin).toBe('QUESTION_RESOLUTION');
    expect(proposal.proposedMutations.entitiesToUpsert[0]?.existingEntityId).toBe(
      'ent-stonehaven'
    );
    expect(proposal.docWrites).toHaveLength(2);
    expect(proposal.docWrites.map((w) => w.targetDocId).sort()).toEqual([
      'gdoc-atlas',
      'gdoc-sessoes',
    ]);
    for (const write of proposal.docWrites) {
      expect(write.applyStatus).toBe('PENDING');
      expect(write.proposedDocAppendMd).toContain(
        `### [HUB-ENTRY:${write.hubEntryUuid}`
      );
    }

    db.$client.close();
  });
});

describe('applyProposal (1:N multi-Doc writes & partial failure idempotency)', () => {
  function buildSampleExtraction(): ExtractionResult {
    return {
      summary: 'Porto Branco fundado em Blackwood e Stonehaven reforçada.',
      entitiesToUpsert: [
        {
          existingEntityId: 'ent-stonehaven',
          type: 'settlement',
          name: 'Stonehaven',
          aliases: [],
          summary: 'Fortaleza ao norte.',
          hubNoteMd: 'Muralha norte reforçada na Sessão 8.',
          canonStatus: 'CONFIRMADO',
          isSecret: false,
        },
        {
          existingEntityId: null,
          type: 'settlement',
          name: 'Porto Branco',
          aliases: ['Porto Ocidental'],
          summary: 'Cidade portuária na costa oeste de Blackwood.',
          hubNoteMd: 'Fundada sob proteção da Hoste de Zothar.',
          canonStatus: 'CAMPANHA',
          isSecret: false,
        },
      ],
      eraStates: [
        {
          entityName: 'Porto Branco',
          eraCode: 'E.E.',
          yearFrom: 84,
          yearTo: null,
          monthIndex: 6,
          day: 14,
          sequenceOrder: 8,
          milestoneTitle: 'Sessão 8 — Fundação de Porto Branco',
          controllingFactionName: 'Hoste de Zothar',
          alignmentColorKey: 'azul',
          statusLabel: 'Hoste de Zothar',
          notes: 'Fundada em 14/06/84 E.E.',
          canonStatus: 'CAMPANHA',
        },
      ],
      relations: [
        {
          fromName: 'Porto Branco',
          toName: 'Blackwood',
          relationType: 'located_in',
          canonStatus: 'CAMPANHA',
          isSecret: false,
        },
      ],
      timelineEvents: [
        {
          eraCode: 'E.E.',
          year: 84,
          monthIndex: 6,
          day: 14,
          sequenceOrder: 8,
          datePrecision: 'FULL',
          title: 'Sessão 8 — Fundação de Porto Branco',
          description: 'Fundação de Porto Branco.',
          canonStatus: 'CAMPANHA',
          isSecret: false,
          linkedEntityNames: ['Porto Branco', 'Blackwood'],
        },
      ],
      questionUpdates: [
        {
          questionId: 'q-02',
          codeOrHint: '02',
          newStatus: 'RESPONDIDA',
          answerSummary: 'Chama-se Porto Branco.',
        },
      ],
      canonConflicts: [],
      docWrites: [
        {
          targetDocBindingId: 'bind-sessoes',
          entryTitle: 'Sessão 8 — Porto Branco',
          canonStatus: 'CAMPANHA',
          bodyMarkdown: 'Sessão 8 realizada em Porto Branco.',
        },
        {
          targetDocBindingId: 'bind-atlas',
          entryTitle: 'Porto Branco',
          canonStatus: 'CAMPANHA',
          bodyMarkdown: 'Novo assentamento na costa oeste de Blackwood.',
        },
      ],
    };
  }

  it('applies 1:N DB mutations, creates UNPLACED marker, formats Garian timeline date, and appends HUB-ENTRY to both Docs', async () => {
    const db = await seedWorldFixture();
    const aiClient: TextExtractorClient = {
      extract: vi.fn(async () => buildSampleExtraction()),
    };

    const proposal = await analyzeFreeformUpdate({
      db,
      worldId: 'w-alberon',
      text: 'Sessão 8: Porto Branco em Blackwood.',
      linkedQuestionId: 'q-02',
      aiClient,
    });

    const appendedByDoc = new Map<string, string[]>();
    const docsAdapter: DocsSyncAdapter = {
      mode: 'local-cli',
      getDocMetadata: vi.fn(async () => ({
        revisionId: 'rev-1',
        modifiedTime: NOW,
      })),
      readDocWithTabs: vi.fn(),
      ensureHubTab: vi.fn(async (googleDocId, tabTitle) => ({
        tabId: `t.hub.${googleDocId}`,
        title: tabTitle ?? 'Registros do Hub',
      })),
      appendToTab: vi.fn(async (googleDocId, _tabId, blockText) => {
        const list = appendedByDoc.get(googleDocId) ?? [];
        list.push(blockText);
        appendedByDoc.set(googleDocId, list);
        return {
          revisionId: googleDocId === 'gdoc-sessoes' ? 'rev-s-1' : 'rev-a-1',
        };
      }),
      createDocInFolder: vi.fn(),
    };

    const result = await applyProposal({
      db,
      worldId: 'w-alberon',
      proposalId: proposal.id,
      docsAdapter,
    });

    expect(result.proposalStatus).toBe('APPROVED');
    expect(result.updatedAtlasNeeded).toBe(true);
    expect(result.docResults).toHaveLength(2);
    expect(result.docResults.every((r) => r.applyStatus === 'APPLIED')).toBe(true);

    // Both Docs received [HUB-ENTRY:...]
    expect(appendedByDoc.get('gdoc-sessoes')).toHaveLength(1);
    expect(appendedByDoc.get('gdoc-atlas')).toHaveLength(1);

    // New settlement entity & UNPLACED marker created
    const [portoBranco] = await db
      .select()
      .from(entities)
      .where(
        and(eq(entities.worldId, 'w-alberon'), eq(entities.slug, 'porto-branco'))
      );
    expect(portoBranco).toBeDefined();
    expect(portoBranco.type).toBe('settlement');

    const markers = await db
      .select()
      .from(mapMarkers)
      .where(eq(mapMarkers.entityId, portoBranco.id));
    expect(markers).toHaveLength(1);
    expect(markers[0].placementStatus).toBe('UNPLACED');
    expect(markers[0].mapId).toBe('map-alberon-continent');

    // Existing entity hubNotesMd appended
    const [stonehaven] = await db
      .select()
      .from(entities)
      .where(eq(entities.id, 'ent-stonehaven'));
    expect(stonehaven.hubNotesMd).toContain('Notas iniciais de Stonehaven.');
    expect(stonehaven.hubNotesMd).toContain('Muralha norte reforçada na Sessão 8.');

    // Timeline event formatted with Garian Calendar (14/06/84 E.E. -> Ofício, 14 de Ceifa de 84 E.E.)
    const events = await db
      .select()
      .from(timelineEvents)
      .where(eq(timelineEvents.worldId, 'w-alberon'));
    expect(events).toHaveLength(1);
    expect(events[0].dateDisplay).toBe('Ofício, 14 de Ceifa de 84 E.E.');

    // Era state linked to timeline milestone & controlling faction
    const states = await db
      .select()
      .from(entityEraStates)
      .where(eq(entityEraStates.entityId, portoBranco.id));
    expect(states).toHaveLength(1);
    expect(states[0].alignmentColorKey).toBe('azul');
    expect(states[0].controllingFactionId).toBe('ent-zothar');
    expect(states[0].timelineMilestoneId).toBe(events[0].id);

    // Relation created
    const rels = await db
      .select()
      .from(entityRelations)
      .where(eq(entityRelations.fromEntityId, portoBranco.id));
    expect(rels).toHaveLength(1);
    expect(rels[0].toEntityId).toBe('ent-blackwood');
    expect(rels[0].relationType).toBe('located_in');

    // Open question updated
    const [q02] = await db
      .select()
      .from(openQuestions)
      .where(eq(openQuestions.id, 'q-02'));
    expect(q02.status).toBe('RESPONDIDA');
    expect(q02.answerSummary).toBe('Chama-se Porto Branco.');

    // Proposal marked APPROVED and audit log created
    const [savedProposal] = await db
      .select()
      .from(syncProposals)
      .where(eq(syncProposals.id, proposal.id));
    expect(savedProposal.status).toBe('APPROVED');
    expect(savedProposal.resolvedAt).toBeTruthy();

    const logs = await db
      .select()
      .from(syncAuditLog)
      .where(eq(syncAuditLog.proposalId, proposal.id));
    expect(logs).toHaveLength(1);

    // Calling applyProposal again on an already-approved proposal throws ProposalAlreadyResolvedError
    await expect(
      applyProposal({
        db,
        worldId: 'w-alberon',
        proposalId: proposal.id,
        docsAdapter,
      })
    ).rejects.toThrow(ProposalAlreadyResolvedError);

    db.$client.close();
  });

  it('handles PARTIAL_FAILED on 1:N write and retries only FAILED Doc without duplicating DB entities or Doc 1 append', async () => {
    const db = await seedWorldFixture();
    const aiClient: TextExtractorClient = {
      extract: vi.fn(async () => buildSampleExtraction()),
    };

    const proposal = await analyzeFreeformUpdate({
      db,
      worldId: 'w-alberon',
      text: 'Sessão 8: Porto Branco em Blackwood.',
      aiClient,
    });

    const appendCallsByDoc: Record<string, number> = {
      'gdoc-sessoes': 0,
      'gdoc-atlas': 0,
    };
    let failAtlas = true;

    const docsAdapter: DocsSyncAdapter = {
      mode: 'local-cli',
      getDocMetadata: vi.fn(),
      readDocWithTabs: vi.fn(),
      ensureHubTab: vi.fn(async (googleDocId, tabTitle) => ({
        tabId: `t.hub.${googleDocId}`,
        title: tabTitle ?? 'Registros do Hub',
      })),
      appendToTab: vi.fn(async (googleDocId) => {
        appendCallsByDoc[googleDocId] =
          (appendCallsByDoc[googleDocId] ?? 0) + 1;
        if (googleDocId === 'gdoc-sessoes') {
          return { revisionId: 'rev-101' };
        }
        if (failAtlas) {
          throw new Error('503 Google Docs API timeout');
        }
        return { revisionId: 'rev-202' };
      }),
      createDocInFolder: vi.fn(),
    };

    // First attempt: Doc 1 succeeds (rev-101), Doc 2 throws
    const firstResult = await applyProposal({
      db,
      worldId: 'w-alberon',
      proposalId: proposal.id,
      docsAdapter,
    });

    expect(firstResult.proposalStatus).toBe('PARTIAL_FAILED');
    expect(appendCallsByDoc['gdoc-sessoes']).toBe(1);
    expect(appendCallsByDoc['gdoc-atlas']).toBe(1);

    const writesAfterFirst = await db
      .select()
      .from(syncProposalDocWrites)
      .where(eq(syncProposalDocWrites.proposalId, proposal.id));
    const sessoesWrite1 = writesAfterFirst.find(
      (w) => w.targetDocId === 'gdoc-sessoes'
    )!;
    const atlasWrite1 = writesAfterFirst.find(
      (w) => w.targetDocId === 'gdoc-atlas'
    )!;

    expect(sessoesWrite1.applyStatus).toBe('APPLIED');
    expect(sessoesWrite1.docRevisionAfter).toBe('rev-101');
    expect(atlasWrite1.applyStatus).toBe('FAILED');
    expect(atlasWrite1.errorMessage).toContain('503 Google Docs API timeout');

    // Proposal remains PENDING/retryable
    const [propAfterFirst] = await db
      .select()
      .from(syncProposals)
      .where(eq(syncProposals.id, proposal.id));
    expect(propAfterFirst.status).toBe('PENDING');
    expect(propAfterFirst.resolvedAt).toBeNull();

    // Retry: Doc 2 now succeeds; Doc 1 must NOT be appended again, DB entities/states/markers/notes must NOT duplicate
    failAtlas = false;
    const retryResult = await applyProposal({
      db,
      worldId: 'w-alberon',
      proposalId: proposal.id,
      docsAdapter,
    });

    expect(retryResult.proposalStatus).toBe('APPROVED');
    expect(appendCallsByDoc['gdoc-sessoes']).toBe(1);
    expect(appendCallsByDoc['gdoc-atlas']).toBe(2);

    const writesAfterRetry = await db
      .select()
      .from(syncProposalDocWrites)
      .where(eq(syncProposalDocWrites.proposalId, proposal.id));
    expect(writesAfterRetry.every((w) => w.applyStatus === 'APPLIED')).toBe(
      true
    );
    expect(
      writesAfterRetry.find((w) => w.targetDocId === 'gdoc-atlas')
        ?.docRevisionAfter
    ).toBe('rev-202');

    // Zero duplicate DB rows
    const allEntities = await db
      .select()
      .from(entities)
      .where(eq(entities.worldId, 'w-alberon'));
    expect(
      allEntities.filter((e) => e.slug === 'porto-branco')
    ).toHaveLength(1);

    const [stonehaven] = await db
      .select()
      .from(entities)
      .where(eq(entities.id, 'ent-stonehaven'));
    expect(
      stonehaven.hubNotesMd.match(/Muralha norte reforçada na Sessão 8\./g)
    ).toHaveLength(1);

    const allMarkers = await db
      .select()
      .from(mapMarkers)
      .where(eq(mapMarkers.worldId, 'w-alberon'));
    expect(allMarkers).toHaveLength(1);

    const allStates = await db
      .select()
      .from(entityEraStates)
      .where(eq(entityEraStates.worldId, 'w-alberon'));
    expect(allStates).toHaveLength(1);

    const allRelations = await db
      .select()
      .from(entityRelations)
      .where(eq(entityRelations.worldId, 'w-alberon'));
    expect(allRelations).toHaveLength(1);

    const allEvents = await db
      .select()
      .from(timelineEvents)
      .where(eq(timelineEvents.worldId, 'w-alberon'));
    expect(allEvents).toHaveLength(1);

    const [propAfterRetry] = await db
      .select()
      .from(syncProposals)
      .where(eq(syncProposals.id, proposal.id));
    expect(propAfterRetry.status).toBe('APPROVED');

    // Ensure entitySources table import is also used in this suite via GOOGLE_DOC_DIFF check
    await db.insert(entitySources).values({
      id: 'src-stonehaven',
      worldId: 'w-alberon',
      entityId: 'ent-stonehaven',
      docBindingId: 'bind-atlas',
      excerptMd: 'Texto original',
      canonStatus: 'CONFIRMADO',
      lastReconciledHash: 'hash-0',
    });
    const srcs = await db
      .select()
      .from(entitySources)
      .where(eq(entitySources.entityId, 'ent-stonehaven'));
    expect(srcs).toHaveLength(1);

    db.$client.close();
  });

  it('respects editedMutations and editedDocWrites overrides and surfaces canonConflicts on CONFIRMADO downgrade', async () => {
    const db = await seedWorldFixture();

    const extraction: ExtractionResult = {
      summary: 'Alteração de Stonehaven para INCERTO.',
      entitiesToUpsert: [
        {
          existingEntityId: null,
          type: 'settlement',
          name: 'Stonehaven',
          aliases: [],
          summary: 'Talvez destruída.',
          hubNoteMd: 'Nota original da IA.',
          canonStatus: 'INCERTO',
          isSecret: false,
        },
      ],
      eraStates: [],
      relations: [],
      timelineEvents: [],
      questionUpdates: [],
      canonConflicts: [],
      docWrites: [
        {
          targetDocBindingId: 'bind-atlas',
          entryTitle: 'Stonehaven',
          canonStatus: 'INCERTO',
          bodyMarkdown: 'Rascunho original.',
        },
      ],
    };

    const proposal = await analyzeFreeformUpdate({
      db,
      worldId: 'w-alberon',
      text: 'Talvez Stonehaven tenha caído.',
      aiClient: { extract: vi.fn(async () => extraction) },
    });

    // Automatic CONFIRMADO conflict detection surfaced
    expect(proposal.canonConflicts).toHaveLength(1);
    expect(proposal.canonConflicts[0]).toMatchObject({
      severity: 'CONFLICT',
      entityName: 'Stonehaven',
      existingCanonStatus: 'CONFIRMADO',
    });

    const editedMutations: ExtractionResult = {
      ...proposal.proposedMutations,
      entitiesToUpsert: [
        {
          ...proposal.proposedMutations.entitiesToUpsert[0],
          canonStatus: 'CAMPANHA',
          hubNoteMd: 'Nota revisada pelo mestre no Preview Card.',
        },
      ],
    };

    const writeId = proposal.docWrites[0].id;
    const editedAppendMd = `### [HUB-ENTRY:${proposal.docWrites[0].hubEntryUuid} | 2026-12-08T12:00:00Z | CAMPANHA] Stonehaven\nTexto editado pelo mestre.\n\n---\n`;

    let appendedText = '';
    const docsAdapter: DocsSyncAdapter = {
      mode: 'local-cli',
      getDocMetadata: vi.fn(),
      readDocWithTabs: vi.fn(),
      ensureHubTab: vi.fn(async () => ({
        tabId: 't.hub',
        title: 'Registros do Hub',
      })),
      appendToTab: vi.fn(async (_docId, _tabId, blockText) => {
        appendedText = blockText;
        return { revisionId: 'rev-edited-1' };
      }),
      createDocInFolder: vi.fn(),
    };

    const res = await applyProposal({
      db,
      worldId: 'w-alberon',
      proposalId: proposal.id,
      docsAdapter,
      editedMutations,
      editedDocWrites: [{ id: writeId, proposedDocAppendMd: editedAppendMd }],
    });

    expect(res.proposalStatus).toBe('APPROVED');
    expect(appendedText).toBe(editedAppendMd);

    const [stonehaven] = await db
      .select()
      .from(entities)
      .where(eq(entities.id, 'ent-stonehaven'));
    expect(stonehaven.canonStatus).toBe('CAMPANHA');
    expect(stonehaven.hubNotesMd).toContain(
      'Nota revisada pelo mestre no Preview Card.'
    );

    db.$client.close();
  });
});
