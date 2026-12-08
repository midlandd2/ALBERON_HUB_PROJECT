'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type {
  SyncProposalDocWriteRecord,
  SyncProposalWithWrites,
} from '@/lib/ai/schemas';
import { CANON_STATUS_META } from '@/lib/canon/protocol';
import type {
  ApplyProposalResult,
  DocWriteApplyResult,
} from '@/lib/domain/proposal-applier';
import {
  buildDocWriteEditorState,
  getProposalActionState,
  partitionCanonAlerts,
  summarizeMutations,
} from '@/lib/updates/view-model';

export interface ProposalResolvedOutcome {
  proposalId: string;
  status: 'APPROVED' | 'PARTIAL_FAILED' | 'REJECTED';
  updatedAtlasNeeded?: boolean;
}

interface ProposalPreviewModalProps {
  worldSlug: string;
  proposal: SyncProposalWithWrites | null;
  docTitlesById?: Record<string, string>;
  queueInfo?: { index: number; total: number } | null;
  onClose: () => void;
  onProposalResolved?: (outcome: ProposalResolvedOutcome) => void;
}

type MobileSectionTab = 'all' | 'mutations' | 'canon' | 'docs';

const ORIGIN_LABELS: Record<SyncProposalWithWrites['origin'], string> = {
  HUB_INPUT: 'Entrada no Hub',
  GOOGLE_DOC_DIFF: 'Alteração em Google Doc',
  QUESTION_RESOLUTION: 'Resolução de Pendência',
};

const WRITE_STATUS_STYLE: Record<
  SyncProposalDocWriteRecord['applyStatus'],
  { label: string; classes: string }
> = {
  PENDING: {
    label: 'Pendente',
    classes: 'border-stone-700 bg-stone-800 text-stone-300',
  },
  APPLIED: {
    label: 'Aplicado',
    classes: 'border-emerald-700/60 bg-emerald-950/60 text-emerald-200',
  },
  FAILED: {
    label: 'Falhou',
    classes: 'border-red-700/60 bg-red-950/60 text-red-200',
  },
};

export function ProposalPreviewModal({
  worldSlug,
  proposal,
  docTitlesById = {},
  queueInfo = null,
  onClose,
  onProposalResolved,
}: ProposalPreviewModalProps) {
  const router = useRouter();
  const [editedBodies, setEditedBodies] = useState<Record<string, string>>({});
  const [docResults, setDocResults] = useState<DocWriteApplyResult[] | null>(
    null
  );
  const [statusOverride, setStatusOverride] = useState<
    SyncProposalWithWrites['status'] | null
  >(null);
  const [submitting, setSubmitting] = useState<'apply' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [activeTab, setActiveTab] = useState<MobileSectionTab>('all');

  useEffect(() => {
    if (!proposal) return;
    const initialBodies: Record<string, string> = {};
    for (const write of proposal.docWrites) {
      initialBodies[write.id] = write.proposedDocAppendMd;
    }
    setEditedBodies(initialBodies);
    setDocResults(null);
    setStatusOverride(null);
    setSubmitting(null);
    setError(null);
    setAuthRequired(false);
    setActiveTab('all');
  }, [proposal]);

  useEffect(() => {
    if (!proposal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [proposal, submitting, onClose]);

  const effectiveDocWrites = useMemo<SyncProposalDocWriteRecord[]>(() => {
    if (!proposal) return [];
    const resultsMap = new Map(
      (docResults ?? []).map((result) => [result.writeId, result])
    );
    return proposal.docWrites.map((write) => {
      const result = resultsMap.get(write.id);
      if (!result) return write;
      return {
        ...write,
        applyStatus: result.applyStatus,
        docRevisionAfter: result.docRevisionAfter ?? write.docRevisionAfter,
        errorMessage:
          result.errorMessage !== undefined
            ? result.errorMessage
            : write.errorMessage,
      };
    });
  }, [proposal, docResults]);

  const effectiveProposal = useMemo(() => {
    if (!proposal) return null;
    return {
      ...proposal,
      status: statusOverride ?? proposal.status,
      docWrites: effectiveDocWrites,
    };
  }, [proposal, statusOverride, effectiveDocWrites]);

  const canonAlerts = useMemo(
    () => partitionCanonAlerts(proposal?.canonConflicts ?? []),
    [proposal]
  );

  const mutationSummary = useMemo(() => {
    if (!proposal) return null;
    return summarizeMutations(proposal.proposedMutations);
  }, [proposal]);

  const docEditorState = useMemo(
    () => buildDocWriteEditorState(effectiveDocWrites, docTitlesById),
    [effectiveDocWrites, docTitlesById]
  );

  const actionState = useMemo(() => {
    if (!effectiveProposal) return null;
    return getProposalActionState(effectiveProposal, docResults);
  }, [effectiveProposal, docResults]);

  if (!proposal || !effectiveProposal || !mutationSummary || !actionState) {
    return null;
  }

  const handleApplyOrRetry = async () => {
    setSubmitting('apply');
    setError(null);
    setAuthRequired(false);

    try {
      const editedDocWrites = docEditorState.items
        .filter((item) => item.isEditable)
        .map((item) => ({
          id: item.id,
          proposedDocAppendMd:
            editedBodies[item.id] ?? item.proposedDocAppendMd,
        }));

      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/proposals/${encodeURIComponent(
          proposal.id
        )}/apply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            editedDocWrites.length > 0 ? { editedDocWrites } : {}
          ),
        }
      );

      const data = (await res.json().catch(() => ({}))) as Partial<
        ApplyProposalResult & { error?: string }
      >;

      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        throw new Error(data.error || 'Autenticação Google necessária');
      }

      if (
        data.proposalStatus === 'PARTIAL_FAILED' &&
        Array.isArray(data.docResults)
      ) {
        setDocResults(data.docResults);
        setError(
          data.error ||
            'Uma ou mais escritas no Google Docs falharam. Corrija ou tente novamente apenas os Docs com falha.'
        );
        window.dispatchEvent(new CustomEvent('alberon:atlas-refresh'));
        router.refresh();
        onProposalResolved?.({
          proposalId: proposal.id,
          status: 'PARTIAL_FAILED',
          updatedAtlasNeeded: data.updatedAtlasNeeded,
        });
        return;
      }

      if (!res.ok) {
        throw new Error(
          data.error || `Erro ${res.status} ao aplicar proposta`
        );
      }

      if (Array.isArray(data.docResults)) {
        setDocResults(data.docResults);
      }
      setStatusOverride('APPROVED');
      window.dispatchEvent(new CustomEvent('alberon:atlas-refresh'));
      router.refresh();
      onProposalResolved?.({
        proposalId: proposal.id,
        status: 'APPROVED',
        updatedAtlasNeeded: data.updatedAtlasNeeded,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(null);
    }
  };

  const handleReject = async () => {
    setSubmitting('reject');
    setError(null);
    setAuthRequired(false);

    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/proposals/${encodeURIComponent(
          proposal.id
        )}/reject`,
        { method: 'POST' }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };

      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        throw new Error(data.error || 'Autenticação Google necessária');
      }
      if (!res.ok) {
        throw new Error(
          data.error || `Erro ${res.status} ao rejeitar proposta`
        );
      }

      setStatusOverride('REJECTED');
      router.refresh();
      onProposalResolved?.({
        proposalId: proposal.id,
        status: 'REJECTED',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(null);
    }
  };

  const showSection = (section: Exclude<MobileSectionTab, 'all'>) =>
    activeTab === 'all' || activeTab === section;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="proposal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-amber-900/50 bg-stone-950 shadow-2xl">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-800 bg-stone-900/90 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-amber-950/80 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
                Pré-visualização 1-Clique
              </span>
              <span className="rounded bg-stone-800 px-2 py-0.5 text-[11px] font-medium text-stone-300">
                {ORIGIN_LABELS[proposal.origin]}
              </span>
              {queueInfo && queueInfo.total > 1 && (
                <span className="rounded bg-indigo-950/70 px-2 py-0.5 text-[11px] font-semibold text-indigo-200">
                  Proposta {queueInfo.index + 1} de {queueInfo.total}
                </span>
              )}
              {actionState.phase === 'PARTIAL_FAILED' && (
                <span className="rounded bg-red-950/80 px-2 py-0.5 text-[11px] font-semibold text-red-200">
                  Falha parcial no Google Docs
                </span>
              )}
              {actionState.phase === 'APPROVED' && (
                <span className="rounded bg-emerald-950/80 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                  Aplicado com sucesso
                </span>
              )}
            </div>
            <h2
              id="proposal-modal-title"
              className="mt-1.5 text-lg font-bold text-stone-100"
            >
              {mutationSummary.summary}
            </h2>
            <p className="mt-0.5 text-xs text-stone-400">
              {actionState.statusMessage}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting !== null}
            className="rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-300 hover:bg-stone-800 disabled:opacity-50"
          >
            Fechar
          </button>
        </header>

        {/* Error / Auth banner */}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-red-900/60 bg-red-950/50 px-5 py-2.5 text-xs text-red-200"
          >
            <span>{error}</span>
            {authRequired && (
              <a
                href="/api/auth/google/login"
                className="rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-stone-950 hover:bg-amber-400"
              >
                Conectar Google
              </a>
            )}
          </div>
        )}

        {/* Section switcher (helpful on narrow screens or focused review) */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-stone-800 bg-stone-900/50 px-5 py-2 lg:hidden">
          {(
            [
              ['all', 'Tudo'],
              ['mutations', `Hub (${mutationSummary.counts.total})`],
              ['canon', `Cânone (${canonAlerts.totalCount})`],
              ['docs', `Docs (${docEditorState.totalWrites})`],
            ] as Array<[MobileSectionTab, string]>
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                activeTab === tabKey
                  ? 'bg-amber-600 text-stone-950'
                  : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 3-Column Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-3">
          {/* Column 1: Impacto no Hub & Mapa */}
          {showSection('mutations') && (
            <section
              aria-label="Impacto no Hub e Mapa"
              className="flex flex-col gap-3 rounded-xl border border-stone-800 bg-stone-900/60 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
                  1. Impacto no Hub &amp; Mapa
                </h3>
                <span className="rounded-full bg-stone-800 px-2 py-0.5 text-[11px] font-semibold text-stone-300">
                  {mutationSummary.counts.total} ações
                </span>
              </div>

              {mutationSummary.badges.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {mutationSummary.badges.map((badge) => (
                    <span
                      key={badge.key}
                      className="rounded-md border border-stone-700 bg-stone-950 px-2 py-0.5 text-[11px] font-medium text-stone-200"
                    >
                      {badge.label}
                    </span>
                  ))}
                </div>
              )}

              {mutationSummary.counts.settlementsNeedingPlacement > 0 && (
                <div className="rounded-lg border border-amber-700/50 bg-amber-950/35 px-3 py-2 text-xs text-amber-200">
                  {mutationSummary.counts.settlementsNeedingPlacement} novo(s)
                  assentamento(s) entrará(ão) na bandeja{' '}
                  <strong>Posicionar no Mapa</strong> após aplicar.
                </div>
              )}

              {mutationSummary.isEmpty ? (
                <p className="text-xs text-stone-400">
                  Nenhuma mutação estrutural proposta no banco do Hub.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  {proposal.proposedMutations.entitiesToUpsert.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 font-semibold text-stone-300">
                        Entidades ({mutationSummary.counts.entitiesToUpsert})
                      </h4>
                      <ul className="space-y-1.5">
                        {proposal.proposedMutations.entitiesToUpsert.map(
                          (ent, idx) => {
                            const canonMeta =
                              CANON_STATUS_META[ent.canonStatus];
                            return (
                              <li
                                key={`${ent.name}-${idx}`}
                                className="rounded-lg border border-stone-800 bg-stone-950/70 p-2.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="font-semibold text-stone-100">
                                    {ent.name}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-stone-300">
                                      {ent.existingEntityId
                                        ? 'Atualizar'
                                        : 'Criar'}{' '}
                                      · {ent.type}
                                    </span>
                                    <span
                                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-stone-950"
                                      style={{
                                        backgroundColor: canonMeta.badgeColor,
                                      }}
                                    >
                                      {canonMeta.label}
                                    </span>
                                    {ent.isSecret && (
                                      <span className="rounded bg-purple-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200">
                                        Segredo
                                      </span>
                                    )}
                                  </div>
                                </div>
                                {ent.summary && (
                                  <p className="mt-1 text-stone-400">
                                    {ent.summary}
                                  </p>
                                )}
                                {ent.archiveReason && (
                                  <p className="mt-1 rounded bg-red-950/50 px-2 py-1 text-[11px] text-red-200">
                                    Arquivamento proposto: {ent.archiveReason}
                                  </p>
                                )}
                              </li>
                            );
                          }
                        )}
                      </ul>
                    </div>
                  )}

                  {proposal.proposedMutations.eraStates.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 font-semibold text-stone-300">
                        Estados por Era ({mutationSummary.counts.eraStates})
                      </h4>
                      <ul className="space-y-1.5">
                        {proposal.proposedMutations.eraStates.map((st, idx) => {
                          const stCanon = CANON_STATUS_META[st.canonStatus];
                          return (
                            <li
                              key={`${st.entityName}-${st.eraCode}-${idx}`}
                              className="rounded-lg border border-stone-800 bg-stone-950/70 p-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-stone-100">
                                  {st.entityName}
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] text-amber-300">
                                    {st.eraCode}
                                    {st.yearFrom !== null &&
                                    st.yearFrom !== undefined
                                      ? ` · ${st.yearFrom}`
                                      : ''}
                                  </span>
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-stone-950"
                                    style={{
                                      backgroundColor: stCanon.badgeColor,
                                    }}
                                  >
                                    {stCanon.label}
                                  </span>
                                </div>
                              </div>
                              <p className="mt-0.5 text-stone-400">
                                {st.statusLabel} ({st.alignmentColorKey})
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {proposal.proposedMutations.relations.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 font-semibold text-stone-300">
                        Relações ({mutationSummary.counts.relations})
                      </h4>
                      <ul className="space-y-1">
                        {proposal.proposedMutations.relations.map(
                          (rel, idx) => {
                            const relCanon = CANON_STATUS_META[rel.canonStatus];
                            return (
                              <li
                                key={`${rel.fromName}-${rel.toName}-${idx}`}
                                className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-stone-800 bg-stone-950/70 px-2.5 py-1.5 text-stone-300"
                              >
                                <div>
                                  <strong>{rel.fromName}</strong>{' '}
                                  <span className="text-amber-400">
                                    [{rel.relationType}]
                                  </span>{' '}
                                  <strong>{rel.toName}</strong>
                                </div>
                                <div className="flex flex-wrap items-center gap-1">
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-stone-950"
                                    style={{
                                      backgroundColor: relCanon.badgeColor,
                                    }}
                                  >
                                    {relCanon.label}
                                  </span>
                                  {rel.isSecret && (
                                    <span className="rounded bg-purple-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200">
                                      Segredo
                                    </span>
                                  )}
                                </div>
                              </li>
                            );
                          }
                        )}
                      </ul>
                    </div>
                  )}

                  {proposal.proposedMutations.timelineEvents.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 font-semibold text-stone-300">
                        Linha do Tempo ({mutationSummary.counts.timelineEvents})
                      </h4>
                      <ul className="space-y-1.5">
                        {proposal.proposedMutations.timelineEvents.map(
                          (ev, idx) => {
                            const evCanon = CANON_STATUS_META[ev.canonStatus];
                            return (
                              <li
                                key={`${ev.title}-${idx}`}
                                className="rounded-lg border border-stone-800 bg-stone-950/70 p-2"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-medium text-stone-100">
                                    {ev.title}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[11px] text-stone-400">
                                      {ev.eraCode}
                                      {ev.year !== null && ev.year !== undefined
                                        ? ` ${ev.year}`
                                        : ''}{' '}
                                      · {ev.datePrecision}
                                    </span>
                                    <span
                                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-stone-950"
                                      style={{
                                        backgroundColor: evCanon.badgeColor,
                                      }}
                                    >
                                      {evCanon.label}
                                    </span>
                                    {ev.isSecret && (
                                      <span className="rounded bg-purple-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200">
                                        Segredo
                                      </span>
                                    )}
                                  </div>
                                </div>
                                {ev.description && (
                                  <p className="mt-0.5 text-stone-400">
                                    {ev.description}
                                  </p>
                                )}
                              </li>
                            );
                          }
                        )}
                      </ul>
                    </div>
                  )}

                  {proposal.proposedMutations.questionUpdates.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 font-semibold text-stone-300">
                        Pendências ({mutationSummary.counts.questionUpdates})
                      </h4>
                      <ul className="space-y-1.5">
                        {proposal.proposedMutations.questionUpdates.map(
                          (q, idx) => (
                            <li
                              key={`${q.codeOrHint}-${idx}`}
                              className="rounded-lg border border-stone-800 bg-stone-950/70 p-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-stone-100">
                                  {q.codeOrHint}
                                </span>
                                <span className="rounded bg-emerald-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                                  {q.newStatus}
                                </span>
                              </div>
                              {q.answerSummary && (
                                <p className="mt-0.5 text-stone-400">
                                  {q.answerSummary}
                                </p>
                              )}
                            </li>
                          )
                        )}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Column 2: Alertas de Cânone */}
          {showSection('canon') && (
            <section
              aria-label="Alertas de Cânone"
              className="flex flex-col gap-3 rounded-xl border border-stone-800 bg-stone-900/60 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
                  2. Alertas de Cânone
                </h3>
                <span className="rounded-full bg-stone-800 px-2 py-0.5 text-[11px] font-semibold text-stone-300">
                  {canonAlerts.totalCount}
                </span>
              </div>

              <div
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  canonAlerts.bannerSeverity === 'CONFLICT'
                    ? 'border-red-700/70 bg-red-950/50 text-red-200'
                    : canonAlerts.bannerSeverity === 'WARNING'
                      ? 'border-amber-700/70 bg-amber-950/40 text-amber-200'
                      : 'border-emerald-800/60 bg-emerald-950/30 text-emerald-200'
                }`}
              >
                {canonAlerts.bannerTitle}
              </div>

              {canonAlerts.totalCount === 0 ? (
                <p className="text-xs text-stone-400">
                  Nenhum conflito ou divergência detectada frente aos registros
                  canônicos existentes.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {canonAlerts.conflicts.map((alert, idx) => (
                    <div
                      key={`conflict-${alert.entityName}-${idx}`}
                      className="rounded-lg border border-red-800/70 bg-red-950/35 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-bold text-red-200">
                          CONFLICT · {alert.entityName}
                        </span>
                        <span className="rounded bg-red-900/70 px-1.5 py-0.5 text-[10px] font-semibold text-red-100">
                          Atual: {alert.existingCanonStatus}
                        </span>
                      </div>
                      <p className="mt-1 text-red-100/90">{alert.message}</p>
                    </div>
                  ))}

                  {canonAlerts.warnings.map((alert, idx) => (
                    <div
                      key={`warning-${alert.entityName}-${idx}`}
                      className="rounded-lg border border-amber-800/70 bg-amber-950/30 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-bold text-amber-200">
                          WARNING · {alert.entityName}
                        </span>
                        <span className="rounded bg-amber-900/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-100">
                          Atual: {alert.existingCanonStatus}
                        </span>
                      </div>
                      <p className="mt-1 text-amber-100/90">{alert.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Column 3: Escritas nos Google Docs (1:N) */}
          {showSection('docs') && (
            <section
              aria-label="Escritas nos Google Docs"
              className="flex flex-col gap-3 rounded-xl border border-stone-800 bg-stone-900/60 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
                  3. Escritas nos Google Docs (1:N)
                </h3>
                <span className="rounded-full bg-stone-800 px-2 py-0.5 text-[11px] font-semibold text-stone-300">
                  {docEditorState.docCount} Docs · {docEditorState.totalWrites}{' '}
                  blocos
                </span>
              </div>

              <p className="text-[11px] text-stone-400">
                A Aba 1 (Tab 1) nunca é alterada automaticamente. Cada bloco é
                anexado somente na aba <strong>Registros do Hub</strong> após
                confirmação.
              </p>

              {docEditorState.groups.length === 0 ? (
                <div className="rounded-lg border border-stone-800 bg-stone-950/60 p-3 text-xs text-stone-400">
                  Nenhuma escrita pendente em Google Docs para esta proposta.
                </div>
              ) : (
                <div className="space-y-3">
                  {docEditorState.groups.map((group) => (
                    <div
                      key={group.targetDocId}
                      className="rounded-xl border border-stone-800 bg-stone-950/70 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800/80 pb-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-stone-100">
                            {group.docTitle}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            Aba: {group.targetTabTitle}
                          </div>
                        </div>
                        {group.allApplied ? (
                          <span className="rounded border border-emerald-700/60 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                            Doc sincronizado
                          </span>
                        ) : group.hasFailed ? (
                          <span className="rounded border border-red-700/60 bg-red-950/60 px-2 py-0.5 text-[10px] font-semibold text-red-200">
                            Falha ao anexar
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-2.5 space-y-2.5">
                        {group.items.map((item) => {
                          const statusBadge =
                            WRITE_STATUS_STYLE[item.applyStatus];
                          const editable =
                            item.isEditable &&
                            actionState.canEditFailedDocWrites &&
                            submitting === null;

                          return (
                            <div key={item.id} className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono text-[10px] text-stone-400">
                                  HUB-ENTRY:{item.hubEntryUuid.slice(0, 8)}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {item.docRevisionAfter && (
                                    <span className="text-[10px] text-emerald-300/80">
                                      rev {item.docRevisionAfter}
                                    </span>
                                  )}
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusBadge.classes}`}
                                  >
                                    {statusBadge.label}
                                  </span>
                                </div>
                              </div>

                              {item.errorMessage && (
                                <p className="rounded border border-red-900/60 bg-red-950/50 px-2 py-1 text-[11px] text-red-200">
                                  {item.errorMessage}
                                </p>
                              )}

                              <textarea
                                aria-label={`Bloco para ${group.docTitle}`}
                                rows={5}
                                readOnly={!editable}
                                value={
                                  editedBodies[item.id] ??
                                  item.proposedDocAppendMd
                                }
                                onChange={(e) =>
                                  setEditedBodies((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                                className={`w-full rounded-lg border px-2.5 py-2 font-mono text-[11px] leading-relaxed focus:outline-none ${
                                  editable
                                    ? 'border-stone-700 bg-stone-900 text-stone-100 focus:border-amber-500'
                                    : 'cursor-not-allowed border-stone-800 bg-stone-950 text-stone-400'
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 bg-stone-900/90 px-5 py-3.5">
          <div className="text-xs text-stone-400">
            {actionState.phase === 'PARTIAL_FAILED' ? (
              <span>
                {actionState.appliedDocWriteIds.length} aplicado(s),{' '}
                {actionState.failedDocWriteIds.length} com falha.
              </span>
            ) : (
              <span>
                ID: <code className="text-stone-300">{proposal.id}</code>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {actionState.canReject && (
              <button
                type="button"
                onClick={() => void handleReject()}
                disabled={submitting !== null}
                className="rounded-lg border border-stone-700 bg-stone-900 px-3.5 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-800 disabled:opacity-50"
              >
                {submitting === 'reject' ? 'Rejeitando...' : 'Rejeitar'}
              </button>
            )}

            {actionState.canApply && (
              <button
                type="button"
                onClick={() => void handleApplyOrRetry()}
                disabled={submitting !== null}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {submitting === 'apply'
                  ? 'Aplicando...'
                  : actionState.primaryActionLabel}
              </button>
            )}

            {actionState.canRetryFailedDocs && (
              <button
                type="button"
                onClick={() => void handleApplyOrRetry()}
                disabled={submitting !== null}
                className="rounded-lg bg-red-500 px-4 py-2 text-xs font-bold text-white hover:bg-red-400 disabled:opacity-50"
              >
                {submitting === 'apply'
                  ? 'Reenviando Docs...'
                  : actionState.primaryActionLabel}
              </button>
            )}

            {(actionState.phase === 'APPROVED' ||
              actionState.phase === 'REJECTED' ||
              actionState.phase === 'PARTIAL_FAILED') && (
              <button
                type="button"
                onClick={onClose}
                disabled={submitting !== null}
                className="rounded-lg border border-stone-700 bg-stone-800 px-3.5 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-700 disabled:opacity-50"
              >
                Fechar
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
