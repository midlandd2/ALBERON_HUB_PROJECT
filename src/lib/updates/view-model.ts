import type {
  CanonConflict,
  ExtractionResult,
  SyncProposalDocWriteRecord,
  SyncProposalWithWrites,
} from '@/lib/ai/schemas';
import type { DocWriteApplyResult } from '@/lib/domain/proposal-applier';

export type CanonBannerSeverity = 'NONE' | 'WARNING' | 'CONFLICT';

export interface CanonAlertsPartition {
  conflicts: CanonConflict[];
  warnings: CanonConflict[];
  totalCount: number;
  bannerSeverity: CanonBannerSeverity;
  hasBlockingConflicts: boolean;
  bannerTitle: string;
}

export type MutationCategoryKey =
  | 'entitiesToUpsert'
  | 'eraStates'
  | 'relations'
  | 'timelineEvents'
  | 'questionUpdates';

export interface MutationCategoryBadge {
  key: MutationCategoryKey;
  label: string;
  count: number;
}

export interface MutationSummary {
  summary: string;
  counts: {
    entitiesToUpsert: number;
    entitiesToCreate: number;
    entitiesToUpdate: number;
    settlementsNeedingPlacement: number;
    eraStates: number;
    relations: number;
    timelineEvents: number;
    questionUpdates: number;
    total: number;
  };
  badges: MutationCategoryBadge[];
  isEmpty: boolean;
}

export interface DocWriteEditorItem {
  id: string;
  proposalId: string;
  targetDocId: string;
  docTitle: string;
  targetTabTitle: string;
  hubEntryUuid: string;
  applyStatus: 'PENDING' | 'APPLIED' | 'FAILED';
  docRevisionAfter: string | null;
  errorMessage: string | null;
  proposedDocAppendMd: string;
  isEditable: boolean;
}

export interface DocWriteGroup {
  targetDocId: string;
  docTitle: string;
  targetTabTitle: string;
  items: DocWriteEditorItem[];
  hasFailed: boolean;
  allApplied: boolean;
}

export interface DocWriteEditorState {
  totalWrites: number;
  docCount: number;
  appliedCount: number;
  failedCount: number;
  pendingCount: number;
  items: DocWriteEditorItem[];
  groups: DocWriteGroup[];
}

export type ProposalModalPhase =
  | 'READY'
  | 'PARTIAL_FAILED'
  | 'APPROVED'
  | 'REJECTED';

export interface ProposalActionState {
  phase: ProposalModalPhase;
  canApply: boolean;
  canReject: boolean;
  canRetryFailedDocs: boolean;
  canEditMutations: boolean;
  canEditFailedDocWrites: boolean;
  failedDocWriteIds: string[];
  appliedDocWriteIds: string[];
  pendingDocWriteIds: string[];
  primaryActionLabel: string;
  statusMessage: string;
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function partitionCanonAlerts(
  alerts: readonly CanonConflict[]
): CanonAlertsPartition {
  const conflicts: CanonConflict[] = [];
  const warnings: CanonConflict[] = [];

  for (const alert of alerts) {
    if (alert.severity === 'CONFLICT') {
      conflicts.push(alert);
    } else {
      warnings.push(alert);
    }
  }

  const totalCount = conflicts.length + warnings.length;
  let bannerSeverity: CanonBannerSeverity = 'NONE';
  let bannerTitle = 'Sem alertas de cânone';

  if (conflicts.length > 0) {
    bannerSeverity = 'CONFLICT';
    const conflictText = pluralize(
      conflicts.length,
      'conflito de cânone CONFIRMADO',
      'conflitos de cânone CONFIRMADO'
    );
    bannerTitle =
      warnings.length > 0
        ? `${conflictText} e ${pluralize(warnings.length, 'aviso', 'avisos')}`
        : conflictText;
  } else if (warnings.length > 0) {
    bannerSeverity = 'WARNING';
    bannerTitle = pluralize(
      warnings.length,
      'aviso de cânone',
      'avisos de cânone'
    );
  }

  return {
    conflicts,
    warnings,
    totalCount,
    bannerSeverity,
    hasBlockingConflicts: conflicts.length > 0,
    bannerTitle,
  };
}

export function summarizeMutations(
  mutations: Pick<
    ExtractionResult,
    | 'summary'
    | 'entitiesToUpsert'
    | 'eraStates'
    | 'relations'
    | 'timelineEvents'
    | 'questionUpdates'
  >
): MutationSummary {
  const entitiesToUpsert = mutations.entitiesToUpsert.length;
  const entitiesToCreate = mutations.entitiesToUpsert.filter(
    (e) => !e.existingEntityId
  ).length;
  const entitiesToUpdate = entitiesToUpsert - entitiesToCreate;
  const settlementsNeedingPlacement = mutations.entitiesToUpsert.filter(
    (e) => e.type === 'settlement' && !e.existingEntityId
  ).length;
  const eraStates = mutations.eraStates.length;
  const relations = mutations.relations.length;
  const timelineEvents = mutations.timelineEvents.length;
  const questionUpdates = mutations.questionUpdates.length;

  const total =
    entitiesToUpsert +
    eraStates +
    relations +
    timelineEvents +
    questionUpdates;

  const badges: MutationCategoryBadge[] = [];
  if (entitiesToUpsert > 0) {
    badges.push({
      key: 'entitiesToUpsert',
      label: pluralize(entitiesToUpsert, 'entidade', 'entidades'),
      count: entitiesToUpsert,
    });
  }
  if (eraStates > 0) {
    badges.push({
      key: 'eraStates',
      label: pluralize(eraStates, 'estado de era', 'estados de era'),
      count: eraStates,
    });
  }
  if (relations > 0) {
    badges.push({
      key: 'relations',
      label: pluralize(relations, 'relação', 'relações'),
      count: relations,
    });
  }
  if (timelineEvents > 0) {
    badges.push({
      key: 'timelineEvents',
      label: pluralize(timelineEvents, 'evento', 'eventos'),
      count: timelineEvents,
    });
  }
  if (questionUpdates > 0) {
    badges.push({
      key: 'questionUpdates',
      label: pluralize(questionUpdates, 'pendência', 'pendências'),
      count: questionUpdates,
    });
  }

  return {
    summary: mutations.summary,
    counts: {
      entitiesToUpsert,
      entitiesToCreate,
      entitiesToUpdate,
      settlementsNeedingPlacement,
      eraStates,
      relations,
      timelineEvents,
      questionUpdates,
      total,
    },
    badges,
    isEmpty: total === 0,
  };
}

function resolveDocTitle(
  targetDocId: string,
  docTitlesById: Record<string, string> | ReadonlyMap<string, string>
): string {
  if (docTitlesById instanceof Map) {
    return docTitlesById.get(targetDocId) || targetDocId;
  }
  return (docTitlesById as Record<string, string>)[targetDocId] || targetDocId;
}

export function buildDocWriteEditorState(
  docWrites: readonly SyncProposalDocWriteRecord[],
  docTitlesById: Record<string, string> | ReadonlyMap<string, string> = {}
): DocWriteEditorState {
  const items: DocWriteEditorItem[] = [];
  const groupMap = new Map<string, DocWriteEditorItem[]>();

  let appliedCount = 0;
  let failedCount = 0;
  let pendingCount = 0;

  for (const write of docWrites) {
    if (write.applyStatus === 'APPLIED') {
      appliedCount += 1;
    } else if (write.applyStatus === 'FAILED') {
      failedCount += 1;
    } else {
      pendingCount += 1;
    }

    const item: DocWriteEditorItem = {
      id: write.id,
      proposalId: write.proposalId,
      targetDocId: write.targetDocId,
      docTitle: resolveDocTitle(write.targetDocId, docTitlesById),
      targetTabTitle: write.targetTabTitle?.trim() || 'Registros do Hub',
      hubEntryUuid: write.hubEntryUuid,
      applyStatus: write.applyStatus,
      docRevisionAfter: write.docRevisionAfter,
      errorMessage: write.errorMessage,
      proposedDocAppendMd: write.proposedDocAppendMd,
      isEditable: write.applyStatus !== 'APPLIED',
    };

    items.push(item);

    const groupItems = groupMap.get(write.targetDocId) ?? [];
    groupItems.push(item);
    groupMap.set(write.targetDocId, groupItems);
  }

  const groups: DocWriteGroup[] = Array.from(groupMap.entries()).map(
    ([targetDocId, groupItems]) => ({
      targetDocId,
      docTitle: groupItems[0]?.docTitle ?? targetDocId,
      targetTabTitle: groupItems[0]?.targetTabTitle ?? 'Registros do Hub',
      items: groupItems,
      hasFailed: groupItems.some((item) => item.applyStatus === 'FAILED'),
      allApplied:
        groupItems.length > 0 &&
        groupItems.every((item) => item.applyStatus === 'APPLIED'),
    })
  );

  return {
    totalWrites: items.length,
    docCount: groups.length,
    appliedCount,
    failedCount,
    pendingCount,
    items,
    groups,
  };
}

export function getProposalActionState(
  proposal: Pick<SyncProposalWithWrites, 'status' | 'docWrites'>,
  docResults?: readonly DocWriteApplyResult[] | null
): ProposalActionState {
  const resultByWriteId = new Map<string, DocWriteApplyResult>();
  for (const result of docResults ?? []) {
    resultByWriteId.set(result.writeId, result);
  }

  const appliedDocWriteIds: string[] = [];
  const failedDocWriteIds: string[] = [];
  const pendingDocWriteIds: string[] = [];

  for (const write of proposal.docWrites) {
    const effectiveStatus =
      resultByWriteId.get(write.id)?.applyStatus ?? write.applyStatus;
    if (effectiveStatus === 'APPLIED') {
      appliedDocWriteIds.push(write.id);
    } else if (effectiveStatus === 'FAILED') {
      failedDocWriteIds.push(write.id);
    } else {
      pendingDocWriteIds.push(write.id);
    }
  }

  for (const result of docResults ?? []) {
    if (proposal.docWrites.some((w) => w.id === result.writeId)) continue;
    if (result.applyStatus === 'APPLIED') {
      appliedDocWriteIds.push(result.writeId);
    } else if (result.applyStatus === 'FAILED') {
      failedDocWriteIds.push(result.writeId);
    } else {
      pendingDocWriteIds.push(result.writeId);
    }
  }

  let phase: ProposalModalPhase = 'READY';
  if (proposal.status === 'REJECTED') {
    phase = 'REJECTED';
  } else if (failedDocWriteIds.length > 0) {
    phase = 'PARTIAL_FAILED';
  } else if (
    proposal.status === 'APPROVED' ||
    (docResults !== undefined &&
      docResults !== null &&
      docResults.length > 0 &&
      pendingDocWriteIds.length === 0)
  ) {
    phase = 'APPROVED';
  }

  switch (phase) {
    case 'APPROVED':
      return {
        phase,
        canApply: false,
        canReject: false,
        canRetryFailedDocs: false,
        canEditMutations: false,
        canEditFailedDocWrites: false,
        failedDocWriteIds,
        appliedDocWriteIds,
        pendingDocWriteIds,
        primaryActionLabel: 'Aplicado',
        statusMessage: 'Proposta confirmada e aplicada no Hub e nos Google Docs.',
      };
    case 'REJECTED':
      return {
        phase,
        canApply: false,
        canReject: false,
        canRetryFailedDocs: false,
        canEditMutations: false,
        canEditFailedDocWrites: false,
        failedDocWriteIds,
        appliedDocWriteIds,
        pendingDocWriteIds,
        primaryActionLabel: 'Rejeitado',
        statusMessage: 'Proposta rejeitada; nenhuma alteração foi aplicada.',
      };
    case 'PARTIAL_FAILED':
      return {
        phase,
        canApply: false,
        canReject: false,
        canRetryFailedDocs: true,
        canEditMutations: false,
        canEditFailedDocWrites: true,
        failedDocWriteIds,
        appliedDocWriteIds,
        pendingDocWriteIds,
        primaryActionLabel: 'Tentar novamente Docs com falha',
        statusMessage:
          'O banco do Hub foi atualizado, mas algumas escritas no Google Docs falharam. Docs já aplicados permanecerão intactos no reenvio.',
      };
    case 'READY':
    default:
      return {
        phase: 'READY',
        canApply: true,
        canReject: true,
        canRetryFailedDocs: false,
        canEditMutations: true,
        canEditFailedDocWrites: true,
        failedDocWriteIds,
        appliedDocWriteIds,
        pendingDocWriteIds,
        primaryActionLabel: 'Confirmar e Aplicar',
        statusMessage:
          'Revise as mutações no Hub, alertas de cânone e blocos que serão anexados em Registros do Hub.',
      };
  }
}
