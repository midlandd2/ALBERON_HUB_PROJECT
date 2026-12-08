import { describe, expect, it } from 'vitest';
import type {
  CanonConflict,
  ExtractionResult,
  SyncProposalDocWriteRecord,
  SyncProposalWithWrites,
} from '@/lib/ai/schemas';
import type { DocWriteApplyResult } from '@/lib/domain/proposal-applier';
import {
  buildDocWriteEditorState,
  getProposalActionState,
  partitionCanonAlerts,
  summarizeMutations,
} from '@/lib/updates/view-model';

describe('proposal view-model helpers', () => {
  describe('partitionCanonAlerts', () => {
    it('returns NONE severity when there are no alerts', () => {
      const result = partitionCanonAlerts([]);
      expect(result.conflicts).toEqual([]);
      expect(result.warnings).toEqual([]);
      expect(result.totalCount).toBe(0);
      expect(result.bannerSeverity).toBe('NONE');
      expect(result.hasBlockingConflicts).toBe(false);
    });

    it('returns WARNING severity when only WARNING items exist', () => {
      const alerts: CanonConflict[] = [
        {
          severity: 'WARNING',
          entityName: 'Norgüm',
          existingCanonStatus: 'INFERIDO',
          message: 'A localização exata ainda está em disputa.',
        },
      ];
      const result = partitionCanonAlerts(alerts);
      expect(result.conflicts).toHaveLength(0);
      expect(result.warnings).toHaveLength(1);
      expect(result.totalCount).toBe(1);
      expect(result.bannerSeverity).toBe('WARNING');
      expect(result.hasBlockingConflicts).toBe(false);
    });

    it('partitions CONFLICT and WARNING items and escalates banner to CONFLICT', () => {
      const alerts: CanonConflict[] = [
        {
          severity: 'WARNING',
          entityName: 'Voldor',
          existingCanonStatus: 'TRADIÇÃO',
          message: 'Fonte mitológica divergente.',
        },
        {
          severity: 'CONFLICT',
          entityName: 'Cairus',
          existingCanonStatus: 'CONFIRMADO',
          message: 'Tentativa de rebaixar registro CONFIRMADO para INCERTO.',
        },
        {
          severity: 'CONFLICT',
          entityName: 'Igreja Solar',
          existingCanonStatus: 'CONFIRMADO',
          message: 'Remoção proposta de entidade CONFIRMADO.',
        },
      ];
      const result = partitionCanonAlerts(alerts);
      expect(result.conflicts).toHaveLength(2);
      expect(result.warnings).toHaveLength(1);
      expect(result.totalCount).toBe(3);
      expect(result.bannerSeverity).toBe('CONFLICT');
      expect(result.hasBlockingConflicts).toBe(true);
      expect(result.bannerTitle).toContain('2');
    });
  });

  describe('summarizeMutations', () => {
    it('computes category counts, settlement placement counts, and human-readable badges', () => {
      const extraction: ExtractionResult = {
        summary: 'Cairus envia patrulha e funda posto em Turnarus.',
        entitiesToUpsert: [
          {
            existingEntityId: 'ent-cairus',
            type: 'settlement',
            name: 'Cairus',
            summary: 'Capital dos Cinco Reinos.',
            hubNoteMd: 'Enviou patrulha no inverno.',
            canonStatus: 'CONFIRMADO',
            isSecret: false,
          },
          {
            existingEntityId: null,
            type: 'settlement',
            name: 'Turnarus',
            summary: 'Novo entreposto de fronteira.',
            hubNoteMd: 'Fundado na Sessão 7.',
            canonStatus: 'CAMPANHA',
            isSecret: false,
          },
          {
            existingEntityId: null,
            type: 'character',
            name: 'Capitã Lyra',
            summary: 'Comandante da guarnição.',
            hubNoteMd: '',
            canonStatus: 'CAMPANHA',
            isSecret: true,
          },
        ],
        eraStates: [
          {
            entityName: 'Turnarus',
            eraCode: 'E.E.',
            yearFrom: 84,
            sequenceOrder: 20,
            alignmentColorKey: 'azul',
            statusLabel: 'Sob bandeira de Cairus',
            canonStatus: 'CAMPANHA',
          },
        ],
        relations: [
          {
            fromName: 'Cairus',
            toName: 'Turnarus',
            relationType: 'PROTEGE',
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
            sequenceOrder: 20,
            datePrecision: 'FULL',
            title: 'Fundação do posto de Turnarus',
            description: 'Guarnição estabelecida.',
            canonStatus: 'CAMPANHA',
            isSecret: false,
            linkedEntityNames: ['Cairus', 'Turnarus'],
          },
        ],
        questionUpdates: [
          {
            questionId: 'q-12',
            codeOrHint: 'Q-12',
            newStatus: 'RESPONDIDA',
            answerSummary: 'Confirmado como posto avançado de Cairus.',
          },
        ],
        canonConflicts: [],
        docWrites: [],
      };

      const summary = summarizeMutations(extraction);
      expect(summary.isEmpty).toBe(false);
      expect(summary.summary).toBe(extraction.summary);
      expect(summary.counts).toEqual({
        entitiesToUpsert: 3,
        entitiesToCreate: 2,
        entitiesToUpdate: 1,
        settlementsNeedingPlacement: 1,
        eraStates: 1,
        relations: 1,
        timelineEvents: 1,
        questionUpdates: 1,
        total: 7,
      });
      expect(summary.badges).toEqual([
        { key: 'entitiesToUpsert', label: '3 entidades', count: 3 },
        { key: 'eraStates', label: '1 estado de era', count: 1 },
        { key: 'relations', label: '1 relação', count: 1 },
        { key: 'timelineEvents', label: '1 evento', count: 1 },
        { key: 'questionUpdates', label: '1 pendência', count: 1 },
      ]);
    });

    it('returns empty badges when extraction has zero mutations', () => {
      const empty: ExtractionResult = {
        summary: 'Nenhuma alteração estrutural.',
        entitiesToUpsert: [],
        eraStates: [],
        relations: [],
        timelineEvents: [],
        questionUpdates: [],
        canonConflicts: [],
        docWrites: [],
      };

      const summary = summarizeMutations(empty);
      expect(summary.isEmpty).toBe(true);
      expect(summary.counts.total).toBe(0);
      expect(summary.badges).toEqual([]);
    });
  });

  describe('buildDocWriteEditorState', () => {
    it('groups 1:N docWrites by targetDocId, resolves Doc titles, and locks APPLIED entries', () => {
      const docWrites: SyncProposalDocWriteRecord[] = [
        {
          id: 'w-1',
          proposalId: 'prop-1',
          targetDocId: 'gdoc-cairus',
          targetTabTitle: 'Registros do Hub',
          hubEntryUuid: 'uuid-1',
          proposedDocAppendMd: '### [HUB-ENTRY:uuid-1] Turnarus',
          applyStatus: 'APPLIED',
          docRevisionAfter: 'rev-101',
          errorMessage: null,
        },
        {
          id: 'w-2',
          proposalId: 'prop-1',
          targetDocId: 'gdoc-timeline',
          targetTabTitle: 'Registros do Hub',
          hubEntryUuid: 'uuid-2',
          proposedDocAppendMd: '### [HUB-ENTRY:uuid-2] Evento 84 E.E.',
          applyStatus: 'FAILED',
          docRevisionAfter: null,
          errorMessage: '503 Google Docs unavailable',
        },
        {
          id: 'w-3',
          proposalId: 'prop-1',
          targetDocId: 'gdoc-cairus',
          targetTabTitle: '',
          hubEntryUuid: 'uuid-3',
          proposedDocAppendMd: '### [HUB-ENTRY:uuid-3] Capitã Lyra',
          applyStatus: 'PENDING',
          docRevisionAfter: null,
          errorMessage: null,
        },
      ];

      const titlesById = {
        'gdoc-cairus': 'Cairus e o Pentáculo',
        'gdoc-timeline': 'Linha do Tempo de Alberon',
      };

      const state = buildDocWriteEditorState(docWrites, titlesById);

      expect(state.totalWrites).toBe(3);
      expect(state.docCount).toBe(2);
      expect(state.appliedCount).toBe(1);
      expect(state.failedCount).toBe(1);
      expect(state.pendingCount).toBe(1);

      expect(state.items[0]).toMatchObject({
        id: 'w-1',
        docTitle: 'Cairus e o Pentáculo',
        targetTabTitle: 'Registros do Hub',
        isEditable: false,
      });
      expect(state.items[2]).toMatchObject({
        id: 'w-3',
        docTitle: 'Cairus e o Pentáculo',
        targetTabTitle: 'Registros do Hub',
        isEditable: true,
      });

      expect(state.groups).toHaveLength(2);
      expect(state.groups[0]).toMatchObject({
        targetDocId: 'gdoc-cairus',
        docTitle: 'Cairus e o Pentáculo',
        hasFailed: false,
        allApplied: false,
      });
      expect(state.groups[0].items).toHaveLength(2);

      expect(state.groups[1]).toMatchObject({
        targetDocId: 'gdoc-timeline',
        docTitle: 'Linha do Tempo de Alberon',
        hasFailed: true,
        allApplied: false,
      });
      expect(state.groups[1].items[0].errorMessage).toBe(
        '503 Google Docs unavailable'
      );
    });
  });

  describe('getProposalActionState', () => {
    const baseProposal = (
      status: SyncProposalWithWrites['status'],
      docWrites: SyncProposalDocWriteRecord[]
    ): Pick<SyncProposalWithWrites, 'status' | 'docWrites'> => ({
      status,
      docWrites,
    });

    const sampleWrites: SyncProposalDocWriteRecord[] = [
      {
        id: 'w-1',
        proposalId: 'prop-1',
        targetDocId: 'doc-1',
        targetTabTitle: 'Registros do Hub',
        hubEntryUuid: 'u-1',
        proposedDocAppendMd: 'entry 1',
        applyStatus: 'PENDING',
        docRevisionAfter: null,
        errorMessage: null,
      },
      {
        id: 'w-2',
        proposalId: 'prop-1',
        targetDocId: 'doc-2',
        targetTabTitle: 'Registros do Hub',
        hubEntryUuid: 'u-2',
        proposedDocAppendMd: 'entry 2',
        applyStatus: 'PENDING',
        docRevisionAfter: null,
        errorMessage: null,
      },
    ];

    it('returns READY when proposal is PENDING and no writes have failed', () => {
      const state = getProposalActionState(baseProposal('PENDING', sampleWrites));
      expect(state.phase).toBe('READY');
      expect(state.canApply).toBe(true);
      expect(state.canReject).toBe(true);
      expect(state.canRetryFailedDocs).toBe(false);
      expect(state.canEditMutations).toBe(true);
      expect(state.pendingDocWriteIds).toEqual(['w-1', 'w-2']);
    });

    it('returns PARTIAL_FAILED when docResults include a FAILED write so only failed Docs retry', () => {
      const docResults: DocWriteApplyResult[] = [
        {
          writeId: 'w-1',
          targetDocId: 'doc-1',
          applyStatus: 'APPLIED',
          docRevisionAfter: 'rev-1',
          errorMessage: null,
        },
        {
          writeId: 'w-2',
          targetDocId: 'doc-2',
          applyStatus: 'FAILED',
          docRevisionAfter: null,
          errorMessage: 'Timeout writing doc-2',
        },
      ];

      const state = getProposalActionState(
        baseProposal('PENDING', sampleWrites),
        docResults
      );

      expect(state.phase).toBe('PARTIAL_FAILED');
      expect(state.canApply).toBe(false);
      expect(state.canReject).toBe(false);
      expect(state.canRetryFailedDocs).toBe(true);
      expect(state.canEditMutations).toBe(false);
      expect(state.canEditFailedDocWrites).toBe(true);
      expect(state.appliedDocWriteIds).toEqual(['w-1']);
      expect(state.failedDocWriteIds).toEqual(['w-2']);
      expect(state.primaryActionLabel).toBe('Tentar novamente Docs com falha');
    });

    it('returns PARTIAL_FAILED even without docResults if stored docWrites already contain FAILED', () => {
      const storedFailed: SyncProposalDocWriteRecord[] = [
        { ...sampleWrites[0], applyStatus: 'APPLIED', docRevisionAfter: 'rev-1' },
        {
          ...sampleWrites[1],
          applyStatus: 'FAILED',
          errorMessage: 'Network error',
        },
      ];

      const state = getProposalActionState(baseProposal('PENDING', storedFailed));
      expect(state.phase).toBe('PARTIAL_FAILED');
      expect(state.canRetryFailedDocs).toBe(true);
      expect(state.failedDocWriteIds).toEqual(['w-2']);
    });

    it('returns APPROVED when proposal status is APPROVED or all docResults succeeded', () => {
      const stateFromStatus = getProposalActionState(
        baseProposal('APPROVED', [
          { ...sampleWrites[0], applyStatus: 'APPLIED' },
          { ...sampleWrites[1], applyStatus: 'APPLIED' },
        ])
      );
      expect(stateFromStatus.phase).toBe('APPROVED');
      expect(stateFromStatus.canApply).toBe(false);
      expect(stateFromStatus.canRetryFailedDocs).toBe(false);

      const stateFromResults = getProposalActionState(
        baseProposal('PENDING', sampleWrites),
        [
          { writeId: 'w-1', targetDocId: 'doc-1', applyStatus: 'APPLIED' },
          { writeId: 'w-2', targetDocId: 'doc-2', applyStatus: 'APPLIED' },
        ]
      );
      expect(stateFromResults.phase).toBe('APPROVED');
    });

    it('returns REJECTED when proposal status is REJECTED', () => {
      const state = getProposalActionState(
        baseProposal('REJECTED', sampleWrites)
      );
      expect(state.phase).toBe('REJECTED');
      expect(state.canApply).toBe(false);
      expect(state.canReject).toBe(false);
      expect(state.canRetryFailedDocs).toBe(false);
      expect(state.canEditMutations).toBe(false);
      expect(state.canEditFailedDocWrites).toBe(false);
    });
  });
});
