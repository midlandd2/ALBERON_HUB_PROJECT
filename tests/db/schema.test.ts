import { describe, it, expect, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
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
  mapRegions,
  timelineEvents,
  openQuestions,
  docBindings,
  syncProposals,
  syncProposalDocWrites,
  syncAuditLog,
  oauthTokens,
} from '@/db/schema';
import { getEnv } from '@/lib/env';

describe('env validation and 17-table Drizzle schema', () => {
  it('validates default environment config via getEnv()', () => {
    const env = getEnv({} as NodeJS.ProcessEnv);
    expect(env.STORAGE_DRIVER).toBe('local');
    expect(env.AUTH_MODE).toBe('local');
    expect(env.GEMINI_TEXT_MODEL).toBe('gemini-2.5-flash');
    expect(env.DATABASE_URL).toContain('alberon-hub.db');
  });

  it('exports all 17 schema tables', () => {
    const allTables = [
      worlds,
      calendarSystems,
      eras,
      entities,
      entitySources,
      entityEraStates,
      entityRelations,
      maps,
      mapMarkers,
      mapRegions,
      timelineEvents,
      openQuestions,
      docBindings,
      syncProposals,
      syncProposalDocWrites,
      syncAuditLog,
      oauthTokens,
    ];
    expect(allTables).toHaveLength(17);
    for (const t of allTables) {
      expect(t).toBeDefined();
    }
  });
});

describe('multi-world schema isolation, constraints, and cascades', () => {
  const now = '2026-12-08T12:00:00.000Z';

  async function setupWorlds() {
    const db = createDb(':memory:');
    await ensureSchema(db.$client);

    await db.insert(worlds).values([
      {
        id: 'w1',
        slug: 'alberon',
        name: 'Alberon',
        ownerEmail: 'midlandd2@gmail.com',
        canonProtocolJson: '[]',
        factionPaletteJson: '{}',
        driveFolderId: '1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5',
        createdAt: now,
      },
      {
        id: 'w2',
        slug: 'other-world',
        name: 'Other World',
        ownerEmail: 'midlandd2@gmail.com',
        canonProtocolJson: '[]',
        factionPaletteJson: '{}',
        driveFolderId: null,
        createdAt: now,
      },
    ]);

    return db;
  }

  beforeEach(() => {
    // Fresh :memory: db is created per test via setupWorlds()
  });

  it('isolates entities by world_id and enforces unique (world_id, slug)', async () => {
    const db = await setupWorlds();

    await db.insert(entities).values([
      {
        id: 'ent-w1-blackwood',
        worldId: 'w1',
        type: 'region',
        slug: 'blackwood',
        name: 'Blackwood',
        aliasesJson: '[]',
        summary: 'Floresta sombria em Alberon',
        hubNotesMd: '',
        canonStatus: 'CONFIRMADO',
        isSecret: 0,
        updatedAt: now,
      },
      {
        id: 'ent-w2-blackwood',
        worldId: 'w2',
        type: 'region',
        slug: 'blackwood',
        name: 'Blackwood (Outro Mundo)',
        aliasesJson: '[]',
        summary: 'Mesmo slug permitido em outro mundo',
        hubNotesMd: '',
        canonStatus: 'CAMPANHA',
        isSecret: 0,
        updatedAt: now,
      },
    ]);

    const w1Entities = await db
      .select()
      .from(entities)
      .where(eq(entities.worldId, 'w1'));

    expect(w1Entities).toHaveLength(1);
    expect(w1Entities[0].id).toBe('ent-w1-blackwood');

    await expect(
      db.insert(entities).values({
        id: 'ent-w1-dup',
        worldId: 'w1',
        type: 'region',
        slug: 'blackwood',
        name: 'Duplicate Slug',
        aliasesJson: '[]',
        summary: '',
        hubNotesMd: '',
        canonStatus: 'INCERTO',
        isSecret: 0,
        updatedAt: now,
      })
    ).rejects.toThrow();
  });

  it('enforces entity_sources uniqueness on (entity_id, doc_binding_id)', async () => {
    const db = await setupWorlds();

    await db.insert(entities).values({
      id: 'ent-1',
      worldId: 'w1',
      type: 'settlement',
      slug: 'stonehaven',
      name: 'Stonehaven',
      aliasesJson: '[]',
      summary: 'Cidade',
      hubNotesMd: '',
      canonStatus: 'CONFIRMADO',
      isSecret: 0,
      updatedAt: now,
    });

    await db.insert(docBindings).values([
      {
        id: 'doc-1',
        worldId: 'w1',
        googleDocId: 'gdoc-1',
        title: 'Geografia de Alberon',
        role: 'active_canon',
        defaultEntityTypesJson: '["region","settlement"]',
        hubTabTitle: 'Registros do Hub',
      },
      {
        id: 'doc-2',
        worldId: 'w1',
        googleDocId: 'gdoc-2',
        title: 'ALBERON (SESSÕES)',
        role: 'active_canon',
        defaultEntityTypesJson: '["session"]',
        hubTabTitle: 'Registros do Hub',
      },
    ]);

    await db.insert(entitySources).values({
      id: 'src-1',
      worldId: 'w1',
      entityId: 'ent-1',
      docBindingId: 'doc-1',
      excerptMd: 'Trecho de geografia',
      canonStatus: 'CONFIRMADO',
      lastReconciledHash: 'hash-1',
    });

    // Different doc_binding_id for same entity succeeds
    await db.insert(entitySources).values({
      id: 'src-2',
      worldId: 'w1',
      entityId: 'ent-1',
      docBindingId: 'doc-2',
      excerptMd: 'Trecho de sessao',
      canonStatus: 'CAMPANHA',
      lastReconciledHash: 'hash-2',
    });

    // Duplicate (entity_id, doc_binding_id) fails
    await expect(
      db.insert(entitySources).values({
        id: 'src-dup',
        worldId: 'w1',
        entityId: 'ent-1',
        docBindingId: 'doc-1',
        excerptMd: 'Duplicado',
        canonStatus: 'CONFIRMADO',
        lastReconciledHash: 'hash-dup',
      })
    ).rejects.toThrow();
  });

  it('supports entity_era_states with timelineMilestoneId and sequenceOrder', async () => {
    const db = await setupWorlds();

    await db.insert(eras).values({
      id: 'era-ee',
      worldId: 'w1',
      code: 'E.E.',
      name: 'Era dos Escolhidos',
      sortOrder: 5,
    });

    await db.insert(entities).values([
      {
        id: 'ent-stonehaven',
        worldId: 'w1',
        type: 'settlement',
        slug: 'stonehaven',
        name: 'Stonehaven',
        aliasesJson: '[]',
        summary: '',
        hubNotesMd: '',
        canonStatus: 'CONFIRMADO',
        isSecret: 0,
        updatedAt: now,
      },
      {
        id: 'ent-imperio',
        worldId: 'w1',
        type: 'faction',
        slug: 'imperio',
        name: 'Império',
        aliasesJson: '[]',
        summary: '',
        hubNotesMd: '',
        canonStatus: 'CONFIRMADO',
        isSecret: 0,
        updatedAt: now,
      },
    ]);

    await db.insert(timelineEvents).values({
      id: 'evt-s1',
      worldId: 'w1',
      eraId: 'era-ee',
      year: 84,
      monthIndex: 1,
      day: 5,
      sequenceOrder: 1,
      datePrecision: 'FULL',
      dateDisplay: 'Vigília, 5 de Alvor de 84 E.E.',
      title: 'Sessão 1 — Queda de Stonehaven',
      description: 'Controle tomado pelo Império',
      canonStatus: 'CAMPANHA',
      isSecret: 0,
      linkedEntitiesJson: '["ent-stonehaven"]',
    });

    await db.insert(entityEraStates).values({
      id: 'state-1',
      worldId: 'w1',
      entityId: 'ent-stonehaven',
      eraId: 'era-ee',
      yearFrom: 84,
      yearTo: null,
      monthIndex: 1,
      day: 5,
      timelineMilestoneId: 'evt-s1',
      sequenceOrder: 1,
      controllingFactionId: 'ent-imperio',
      alignmentColorKey: 'vermelho',
      statusLabel: 'Ocupação imperial',
      notes: 'Marco intra-anual da Sessão 1',
      canonStatus: 'CAMPANHA',
    });

    const states = await db
      .select()
      .from(entityEraStates)
      .where(eq(entityEraStates.entityId, 'ent-stonehaven'));

    expect(states).toHaveLength(1);
    expect(states[0].timelineMilestoneId).toBe('evt-s1');
    expect(states[0].sequenceOrder).toBe(1);

    // Deleting milestone sets timeline_milestone_id to null (ON DELETE SET NULL)
    await db.delete(timelineEvents).where(eq(timelineEvents.id, 'evt-s1'));

    const updatedStates = await db
      .select()
      .from(entityEraStates)
      .where(eq(entityEraStates.id, 'state-1'));

    expect(updatedStates[0].timelineMilestoneId).toBeNull();
  });

  it('cascades deletes from sync_proposals to sync_proposal_doc_writes', async () => {
    const db = await setupWorlds();

    await db.insert(syncProposals).values({
      id: 'prop-1',
      worldId: 'w1',
      origin: 'HUB_INPUT',
      rawInput: 'Adicionar Porto Branco em Blackwood',
      proposedMutationsJson: '{}',
      canonConflictsJson: '[]',
      status: 'PENDING',
      createdAt: now,
    });

    await db.insert(syncProposalDocWrites).values([
      {
        id: 'write-1',
        proposalId: 'prop-1',
        targetDocId: 'gdoc-atlas',
        targetTabTitle: 'Registros do Hub',
        hubEntryUuid: 'uuid-1',
        proposedDocAppendMd: '### [HUB-ENTRY:uuid-1 | 2026-12-08T12:00:00Z | CAMPANHA] Porto Branco',
        applyStatus: 'PENDING',
      },
      {
        id: 'write-2',
        proposalId: 'prop-1',
        targetDocId: 'gdoc-sessoes',
        targetTabTitle: 'Registros do Hub',
        hubEntryUuid: 'uuid-2',
        proposedDocAppendMd: '### [HUB-ENTRY:uuid-2 | 2026-12-08T12:00:00Z | CAMPANHA] Sessão',
        applyStatus: 'PENDING',
      },
    ]);

    const beforeDelete = await db
      .select()
      .from(syncProposalDocWrites)
      .where(eq(syncProposalDocWrites.proposalId, 'prop-1'));
    expect(beforeDelete).toHaveLength(2);

    await db.delete(syncProposals).where(eq(syncProposals.id, 'prop-1'));

    const afterDelete = await db
      .select()
      .from(syncProposalDocWrites)
      .where(eq(syncProposalDocWrites.proposalId, 'prop-1'));
    expect(afterDelete).toHaveLength(0);
  });
});
