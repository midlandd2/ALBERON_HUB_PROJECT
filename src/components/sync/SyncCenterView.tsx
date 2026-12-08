'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SyncProposalWithWrites } from '@/lib/ai/schemas';
import type { PullDocsResult } from '@/lib/domain/sync-puller';
import {
  DOC_ROLE_LABELS,
  formatIsoDateTimePt,
} from '@/lib/views/helpers';

interface GoogleAuthStatusPayload {
  authenticated: boolean;
  email: string | null;
  docsConnected: boolean;
  mode: string;
}

interface DocBindingRecord {
  id: string;
  worldId: string;
  googleDocId: string;
  title: string;
  role: 'active_canon' | 'promoted_pdf' | 'hub_atlas';
  hubTabId: string | null;
  hubTabTitle: string;
  lastRevisionId: string | null;
  lastModifiedTime: string | null;
  lastSyncedHash: string | null;
}

interface SyncAuditRecord {
  id: string;
  worldId: string;
  proposalId: string;
  appliedSummary: string;
  results: Record<string, unknown>;
  createdAt: string;
}

interface ProposalsApiPayload {
  proposals: SyncProposalWithWrites[];
  auditLog: SyncAuditRecord[];
  docBindings: DocBindingRecord[];
}

interface SyncCenterViewProps {
  worldSlug: string;
}

const PROPOSAL_STATUS_STYLE: Record<
  SyncProposalWithWrites['status'],
  { label: string; classes: string }
> = {
  PENDING: {
    label: 'Pendente',
    classes: 'border-amber-700/60 bg-amber-950/60 text-amber-200',
  },
  APPROVED: {
    label: 'Aprovada',
    classes: 'border-emerald-700/60 bg-emerald-950/60 text-emerald-200',
  },
  REJECTED: {
    label: 'Rejeitada',
    classes: 'border-stone-700 bg-stone-800 text-stone-300',
  },
};

export function SyncCenterView({ worldSlug }: SyncCenterViewProps) {
  const [authStatus, setAuthStatus] = useState<GoogleAuthStatusPayload | null>(
    null
  );
  const [proposals, setProposals] = useState<SyncProposalWithWrites[]>([]);
  const [docBindings, setDocBindings] = useState<DocBindingRecord[]>([]);
  const [auditLog, setAuditLog] = useState<SyncAuditRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{
    kind: 'ok' | 'error';
    message: string;
  } | null>(null);

  const [proposalFilter, setProposalFilter] = useState<
    'PENDING' | 'ALL' | 'RESOLVED'
  >('PENDING');

  const loadSyncData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuthRequired(false);

    try {
      const [authRes, propRes] = await Promise.all([
        fetch('/api/auth/google/status'),
        fetch(`/api/worlds/${encodeURIComponent(worldSlug)}/proposals`),
      ]);

      if (authRes.ok) {
        const authData = (await authRes.json()) as GoogleAuthStatusPayload;
        setAuthStatus(authData);
      }

      const propData = (await propRes.json().catch(() => ({}))) as Partial<
        ProposalsApiPayload & { error?: string }
      >;

      if (propRes.status === 401 || propRes.status === 403) {
        setAuthRequired(true);
        throw new Error(propData.error || 'Autenticação Google necessária');
      }
      if (!propRes.ok) {
        throw new Error(
          propData.error || `Erro ${propRes.status} ao carregar Central de Sync`
        );
      }

      setProposals(Array.isArray(propData.proposals) ? propData.proposals : []);
      setDocBindings(
        Array.isArray(propData.docBindings) ? propData.docBindings : []
      );
      setAuditLog(Array.isArray(propData.auditLog) ? propData.auditLog : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [worldSlug]);

  useEffect(() => {
    void loadSyncData();
  }, [loadSyncData]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadSyncData();
    };
    window.addEventListener('alberon:atlas-refresh', handleRefresh);
    return () => {
      window.removeEventListener('alberon:atlas-refresh', handleRefresh);
    };
  }, [loadSyncData]);

  const handleOpenProposal = (proposal: SyncProposalWithWrites) => {
    window.dispatchEvent(
      new CustomEvent<SyncProposalWithWrites>('alberon:open-proposal', {
        detail: proposal,
      })
    );
  };

  const handleSyncPull = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncFeedback(null);

    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/sync/pull`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }
      );

      const data = (await res.json().catch(() => ({}))) as Partial<
        PullDocsResult & { error?: string }
      >;

      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        throw new Error(
          data.error || 'Autenticação Google necessária para sincronizar Docs'
        );
      }
      if (!res.ok) {
        throw new Error(
          data.error || `Erro ${res.status} ao sincronizar Google Docs`
        );
      }

      await loadSyncData();
      window.dispatchEvent(new CustomEvent('alberon:atlas-refresh'));

      const created = data.createdProposals ?? [];
      if (created.length > 0) {
        setSyncFeedback({
          kind: 'ok',
          message: `${created.length} nova(s) proposta(s) gerada(s) a partir de alterações no Google Docs (${data.changedDocs ?? 0}/${data.checkedDocs ?? 0} Docs modificados).`,
        });
        handleOpenProposal(created[0]!);
      } else {
        setSyncFeedback({
          kind: 'ok',
          message: `Verificação concluída: ${data.checkedDocs ?? 0} Docs verificados, nenhuma alteração nova na Aba 1.`,
        });
      }
    } catch (err) {
      setSyncFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSyncing(false);
    }
  };

  const pendingProposals = useMemo(
    () => proposals.filter((p) => p.status === 'PENDING'),
    [proposals]
  );

  const displayedProposals = useMemo(() => {
    if (proposalFilter === 'PENDING') return pendingProposals;
    if (proposalFilter === 'RESOLVED') {
      return proposals.filter((p) => p.status !== 'PENDING');
    }
    return proposals;
  }, [proposals, pendingProposals, proposalFilter]);

  return (
    <div className="mx-auto max-w-[1640px] space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-800 pb-4">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-amber-400 uppercase">
            Integração Google Docs &amp; Confirmação 1-Clique
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-stone-100">
            Central de Sincronização
          </h1>
          <p className="mt-1 text-xs text-stone-400">
            Aba 1 permanece intacta como fonte canônica; escritas do Hub vão
            exclusivamente para <em>Registros do Hub</em> após sua aprovação.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSyncPull()}
          disabled={syncing}
          className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 shadow-sm transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {syncing ? 'Sincronizando Docs...' : 'Sincronizar Docs'}
        </button>
      </header>

      {/* Google OAuth / Mode Status Card */}
      <section
        aria-label="Status de Conexão Google"
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-800 bg-stone-900/70 p-4 sm:p-5"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold tracking-wider text-stone-300 uppercase">
              Modo de Autenticação:
            </span>
            <span className="rounded-md border border-stone-700 bg-stone-950 px-2 py-0.5 font-mono text-[11px] text-amber-300">
              {authStatus?.mode ?? 'carregando...'}
            </span>
            {authStatus && (
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                  authStatus.docsConnected
                    ? 'border-emerald-700/60 bg-emerald-950/60 text-emerald-200'
                    : 'border-amber-700/60 bg-amber-950/60 text-amber-200'
                }`}
              >
                {authStatus.docsConnected
                  ? 'Google Docs conectado'
                  : 'Docs aguardando OAuth'}
              </span>
            )}
          </div>
          <p className="text-xs text-stone-400">
            Conta ativa:{' '}
            <strong className="text-stone-200">
              {authStatus?.email ?? 'Não autenticada'}
            </strong>{' '}
            · Sessão:{' '}
            <strong className="text-stone-200">
              {authStatus?.authenticated ? 'Ativa' : 'Inativa'}
            </strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(!authStatus?.authenticated || !authStatus?.docsConnected) && (
            <a
              href="/api/auth/google/login"
              className="rounded-xl border border-amber-600/70 bg-amber-950/50 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/60"
            >
              Conectar Conta Google
            </a>
          )}
        </div>
      </section>

      {/* Sync / Error feedback */}
      {syncFeedback && (
        <div
          role={syncFeedback.kind === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${
            syncFeedback.kind === 'error'
              ? 'border-red-900/60 bg-red-950/50 text-red-200'
              : 'border-emerald-900/60 bg-emerald-950/40 text-emerald-200'
          }`}
        >
          <span>{syncFeedback.message}</span>
          <button
            type="button"
            onClick={() => setSyncFeedback(null)}
            className="text-current/80 hover:text-white"
          >
            Fechar
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-900/60 bg-red-950/50 px-4 py-3 text-xs text-red-200"
        >
          <span>{error}</span>
          {authRequired && (
            <a
              href="/api/auth/google/login"
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
            >
              Entrar com Google
            </a>
          )}
        </div>
      )}

      {/* Proposals Queue */}
      <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold tracking-wider text-amber-300 uppercase">
              Propostas de Sincronização ({pendingProposals.length} pendente(s))
            </h2>
            <p className="mt-0.5 text-xs text-stone-400">
              Clique em uma proposta para pré-visualizar mutações no Hub,
              alertas de cânone e blocos de escrita nos Docs.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['PENDING', `Pendentes (${pendingProposals.length})`],
                ['RESOLVED', 'Histórico'],
                ['ALL', `Todas (${proposals.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setProposalFilter(key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  proposalFilter === key
                    ? 'border-amber-500 bg-amber-500 text-stone-950'
                    : 'border-stone-700 bg-stone-950 text-stone-300 hover:border-stone-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading && proposals.length === 0 ? (
          <div className="h-28 animate-pulse rounded-xl border border-stone-800 bg-stone-950/60" />
        ) : displayedProposals.length === 0 ? (
          <p className="rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
            Nenhuma proposta nesta visualização.
          </p>
        ) : (
          <div className="space-y-2.5">
            {displayedProposals.map((proposal) => {
              const stMeta = PROPOSAL_STATUS_STYLE[proposal.status];
              return (
                <div
                  key={proposal.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-950/75 p-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${stMeta.classes}`}
                      >
                        {stMeta.label}
                      </span>
                      <span className="rounded bg-stone-800 px-2 py-0.5 text-[10px] font-medium text-stone-300">
                        {proposal.origin}
                      </span>
                      <span className="text-[11px] text-stone-400">
                        {formatIsoDateTimePt(proposal.createdAt)}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-stone-100">
                      {proposal.proposedMutations.summary ||
                        proposal.rawInput.slice(0, 140)}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-400">
                      <span>
                        {proposal.docWrites.length} escrita(s) em Docs
                      </span>
                      <span>
                        {proposal.canonConflicts.length} alerta(s) de cânone
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenProposal(proposal)}
                    className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      proposal.status === 'PENDING'
                        ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                        : 'border border-stone-700 bg-stone-900 text-stone-200 hover:bg-stone-800'
                    }`}
                  >
                    {proposal.status === 'PENDING'
                      ? 'Revisar e Confirmar'
                      : 'Inspecionar'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bound Google Docs */}
      <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold tracking-wider text-amber-300 uppercase">
            Documentos Google Vinculados ({docBindings.length})
          </h2>
          <span className="text-[11px] text-stone-400">
            Aba 1 somente leitura · Aba destino: Registros do Hub
          </span>
        </div>

        {docBindings.length === 0 ? (
          <p className="rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
            Nenhum Google Doc vinculado a este mundo ainda.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-800 bg-stone-950/75">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-800 bg-stone-900/80 text-[11px] font-bold tracking-wider text-stone-400 uppercase">
                  <th className="px-3 py-2.5">Título</th>
                  <th className="px-3 py-2.5">Papel</th>
                  <th className="px-3 py-2.5">Aba do Hub</th>
                  <th className="px-3 py-2.5">Última Modificação</th>
                  <th className="px-3 py-2.5">Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/70">
                {docBindings.map((doc) => {
                  const roleMeta = DOC_ROLE_LABELS[doc.role] ?? {
                    label: doc.role,
                    classes: 'border-stone-700 bg-stone-800 text-stone-300',
                  };
                  return (
                    <tr key={doc.id} className="hover:bg-stone-900/40">
                      <td className="px-3 py-2.5 font-semibold text-stone-100">
                        <div>{doc.title}</div>
                        <div className="font-mono text-[10px] font-normal text-stone-500">
                          {doc.googleDocId}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.classes}`}
                        >
                          {roleMeta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-stone-300">
                        <div>{doc.hubTabTitle}</div>
                        <div className="font-mono text-[10px] text-stone-500">
                          {doc.hubTabId ?? 'será criada no 1º anexo'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-stone-300">
                        <div>{formatIsoDateTimePt(doc.lastModifiedTime)}</div>
                        {doc.lastRevisionId && (
                          <div className="font-mono text-[10px] text-stone-500">
                            rev {doc.lastRevisionId}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <a
                          href={`https://docs.google.com/document/d/${encodeURIComponent(doc.googleDocId)}/edit`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border border-stone-700 bg-stone-900 px-2 py-1 text-[11px] font-medium text-amber-300 hover:border-amber-500"
                        >
                          Abrir ↗
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Sync Audit Log */}
      <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900/60 p-5">
        <h2 className="text-sm font-bold tracking-wider text-amber-300 uppercase">
          Log de Auditoria ({auditLog.length})
        </h2>

        {auditLog.length === 0 ? (
          <p className="rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
            Nenhuma sincronização aplicada registrada até o momento.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-800 bg-stone-950/75">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-800 bg-stone-900/80 text-[11px] font-bold tracking-wider text-stone-400 uppercase">
                  <th className="px-3 py-2.5">Data</th>
                  <th className="px-3 py-2.5">Proposta</th>
                  <th className="px-3 py-2.5">Resumo Aplicado</th>
                  <th className="px-3 py-2.5">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/70">
                {auditLog.map((entry) => (
                  <tr key={entry.id} className="hover:bg-stone-900/40">
                    <td className="whitespace-nowrap px-3 py-2.5 text-stone-300">
                      {formatIsoDateTimePt(entry.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-stone-400">
                      {entry.proposalId.slice(0, 8)}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-stone-100">
                      {entry.appliedSummary}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10px] text-stone-400">
                      {JSON.stringify(entry.results)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
