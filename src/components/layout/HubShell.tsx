'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SyncProposalWithWrites } from '@/lib/ai/schemas';
import type { PullDocsResult } from '@/lib/domain/sync-puller';
import { LivingUpdateBar } from '@/components/updates/LivingUpdateBar';
import {
  ProposalPreviewModal,
  type ProposalResolvedOutcome,
} from '@/components/updates/ProposalPreviewModal';

interface WorldSummary {
  id: string;
  slug: string;
  name: string;
}

interface QuestionSummary {
  id: string;
  status: string;
}

interface DocBindingSummary {
  id: string;
  googleDocId: string;
  title: string;
}

interface HubShellProps {
  worldSlug: string;
  children: React.ReactNode;
}

function slugifyWorldName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function HubShell({ worldSlug, children }: HubShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [worlds, setWorlds] = useState<WorldSummary[]>([]);
  const [openQuestionsCount, setOpenQuestionsCount] = useState<number>(0);
  const [pendingProposals, setPendingProposals] = useState<
    SyncProposalWithWrites[]
  >([]);
  const [docTitlesById, setDocTitlesById] = useState<Record<string, string>>(
    {}
  );

  const [proposalQueue, setProposalQueue] = useState<SyncProposalWithWrites[]>(
    []
  );
  const [queueIndex, setQueueIndex] = useState(0);

  const [syncingDocs, setSyncingDocs] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{
    kind: 'ok' | 'error';
    message: string;
    authRequired?: boolean;
  } | null>(null);

  const [showNewWorldModal, setShowNewWorldModal] = useState(false);
  const [newWorldName, setNewWorldName] = useState('');
  const [newWorldSlug, setNewWorldSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [creatingWorld, setCreatingWorld] = useState(false);
  const [newWorldError, setNewWorldError] = useState<string | null>(null);

  const loadWorlds = useCallback(async () => {
    try {
      const res = await fetch('/api/worlds');
      if (!res.ok) return;
      const data = (await res.json()) as { worlds?: WorldSummary[] };
      if (Array.isArray(data.worlds)) {
        setWorlds(data.worlds);
      }
    } catch {
      // Non-fatal in shell header
    }
  }, []);

  const loadShellCounts = useCallback(async () => {
    try {
      const [qRes, pRes] = await Promise.all([
        fetch(`/api/worlds/${encodeURIComponent(worldSlug)}/questions`),
        fetch(
          `/api/worlds/${encodeURIComponent(worldSlug)}/proposals?status=PENDING`
        ),
      ]);

      if (qRes.ok) {
        const qData = (await qRes.json()) as { questions?: QuestionSummary[] };
        if (Array.isArray(qData.questions)) {
          setOpenQuestionsCount(
            qData.questions.filter((q) => q.status !== 'RESPONDIDA').length
          );
        }
      }

      if (pRes.ok) {
        const pData = (await pRes.json()) as {
          proposals?: SyncProposalWithWrites[];
          docBindings?: DocBindingSummary[];
        };
        if (Array.isArray(pData.proposals)) {
          setPendingProposals(pData.proposals);
        }
        if (Array.isArray(pData.docBindings)) {
          const map: Record<string, string> = {};
          for (const binding of pData.docBindings) {
            map[binding.googleDocId] = binding.title;
            map[binding.id] = binding.title;
          }
          setDocTitlesById(map);
        }
      }
    } catch {
      // Non-fatal: individual pages display their own auth/error states
    }
  }, [worldSlug]);

  useEffect(() => {
    setSyncFeedback(null);
    setProposalQueue([]);
    setQueueIndex(0);
    setPendingProposals([]);
    setDocTitlesById({});
    setOpenQuestionsCount(0);
    setNewWorldError(null);
  }, [worldSlug]);

  useEffect(() => {
    void loadWorlds();
    void loadShellCounts();
  }, [loadWorlds, loadShellCounts]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadShellCounts();
    };
    const handleOpenProposal = (event: Event) => {
      const custom = event as CustomEvent<SyncProposalWithWrites>;
      if (custom.detail && custom.detail.id) {
        setProposalQueue([custom.detail]);
        setQueueIndex(0);
      }
    };
    window.addEventListener('alberon:atlas-refresh', handleRefresh);
    window.addEventListener('alberon:open-proposal', handleOpenProposal);
    return () => {
      window.removeEventListener('alberon:atlas-refresh', handleRefresh);
      window.removeEventListener('alberon:open-proposal', handleOpenProposal);
    };
  }, [loadShellCounts]);

  const activeProposal = proposalQueue[queueIndex] ?? null;

  const handleProposalCreated = (proposal: SyncProposalWithWrites) => {
    setSyncFeedback(null);
    setPendingProposals((prev) => [
      proposal,
      ...prev.filter((p) => p.id !== proposal.id),
    ]);
    setProposalQueue([proposal]);
    setQueueIndex(0);
  };

  const handleProposalResolved = (outcome: ProposalResolvedOutcome) => {
    void loadShellCounts();
    if (outcome.status === 'APPROVED' || outcome.status === 'REJECTED') {
      if (queueIndex + 1 < proposalQueue.length) {
        setQueueIndex((prev) => prev + 1);
      } else {
        setProposalQueue([]);
        setQueueIndex(0);
      }
    }
  };

  const handleCloseModal = () => {
    setProposalQueue([]);
    setQueueIndex(0);
  };

  const handleSyncPull = async () => {
    if (syncingDocs) return;
    setSyncingDocs(true);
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
        setSyncFeedback({
          kind: 'error',
          message: data.error || 'Autenticação Google necessária para sincronizar',
          authRequired: true,
        });
        return;
      }

      if (!res.ok) {
        throw new Error(
          data.error || `Erro ${res.status} ao sincronizar Google Docs`
        );
      }

      const created = data.createdProposals ?? [];
      await loadShellCounts();

      if (created.length > 0) {
        setProposalQueue(created);
        setQueueIndex(0);
        setSyncFeedback({
          kind: 'ok',
          message: `${created.length} nova(s) proposta(s) detectada(s) nos Docs.`,
        });
      } else {
        setSyncFeedback({
          kind: 'ok',
          message: `Tudo sincronizado (${data.checkedDocs ?? 0} Docs verificados)`,
        });
      }
    } catch (err) {
      setSyncFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSyncingDocs(false);
    }
  };

  const handleSwitchWorld = (nextSlug: string) => {
    if (!nextSlug || nextSlug === worldSlug) return;
    const basePrefix = `/worlds/${worldSlug}`;
    const rest = pathname?.startsWith(basePrefix)
      ? pathname.slice(basePrefix.length)
      : '/atlas';
    const targetSuffix = rest && rest !== '/' ? rest : '/atlas';
    router.push(`/worlds/${encodeURIComponent(nextSlug)}${targetSuffix}`);
  };

  const handleCreateWorld = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = newWorldName.trim();
    const slug = (newWorldSlug.trim() || slugifyWorldName(name)).toLowerCase();
    if (!name || !slug) {
      setNewWorldError('Informe o nome e o slug do mundo.');
      return;
    }

    setCreatingWorld(true);
    setNewWorldError(null);
    try {
      const res = await fetch('/api/worlds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, slug }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        world?: WorldSummary;
        error?: string;
      };
      if (!res.ok || !data.world) {
        throw new Error(data.error || `Erro ${res.status} ao criar mundo`);
      }

      setWorlds((prev) => [...prev, data.world!]);
      setShowNewWorldModal(false);
      setNewWorldName('');
      setNewWorldSlug('');
      setSlugTouched(false);
      router.push(`/worlds/${encodeURIComponent(data.world.slug)}/atlas`);
    } catch (err) {
      setNewWorldError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreatingWorld(false);
    }
  };

  const navItems = useMemo(
    () => [
      {
        label: 'Atlas',
        href: `/worlds/${encodeURIComponent(worldSlug)}/atlas`,
        match: (path: string) => path.includes('/atlas'),
        badge: null as number | null,
      },
      {
        label: 'Enciclopédia',
        href: `/worlds/${encodeURIComponent(worldSlug)}/encyclopedia`,
        match: (path: string) =>
          path.includes('/encyclopedia') || path.includes('/entities/'),
        badge: null as number | null,
      },
      {
        label: 'Linha do Tempo',
        href: `/worlds/${encodeURIComponent(worldSlug)}/timeline`,
        match: (path: string) => path.includes('/timeline'),
        badge: null as number | null,
      },
      {
        label: `Pendências (${openQuestionsCount})`,
        href: `/worlds/${encodeURIComponent(worldSlug)}/questions`,
        match: (path: string) => path.includes('/questions'),
        badge: null as number | null,
      },
      {
        label: 'Sync',
        href: `/worlds/${encodeURIComponent(worldSlug)}/sync`,
        match: (path: string) => path.includes('/sync'),
        badge: pendingProposals.length > 0 ? pendingProposals.length : null,
      },
    ],
    [worldSlug, openQuestionsCount, pendingProposals.length]
  );

  const worldOptions = useMemo(() => {
    if (worlds.some((w) => w.slug === worldSlug)) return worlds;
    return [{ id: worldSlug, slug: worldSlug, name: worldSlug }, ...worlds];
  }, [worlds, worldSlug]);

  return (
    <div className="flex min-h-screen flex-col bg-stone-950 text-stone-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-stone-800 bg-stone-950/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          {/* Brand + World Selector */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/worlds/${encodeURIComponent(worldSlug)}/atlas`}
              className="flex items-center gap-2 text-sm font-bold tracking-tight text-amber-300 hover:text-amber-200"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-600/50 bg-amber-950/70 text-xs font-black text-amber-300">
                A
              </span>
              <span>Alberon Hub</span>
            </Link>

            <span className="text-stone-700">/</span>

            <div className="flex items-center gap-1.5">
              <label htmlFor="hub-world-selector" className="sr-only">
                Selecionar mundo
              </label>
              <select
                id="hub-world-selector"
                value={worldSlug}
                onChange={(e) => handleSwitchWorld(e.target.value)}
                className="rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1 text-xs font-medium text-stone-100 focus:border-amber-500 focus:outline-none"
              >
                {worldOptions.map((world) => (
                  <option key={world.slug} value={world.slug}>
                    {world.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setNewWorldError(null);
                  setShowNewWorldModal(true);
                }}
                title="Criar novo mundo"
                className="rounded-lg border border-stone-700 bg-stone-900 px-2 py-1 text-xs font-medium text-stone-300 hover:border-amber-600/60 hover:text-amber-200"
              >
                + Mundo
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav
            aria-label="Navegação do mundo"
            className="flex flex-wrap items-center gap-1"
          >
            {navItems.map((item) => {
              const active = pathname ? item.match(pathname) : false;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40'
                      : 'text-stone-300 hover:bg-stone-800/80 hover:text-stone-100'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== null && (
                    <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-stone-950">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Sync Docs Pull Button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSyncPull()}
              disabled={syncingDocs}
              className="rounded-lg border border-amber-700/60 bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-900/50 disabled:opacity-50"
            >
              {syncingDocs ? 'Sincronizando...' : 'Sincronizar Docs ↻'}
            </button>
          </div>
        </div>

        {/* Sync Feedback Strip */}
        {syncFeedback && (
          <div
            className={`border-t px-4 py-1.5 text-xs sm:px-6 ${
              syncFeedback.kind === 'error'
                ? 'border-red-900/50 bg-red-950/50 text-red-200'
                : 'border-emerald-900/50 bg-emerald-950/40 text-emerald-200'
            }`}
          >
            <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
              <span>{syncFeedback.message}</span>
              <div className="flex items-center gap-2">
                {syncFeedback.authRequired && (
                  <a
                    href="/api/auth/google/login"
                    className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-stone-950 hover:bg-amber-400"
                  >
                    Entrar com Google
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSyncFeedback(null)}
                  className="text-current/80 hover:text-white"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Docked Living Update Bar */}
      <LivingUpdateBar
        worldSlug={worldSlug}
        onProposalCreated={handleProposalCreated}
      />

      {/* Pending Proposals Banner */}
      {pendingProposals.length > 0 && !activeProposal && (
        <div className="border-b border-amber-800/40 bg-amber-950/25 px-4 py-2 text-xs text-amber-200 sm:px-6">
          <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
            <span>
              Há <strong>{pendingProposals.length}</strong> proposta(s)
              aguardando confirmação 1-clique antes de gravar no Hub/Docs.
            </span>
            <button
              type="button"
              onClick={() => {
                setProposalQueue(pendingProposals);
                setQueueIndex(0);
              }}
              className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-stone-950 hover:bg-amber-400"
            >
              Revisar agora
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Create New World Modal */}
      {showNewWorldModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-world-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-800 bg-stone-950 p-5 shadow-2xl">
            <h2
              id="new-world-modal-title"
              className="text-base font-bold text-stone-100"
            >
              Criar Novo Mundo
            </h2>
            <p className="mt-1 text-xs text-stone-400">
              Inicia um novo mundo isolado com o calendário base e protocolo de
              cânone prontos.
            </p>

            <form
              onSubmit={(e) => void handleCreateWorld(e)}
              className="mt-4 space-y-3"
            >
              <div>
                <label
                  htmlFor="new-world-name"
                  className="block text-xs font-medium text-stone-300"
                >
                  Nome do Mundo
                </label>
                <input
                  id="new-world-name"
                  type="text"
                  required
                  value={newWorldName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewWorldName(val);
                    if (!slugTouched) {
                      setNewWorldSlug(slugifyWorldName(val));
                    }
                  }}
                  placeholder="Ex.: Terras Partidas"
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-xs text-stone-100 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-world-slug"
                  className="block text-xs font-medium text-stone-300"
                >
                  Slug (URL)
                </label>
                <input
                  id="new-world-slug"
                  type="text"
                  required
                  pattern="[a-z0-9-]+"
                  value={newWorldSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setNewWorldSlug(e.target.value.toLowerCase());
                  }}
                  placeholder="terras-partidas"
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 font-mono text-xs text-stone-100 focus:border-amber-500 focus:outline-none"
                />
              </div>

              {newWorldError && (
                <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                  {newWorldError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewWorldModal(false)}
                  disabled={creatingWorld}
                  className="rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-300 hover:bg-stone-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingWorld}
                  className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {creatingWorld ? 'Criando...' : 'Criar Mundo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 1-Click Proposal Preview Modal */}
      <ProposalPreviewModal
        worldSlug={worldSlug}
        proposal={activeProposal}
        docTitlesById={docTitlesById}
        queueInfo={
          proposalQueue.length > 1
            ? { index: queueIndex, total: proposalQueue.length }
            : null
        }
        onClose={handleCloseModal}
        onProposalResolved={handleProposalResolved}
      />
    </div>
  );
}
