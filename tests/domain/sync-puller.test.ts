import { describe, it, expect, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDb, ensureSchema } from '@/db';
import {
  worlds,
  eras,
  entities,
  entitySources,
  docBindings,
  syncProposals,
  syncProposalDocWrites,
  syncAuditLog,
} from '@/db/schema';
import { DEFAULT_CANON_PROTOCOL } from '@/lib/canon/protocol';
import type { DocsSyncAdapter } from '@/lib/docs-sync/types';
import type {
  ExtractStructuredUpdateInput,
  TextExtractorClient,
} from '@/lib/ai/extractor';
import type { ExtractionResult } from '@/lib/ai/schemas';
import { applyProposal } from '@/lib/domain/proposal-applier';
import { hashSemanticText, pullDocsForWorld } from '@/lib/domain/sync-puller';

const NOW = '2026-12-08T12:00:00.000Z';
const KNOWN_HUB_UUID = '11111111-1111-4111-8111-111111111111';

async function seedPullFixture(initialAba1Text: string) {
  const db = createDb(':memory:');
  await ensureSchema(db.$client);

  await db.insert(worlds).values({
    id: 'w-alberon',
    slug: 'alberon',
    name: 'Alberon',
    ownerEmail: 'midlandd2@gmail.com',
    canonProtocolJson: JSON.stringify(DEFAULT_CANON_PROTOCOL),
    factionPaletteJson: '{}',
    driveFolderId: '1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5',
    createdAt: NOW,
  });

  await db.insert(eras).values({
    id: 'era-ee',
    worldId: 'w-alberon',
    code: 'E.E.',
    name: 'Era dos Escolhidos',
    sortOrder: 5,
  });

  await db.insert(docBindings).values({
    id: 'bind-geografia',
    worldId: 'w-alberon',
    googleDocId: 'gdoc-geografia',
    title: 'Geografia de Alberon',
    role: 'active_canon',
    defaultEntityTypesJson: JSON.stringify(['region', 'settlement', 'character']),
    hubTabId: 't.hub',
    hubTabTitle: 'Registros do Hub',
    lastRevisionId: 'rev-10',
    lastModifiedTime: '2026-12-08T10:00:00.000Z',
    lastSyncedHash: 'initial-hash',
    lastSyncedText: initialAba1Text,
  });

  await db.insert(entities).values({
    id: 'ent-duque-varek',
    worldId: 'w-alberon',
    type: 'character',
    slug: 'duque-varek',
    name: 'Duque Varek',
    aliasesJson: '[]',
    summary: 'Governante anterior de Stonehaven.',
    hubNotesMd: '',
    canonStatus: 'CONFIRMADO',
    isSecret: 0,
    updatedAt: NOW,
  });

  await db.insert(entitySources).values({
    id: 'src-varek-geo',
    worldId: 'w-alberon',
    entityId: 'ent-duque-varek',
    docBindingId: 'bind-geografia',
    excerptMd: 'Stonehaven é governada pelo Duque Varek.',
    canonStatus: 'CONFIRMADO',
    lastReconciledHash: 'initial-hash',
  });

  return db;
}

describe('pullDocsForWorld (Fluxo B)', () => {
  it('ignores known HUB-ENTRY blocks with whitespace/CRLF drift in Registros do Hub when Aba 1 is unchanged (anti-loop)', async () => {
    const baseAba1 = [
      '# Geografia de Alberon',
      '',
      'Stonehaven é a capital do norte.',
      'Stonehaven é governada pelo Duque Varek.',
    ].join('\n');

    const db = await seedPullFixture(baseAba1);

    // Record a previously applied HUB-ENTRY in sync_proposals + sync_proposal_doc_writes + sync_audit_log
    await db.insert(syncProposals).values({
      id: 'prop-prev',
      worldId: 'w-alberon',
      origin: 'HUB_INPUT',
      rawInput: 'Adicionar Porto Branco',
      proposedMutationsJson: '{}',
      canonConflictsJson: '[]',
      status: 'APPROVED',
      createdAt: NOW,
      resolvedAt: NOW,
    });

    await db.insert(syncProposalDocWrites).values({
      id: 'write-prev',
      proposalId: 'prop-prev',
      targetDocId: 'gdoc-geografia',
      targetTabTitle: 'Registros do Hub',
      hubEntryUuid: KNOWN_HUB_UUID,
      proposedDocAppendMd: `### [HUB-ENTRY:${KNOWN_HUB_UUID} | 2026-12-08T12:00:00Z | CAMPANHA] Porto Branco\nFundada na Sessão 8.\n\n---`,
      applyStatus: 'APPLIED',
      docRevisionAfter: 'rev-11',
    });

    await db.insert(syncAuditLog).values({
      id: 'audit-prev',
      worldId: 'w-alberon',
      proposalId: 'prop-prev',
      appliedSummary: 'Applied Porto Branco',
      resultsJson: JSON.stringify({
        dbMutationsApplied: true,
        appliedHubEntryUuids: [KNOWN_HUB_UUID],
      }),
      createdAt: NOW,
    });

    const docsAdapter: DocsSyncAdapter = {
      mode: 'local-cli',
      getDocMetadata: vi.fn(async () => ({
        revisionId: 'rev-12',
        modifiedTime: '2026-12-08T12:05:00.000Z',
      })),
      readDocWithTabs: vi.fn(async () => ({
        googleDocId: 'gdoc-geografia',
        title: 'Geografia de Alberon',
        revisionId: 'rev-12',
        modifiedTime: '2026-12-08T12:05:00.000Z',
        tabs: [
          {
            tabId: 't.0',
            title: 'Aba 1',
            // Same semantic prose with CRLF, trailing spaces, and extra blank lines
            text: '# Geografia de Alberon   \r\n\r\n\r\nStonehaven é a capital do norte.  \r\nStonehaven é governada pelo Duque Varek.\r\n   \r\n',
          },
          {
            tabId: 't.hub',
            title: 'Registros do Hub',
            // Google Docs normalized whitespace/CRLF around the known HUB-ENTRY block
            text: `\r\n  \r\n### [HUB-ENTRY:${KNOWN_HUB_UUID} | 2026-12-08T12:00:00Z | CAMPANHA] Porto Branco   \r\n\r\nFundada na Sessão 8.   \r\n\r\n---   \r\n\r\n`,
          },
        ],
      })),
      ensureHubTab: vi.fn(),
      appendToTab: vi.fn(),
      createDocInFolder: vi.fn(),
    };

    const aiExtractSpy = vi.fn();
    const aiClient: TextExtractorClient = {
      extract: aiExtractSpy,
    };

    const pullResult = await pullDocsForWorld({
      db,
      worldId: 'w-alberon',
      docsAdapter,
      aiClient,
    });

    expect(pullResult.checkedDocs).toBe(1);
    expect(pullResult.changedDocs).toBe(0);
    expect(pullResult.createdProposals).toHaveLength(0);
    expect(aiExtractSpy).not.toHaveBeenCalled();

    const proposals = await db
      .select()
      .from(syncProposals)
      .where(eq(syncProposals.origin, 'GOOGLE_DOC_DIFF'));
    expect(proposals).toHaveLength(0);

    db.$client.close();
  });

  it('detects Aba 1 edit/deletion, passes entity_sources context to extractor, creates PENDING GOOGLE_DOC_DIFF without premature deletion, and reconciles on approval', async () => {
    const baseAba1 = [
      '# Geografia de Alberon',
      'Stonehaven é a capital do norte.',
      'Stonehaven é governada pelo Duque Varek.',
    ].join('\n');

    const updatedAba1 = [
      '# Geografia de Alberon',
      'Stonehaven é a capital do norte.',
      'Vila de Bruma fica ao sul das colinas.',
    ].join('\n');

    const db = await seedPullFixture(baseAba1);

    const docsAdapter: DocsSyncAdapter = {
      mode: 'google-oauth',
      getDocMetadata: vi.fn(async () => ({
        revisionId: 'rev-25',
        modifiedTime: '2026-12-08T14:00:00.000Z',
      })),
      readDocWithTabs: vi.fn(async () => ({
        googleDocId: 'gdoc-geografia',
        title: 'Geografia de Alberon',
        revisionId: 'rev-25',
        modifiedTime: '2026-12-08T14:00:00.000Z',
        tabs: [
          {
            tabId: 't.0',
            title: 'Aba 1',
            text: updatedAba1,
          },
          {
            tabId: 't.hub',
            title: 'Registros do Hub',
            text: '',
          },
        ],
      })),
      ensureHubTab: vi.fn(),
      appendToTab: vi.fn(),
      createDocInFolder: vi.fn(),
    };

    let capturedInput: ExtractStructuredUpdateInput | null = null;
    const aiClient: TextExtractorClient = {
      extract: vi.fn(async (input): Promise<ExtractionResult> => {
        capturedInput = input;
        return {
          summary:
            'Aba 1 removeu menção ao Duque Varek e adicionou Vila de Bruma.',
          entitiesToUpsert: [
            {
              existingEntityId: 'ent-duque-varek',
              type: 'character',
              name: 'Duque Varek',
              aliases: [],
              summary: 'Governante anterior de Stonehaven.',
              hubNoteMd: '',
              canonStatus: 'INCERTO',
              isSecret: false,
              archiveReason:
                'Parágrafo sobre Duque Varek removido da Aba 1 de Geografia de Alberon.',
            },
            {
              existingEntityId: null,
              type: 'settlement',
              name: 'Vila de Bruma',
              aliases: [],
              summary: 'Vila ao sul das colinas.',
              hubNoteMd: 'Adicionada na Aba 1 de Geografia de Alberon.',
              canonStatus: 'CONFIRMADO',
              isSecret: false,
            },
          ],
          eraStates: [],
          relations: [],
          timelineEvents: [],
          questionUpdates: [],
          canonConflicts: [
            {
              severity: 'CONFLICT',
              entityName: 'Duque Varek',
              existingCanonStatus: 'CONFIRMADO',
              message:
                'Referência ao Duque Varek foi removida na Aba 1; confirmar arquivamento.',
            },
          ],
          docWrites: [],
        };
      }),
    };

    const pullResult = await pullDocsForWorld({
      db,
      worldId: 'w-alberon',
      docsAdapter,
      aiClient,
    });

    expect(pullResult.checkedDocs).toBe(1);
    expect(pullResult.changedDocs).toBe(1);
    expect(pullResult.createdProposals).toHaveLength(1);

    const created = pullResult.createdProposals[0];
    expect(created.origin).toBe('GOOGLE_DOC_DIFF');
    expect(created.status).toBe('PENDING');
    expect(created.docWrites).toHaveLength(0);

    // Extractor received entity_sources context and Aba 1 diff
    expect(capturedInput).not.toBeNull();
    expect(capturedInput!.mode).toBe('GOOGLE_DOC_DIFF');
    expect(capturedInput!.entitySources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entityId: 'ent-duque-varek',
          entityName: 'Duque Varek',
          excerptMd: 'Stonehaven é governada pelo Duque Varek.',
        }),
      ])
    );
    expect(capturedInput!.diffContext?.removedLines).toEqual([
      'Stonehaven é governada pelo Duque Varek.',
    ]);
    expect(capturedInput!.diffContext?.addedLines).toEqual([
      'Vila de Bruma fica ao sul das colinas.',
    ]);

    // Before approval: NO silent deletion or premature mutation of entities/entity_sources/docBindings
    const [varekBefore] = await db
      .select()
      .from(entities)
      .where(eq(entities.id, 'ent-duque-varek'));
    expect(varekBefore).toBeDefined();
    expect(varekBefore.canonStatus).toBe('CONFIRMADO');

    const [srcBefore] = await db
      .select()
      .from(entitySources)
      .where(eq(entitySources.id, 'src-varek-geo'));
    expect(srcBefore.lastReconciledHash).toBe('initial-hash');

    const [bindingBefore] = await db
      .select()
      .from(docBindings)
      .where(eq(docBindings.id, 'bind-geografia'));
    expect(bindingBefore.lastSyncedText).toBe(baseAba1);

    // Second pull while PENDING should NOT duplicate the exact same GOOGLE_DOC_DIFF proposal
    const secondPull = await pullDocsForWorld({
      db,
      worldId: 'w-alberon',
      docsAdapter,
      aiClient,
    });
    expect(secondPull.createdProposals).toHaveLength(0);

    // Now approve the GOOGLE_DOC_DIFF proposal via applyProposal
    const applyRes = await applyProposal({
      db,
      worldId: 'w-alberon',
      proposalId: created.id,
      docsAdapter,
    });

    expect(applyRes.proposalStatus).toBe('APPROVED');

    // docBindings metadata updated to new snapshot
    const [bindingAfter] = await db
      .select()
      .from(docBindings)
      .where(eq(docBindings.id, 'bind-geografia'));
    expect(bindingAfter.lastSyncedText).toBe(updatedAba1);
    expect(bindingAfter.lastSyncedHash).not.toBe('initial-hash');
    expect(bindingAfter.lastRevisionId).toBe('rev-25');
    expect(bindingAfter.lastModifiedTime).toBe('2026-12-08T14:00:00.000Z');

    // Duque Varek preserved (not silently deleted) and entitySources reconciled with archiveReason
    const [varekAfter] = await db
      .select()
      .from(entities)
      .where(eq(entities.id, 'ent-duque-varek'));
    expect(varekAfter.hubNotesMd).toContain('Duque Varek removido da Aba 1');

    const [srcVarekAfter] = await db
      .select()
      .from(entitySources)
      .where(eq(entitySources.id, 'src-varek-geo'));
    expect(srcVarekAfter.excerptMd).toContain('ARQUIVADO');
    expect(srcVarekAfter.lastReconciledHash).toBe(bindingAfter.lastSyncedHash);

    // Vila de Bruma created and has entity_sources provenance
    const [vila] = await db
      .select()
      .from(entities)
      .where(eq(entities.slug, 'vila-de-bruma'));
    expect(vila).toBeDefined();
    expect(vila.canonStatus).toBe('CONFIRMADO');

    const vilaSources = await db
      .select()
      .from(entitySources)
      .where(eq(entitySources.entityId, vila.id));
    expect(vilaSources).toHaveLength(1);
    expect(vilaSources[0].docBindingId).toBe('bind-geografia');
    expect(vilaSources[0].lastReconciledHash).toBe(bindingAfter.lastSyncedHash);

    db.$client.close();
  });

  it('does not loop on approved GOOGLE_DOC_DIFF when Registros do Hub retains non-HUB-ENTRY manual text', async () => {
    const baseAba1 = '# Geografia de Alberon\nStonehaven é a capital do norte.';
    const db = await seedPullFixture(baseAba1);

    const docsAdapter: DocsSyncAdapter = {
      mode: 'google-oauth',
      getDocMetadata: vi.fn(async () => ({
        revisionId: 'rev-30',
        modifiedTime: '2026-12-08T15:00:00.000Z',
      })),
      readDocWithTabs: vi.fn(async () => ({
        googleDocId: 'gdoc-geografia',
        title: 'Geografia de Alberon',
        revisionId: 'rev-30',
        modifiedTime: '2026-12-08T15:00:00.000Z',
        tabs: [
          {
            tabId: 't.0',
            title: 'Aba 1',
            text: baseAba1,
          },
          {
            tabId: 't.hub',
            title: 'Registros do Hub',
            text: '# Registros do Hub\n\nNota manual adicionada pelo mestre.',
          },
        ],
      })),
      ensureHubTab: vi.fn(),
      appendToTab: vi.fn(),
      createDocInFolder: vi.fn(),
    };

    const aiExtractSpy = vi.fn(async (): Promise<ExtractionResult> => ({
      summary: 'Nota manual em Registros do Hub incorporada.',
      entitiesToUpsert: [],
      eraStates: [],
      relations: [],
      timelineEvents: [],
      questionUpdates: [],
      canonConflicts: [],
      docWrites: [],
    }));
    const aiClient: TextExtractorClient = {
      extract: aiExtractSpy,
    };

    // First pull detects the new manual non-HUB-ENTRY text and creates 1 proposal
    const firstPull = await pullDocsForWorld({
      db,
      worldId: 'w-alberon',
      docsAdapter,
      aiClient,
    });
    expect(firstPull.changedDocs).toBe(1);
    expect(firstPull.createdProposals).toHaveLength(1);
    expect(aiExtractSpy).toHaveBeenCalledTimes(1);

    // Approve the proposal (updates binding.lastSyncedHash to diffMeta.newHash)
    const applyRes = await applyProposal({
      db,
      worldId: 'w-alberon',
      proposalId: firstPull.createdProposals[0].id,
      docsAdapter,
    });
    expect(applyRes.proposalStatus).toBe('APPROVED');

    // Subsequent pull with unchanged manual text in Registros do Hub must produce 0 proposals
    const subsequentPull = await pullDocsForWorld({
      db,
      worldId: 'w-alberon',
      docsAdapter,
      aiClient,
    });
    expect(subsequentPull.checkedDocs).toBe(1);
    expect(subsequentPull.changedDocs).toBe(0);
    expect(subsequentPull.createdProposals).toHaveLength(0);
    expect(aiExtractSpy).toHaveBeenCalledTimes(1);

    db.$client.close();
  });

  it('skips readDocWithTabs when getDocMetadata matches, and updates metadata after Fluxo A no-op pull so next pull skips readDocWithTabs', async () => {
    const baseAba1 = '# Geografia de Alberon\nStonehaven é a capital do norte.';
    const db = await seedPullFixture(baseAba1);
    const baseHash = hashSemanticText(baseAba1);

    // Seed binding with exact semantic hash and initial metadata
    await db
      .update(docBindings)
      .set({
        lastSyncedHash: baseHash,
        lastRevisionId: 'rev-10',
        lastModifiedTime: '2026-12-08T10:00:00.000Z',
      })
      .where(eq(docBindings.id, 'bind-geografia'));

    // Record known HUB-ENTRY as if Fluxo A just appended it
    await db.insert(syncProposals).values({
      id: 'prop-fluxo-a',
      worldId: 'w-alberon',
      origin: 'HUB_INPUT',
      rawInput: 'Fluxo A',
      proposedMutationsJson: '{}',
      canonConflictsJson: '[]',
      status: 'APPROVED',
      createdAt: NOW,
      resolvedAt: NOW,
    });
    await db.insert(syncProposalDocWrites).values({
      id: 'write-fluxo-a',
      proposalId: 'prop-fluxo-a',
      targetDocId: 'gdoc-geografia',
      targetTabTitle: 'Registros do Hub',
      hubEntryUuid: KNOWN_HUB_UUID,
      proposedDocAppendMd: `### [HUB-ENTRY:${KNOWN_HUB_UUID} | 2026-12-08T12:00:00Z | CAMPANHA] Nota\nConteúdo.\n\n---`,
      applyStatus: 'APPLIED',
      docRevisionAfter: 'rev-11',
    });

    const getDocMetadata = vi.fn(async () => ({
      revisionId: 'rev-11',
      modifiedTime: '2026-12-08T12:05:00.000Z',
    }));
    const readDocWithTabs = vi.fn(async () => ({
      googleDocId: 'gdoc-geografia',
      title: 'Geografia de Alberon',
      revisionId: 'rev-11',
      modifiedTime: '2026-12-08T12:05:00.000Z',
      tabs: [
        { tabId: 't.0', title: 'Aba 1', text: baseAba1 },
        {
          tabId: 't.hub',
          title: 'Registros do Hub',
          text: `### [HUB-ENTRY:${KNOWN_HUB_UUID} | 2026-12-08T12:00:00Z | CAMPANHA] Nota\nConteúdo.\n\n---`,
        },
      ],
    }));

    const docsAdapter: DocsSyncAdapter = {
      mode: 'google-oauth',
      getDocMetadata,
      readDocWithTabs,
      ensureHubTab: vi.fn(),
      appendToTab: vi.fn(),
      createDocInFolder: vi.fn(),
    };
    const aiClient: TextExtractorClient = {
      extract: vi.fn(),
    };

    // First pull: metadata bumped (rev-10 -> rev-11), so it reads once, strips known HUB-ENTRY,
    // sees unchanged semantic hash, and persists rev-11 + new modifiedTime to docBindings.
    const firstPull = await pullDocsForWorld({
      db,
      worldId: 'w-alberon',
      docsAdapter,
      aiClient,
    });
    expect(firstPull.checkedDocs).toBe(1);
    expect(firstPull.changedDocs).toBe(0);
    expect(getDocMetadata).toHaveBeenCalledTimes(1);
    expect(readDocWithTabs).toHaveBeenCalledTimes(1);

    const [updatedBinding] = await db
      .select()
      .from(docBindings)
      .where(eq(docBindings.id, 'bind-geografia'));
    expect(updatedBinding.lastRevisionId).toBe('rev-11');
    expect(updatedBinding.lastModifiedTime).toBe('2026-12-08T12:05:00.000Z');

    // Second pull: metadata matches stored binding -> skips readDocWithTabs completely
    const secondPull = await pullDocsForWorld({
      db,
      worldId: 'w-alberon',
      docsAdapter,
      aiClient,
    });
    expect(secondPull.checkedDocs).toBe(1);
    expect(secondPull.changedDocs).toBe(0);
    expect(getDocMetadata).toHaveBeenCalledTimes(2);
    expect(readDocWithTabs).toHaveBeenCalledTimes(1);

    db.$client.close();
  });
});
