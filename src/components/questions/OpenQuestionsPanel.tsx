'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  QUESTION_PRIORITY_META,
  QUESTION_STATUS_META,
  dispatchPrefillUpdate,
  normalizeSearchText,
  sortOpenQuestions,
} from '@/lib/views/helpers';

export interface OpenQuestionItem {
  id: string;
  worldId: string;
  code: string | null;
  category: string;
  priority: 'ALTA' | 'MÉDIA' | 'BAIXA';
  status: 'EM_ABERTO' | 'PARCIAL' | 'RESPONDIDA';
  question: string;
  whyItMatters: string;
  answerSummary: string | null;
  linkedEntities: string[];
  sourceDocId: string | null;
}

interface EntityLookupItem {
  id: string;
  slug: string;
  name: string;
}

interface DocBindingLookupItem {
  id: string;
  googleDocId: string;
  title: string;
}

interface OpenQuestionsPanelProps {
  worldSlug: string;
}

export function OpenQuestionsPanel({ worldSlug }: OpenQuestionsPanelProps) {
  const [questions, setQuestions] = useState<OpenQuestionItem[]>([]);
  const [entities, setEntities] = useState<EntityLookupItem[]>([]);
  const [docBindings, setDocBindings] = useState<DocBindingLookupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuthRequired(false);

    try {
      const [qRes, eRes, pRes] = await Promise.all([
        fetch(`/api/worlds/${encodeURIComponent(worldSlug)}/questions`),
        fetch(`/api/worlds/${encodeURIComponent(worldSlug)}/entities`),
        fetch(`/api/worlds/${encodeURIComponent(worldSlug)}/proposals`),
      ]);

      const qPayload = (await qRes.json().catch(() => ({}))) as {
        questions?: OpenQuestionItem[];
        error?: string;
      };

      if (qRes.status === 401 || qRes.status === 403) {
        setAuthRequired(true);
        throw new Error(qPayload.error || 'Autenticação Google necessária');
      }
      if (!qRes.ok) {
        throw new Error(
          qPayload.error || `Erro ${qRes.status} ao carregar pendências`
        );
      }

      setQuestions(Array.isArray(qPayload.questions) ? qPayload.questions : []);

      if (eRes.ok) {
        const ePayload = (await eRes.json().catch(() => ({}))) as {
          entities?: EntityLookupItem[];
        };
        if (Array.isArray(ePayload.entities)) {
          setEntities(ePayload.entities);
        }
      }

      if (pRes.ok) {
        const pPayload = (await pRes.json().catch(() => ({}))) as {
          docBindings?: DocBindingLookupItem[];
        };
        if (Array.isArray(pPayload.docBindings)) {
          setDocBindings(pPayload.docBindings);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [worldSlug]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadData();
    };
    window.addEventListener('alberon:atlas-refresh', handleRefresh);
    return () => {
      window.removeEventListener('alberon:atlas-refresh', handleRefresh);
    };
  }, [loadData]);

  const entityLookup = useMemo(() => {
    const map = new Map<string, EntityLookupItem>();
    for (const ent of entities) {
      map.set(ent.id, ent);
      map.set(ent.slug, ent);
      map.set(normalizeSearchText(ent.name), ent);
    }
    return map;
  }, [entities]);

  const docLookup = useMemo(() => {
    const map = new Map<string, DocBindingLookupItem>();
    for (const doc of docBindings) {
      map.set(doc.id, doc);
      map.set(doc.googleDocId, doc);
    }
    return map;
  }, [docBindings]);

  const counts = useMemo(() => {
    let open = 0;
    let partial = 0;
    let answered = 0;
    let highPriorityOpen = 0;

    for (const q of questions) {
      if (q.status === 'EM_ABERTO') open++;
      else if (q.status === 'PARCIAL') partial++;
      else if (q.status === 'RESPONDIDA') answered++;

      if (q.status !== 'RESPONDIDA' && q.priority === 'ALTA') {
        highPriorityOpen++;
      }
    }

    return { open, partial, answered, highPriorityOpen };
  }, [questions]);

  const filteredSorted = useMemo(() => {
    const normQ = normalizeSearchText(query);
    const filtered = questions.filter((q) => {
      if (statusFilter !== 'all' && q.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && q.priority !== priorityFilter) {
        return false;
      }
      if (normQ) {
        const haystack = normalizeSearchText(
          [
            q.code ?? '',
            q.category,
            q.question,
            q.whyItMatters,
            q.answerSummary ?? '',
            ...q.linkedEntities,
          ].join(' ')
        );
        if (!haystack.includes(normQ)) return false;
      }
      return true;
    });

    return sortOpenQuestions(filtered);
  }, [questions, statusFilter, priorityFilter, query]);

  const handleRespondInHub = (q: OpenQuestionItem) => {
    const label = q.code ? `${q.code} — ${q.question}` : q.question;
    dispatchPrefillUpdate({
      text: `Resposta para ${q.code ? `${q.code} (${q.question})` : q.question}: `,
      linkedQuestionId: q.id,
      questionLabel: label,
    });
  };

  return (
    <div className="mx-auto max-w-[1640px] space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-800 pb-4">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-amber-400 uppercase">
            Seção 10 · Pendências &amp; Lacunas de Lore
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-stone-100">
            Rastreador de Questões em Aberto
          </h1>
          <p className="mt-1 text-xs text-stone-400">
            Lacunas de cânone priorizadas por impacto na campanha. Responda
            pelo Hub para gerar proposta de atualização com rastreabilidade.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg border border-amber-800/60 bg-amber-950/40 px-3 py-1.5 font-semibold text-amber-200">
            {counts.open} Em aberto
          </span>
          <span className="rounded-lg border border-sky-800/60 bg-sky-950/40 px-3 py-1.5 font-semibold text-sky-200">
            {counts.partial} Parcial
          </span>
          <span className="rounded-lg border border-emerald-800/60 bg-emerald-950/40 px-3 py-1.5 font-semibold text-emerald-200">
            {counts.answered} Respondida(s)
          </span>
          {counts.highPriorityOpen > 0 && (
            <span className="rounded-lg border border-red-800/60 bg-red-950/50 px-3 py-1.5 font-semibold text-red-200">
              {counts.highPriorityOpen} Alta prioridade
            </span>
          )}
        </div>
      </header>

      {/* Filter Bar */}
      <section
        aria-label="Filtros de Pendências"
        className="grid grid-cols-1 gap-3 rounded-2xl border border-stone-800 bg-stone-900/60 p-4 md:grid-cols-12"
      >
        <div className="md:col-span-6">
          <label
            htmlFor="questions-search"
            className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
          >
            Buscar pendência
          </label>
          <input
            id="questions-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Código, tema, pergunta ou entidade..."
            className="mt-1 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 placeholder:text-stone-500 focus:border-amber-500 focus:outline-none sm:text-sm"
          />
        </div>

        <div className="md:col-span-3">
          <label
            htmlFor="questions-status-filter"
            className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
          >
            Status
          </label>
          <select
            id="questions-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 focus:border-amber-500 focus:outline-none sm:text-sm"
          >
            <option value="all">Todos</option>
            <option value="EM_ABERTO">Em aberto</option>
            <option value="PARCIAL">Parcial</option>
            <option value="RESPONDIDA">Respondida</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <label
            htmlFor="questions-priority-filter"
            className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
          >
            Prioridade
          </label>
          <select
            id="questions-priority-filter"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 focus:border-amber-500 focus:outline-none sm:text-sm"
          >
            <option value="all">Todas</option>
            <option value="ALTA">Alta</option>
            <option value="MÉDIA">Média</option>
            <option value="BAIXA">Baixa</option>
          </select>
        </div>
      </section>

      {/* Error / Auth */}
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

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, idx) => (
            <div
              key={idx}
              className="h-36 animate-pulse rounded-2xl border border-stone-800 bg-stone-900/50"
            />
          ))}
        </div>
      ) : filteredSorted.length === 0 ? (
        <div className="rounded-2xl border border-stone-800 bg-stone-900/40 p-8 text-center">
          <p className="text-sm font-medium text-stone-200">
            Nenhuma pendência encontrada para os filtros selecionados.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSorted.map((q) => {
            const statusMeta = QUESTION_STATUS_META[q.status] ?? {
              label: q.status,
              classes: 'border-stone-700 bg-stone-800 text-stone-300',
            };
            const priorityMeta = QUESTION_PRIORITY_META[q.priority] ?? {
              label: q.priority,
              classes: 'border-stone-700 bg-stone-800 text-stone-300',
            };
            const sourceDoc = q.sourceDocId
              ? docLookup.get(q.sourceDocId)
              : undefined;

            return (
              <article
                key={q.id}
                className="rounded-2xl border border-stone-800 bg-stone-900/65 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {q.code && (
                        <span className="rounded-md border border-stone-700 bg-stone-950 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                          {q.code}
                        </span>
                      )}
                      <span className="rounded-md bg-stone-800 px-2 py-0.5 text-[11px] font-medium text-stone-300">
                        {q.category}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${priorityMeta.classes}`}
                      >
                        Prioridade {priorityMeta.label}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.classes}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <h2 className="mt-2.5 text-base font-bold text-stone-100">
                      {q.question}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRespondInHub(q)}
                    className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-stone-950 shadow-sm transition hover:bg-amber-400"
                  >
                    Responder no Hub
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="rounded-xl border border-stone-800 bg-stone-950/70 p-3">
                    <div className="text-[10px] font-bold tracking-wider text-stone-400 uppercase">
                      Por que importa
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-stone-300">
                      {q.whyItMatters}
                    </p>
                  </div>

                  <div className="rounded-xl border border-stone-800 bg-stone-950/70 p-3">
                    <div className="text-[10px] font-bold tracking-wider text-stone-400 uppercase">
                      Resposta / Encaminhamento
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-stone-300">
                      {q.answerSummary ||
                        'Ainda sem resolução confirmada no cânone.'}
                    </p>
                  </div>
                </div>

                {(q.linkedEntities.length > 0 || q.sourceDocId) && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-800/80 pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-stone-400">
                        Entidades:
                      </span>
                      {q.linkedEntities.length === 0 ? (
                        <span className="text-[11px] text-stone-500">
                          Nenhuma vinculada
                        </span>
                      ) : (
                        q.linkedEntities.map((ref) => {
                          const matched =
                            entityLookup.get(ref) ??
                            entityLookup.get(normalizeSearchText(ref));
                          return matched ? (
                            <Link
                              key={ref}
                              href={`/worlds/${encodeURIComponent(worldSlug)}/entities/${encodeURIComponent(matched.id)}`}
                              className="rounded-md border border-stone-700 bg-stone-950 px-2 py-0.5 text-[11px] font-medium text-amber-300 hover:border-amber-500"
                            >
                              {matched.name}
                            </Link>
                          ) : (
                            <span
                              key={ref}
                              className="rounded-md border border-stone-800 bg-stone-950 px-2 py-0.5 text-[11px] text-stone-300"
                            >
                              {ref}
                            </span>
                          );
                        })
                      )}
                    </div>

                    {q.sourceDocId && (
                      <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                        <span>Documento:</span>
                        {sourceDoc ? (
                          <a
                            href={`https://docs.google.com/document/d/${encodeURIComponent(sourceDoc.googleDocId)}/edit`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-amber-300 hover:underline"
                          >
                            {sourceDoc.title} ↗
                          </a>
                        ) : (
                          <span className="font-mono text-stone-300">
                            {q.sourceDocId}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
