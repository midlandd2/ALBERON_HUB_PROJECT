'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ENTITY_TYPES } from '@/lib/ai/schemas';
import { CANON_STATUS_META, CANON_STATUSES } from '@/lib/canon/protocol';
import {
  ENTITY_TYPE_LABELS,
  filterEntities,
  formatIsoDateTimePt,
  getCanonBadgeMeta,
} from '@/lib/views/helpers';

export interface EncyclopediaEntityItem {
  id: string;
  worldId: string;
  type: string;
  slug: string;
  name: string;
  aliases: string[];
  summary: string;
  hubNotesMd: string;
  canonStatus: string;
  isSecret: boolean;
  updatedAt: string;
}

interface EncyclopediaDirectoryProps {
  worldSlug: string;
}

export function EncyclopediaDirectory({
  worldSlug,
}: EncyclopediaDirectoryProps) {
  const [entities, setEntities] = useState<EncyclopediaEntityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [canonFilter, setCanonFilter] = useState<string>('all');
  const [secretOnly, setSecretOnly] = useState(false);

  const loadEntities = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuthRequired(false);

    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/entities`
      );
      const data = (await res.json().catch(() => ({}))) as {
        entities?: EncyclopediaEntityItem[];
        error?: string;
      };

      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        throw new Error(data.error || 'Autenticação Google necessária');
      }
      if (!res.ok) {
        throw new Error(
          data.error || `Erro ${res.status} ao carregar enciclopédia`
        );
      }

      setEntities(Array.isArray(data.entities) ? data.entities : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [worldSlug]);

  useEffect(() => {
    void loadEntities();
  }, [loadEntities]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadEntities();
    };
    window.addEventListener('alberon:atlas-refresh', handleRefresh);
    return () => {
      window.removeEventListener('alberon:atlas-refresh', handleRefresh);
    };
  }, [loadEntities]);

  const filtered = useMemo(
    () =>
      filterEntities(entities, {
        type: typeFilter,
        canonStatus: canonFilter,
        secretOnly,
        query,
      }),
    [entities, typeFilter, canonFilter, secretOnly, query]
  );

  const countsByType = useMemo(() => {
    const map: Record<string, number> = {};
    for (const ent of entities) {
      map[ent.type] = (map[ent.type] ?? 0) + 1;
    }
    return map;
  }, [entities]);

  const secretCount = useMemo(
    () => entities.filter((ent) => ent.isSecret).length,
    [entities]
  );

  const hasActiveFilters =
    query.trim().length > 0 ||
    typeFilter !== 'all' ||
    canonFilter !== 'all' ||
    secretOnly;

  return (
    <div className="mx-auto max-w-[1640px] space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-800 pb-4">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-amber-400 uppercase">
            Enciclopédia Canônica
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-stone-100">
            Diretório de Entidades
          </h1>
          <p className="mt-1 text-xs text-stone-400">
            Regiões, assentamentos, facções, personagens, povos, ordens e
            registros de campanha com rastreabilidade ao Google Docs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg border border-stone-800 bg-stone-900 px-3 py-1.5 font-medium text-stone-300">
            Exibindo <strong className="text-amber-300">{filtered.length}</strong>{' '}
            de <strong>{entities.length}</strong> entradas
          </span>
          {secretCount > 0 && (
            <span className="rounded-lg border border-purple-800/60 bg-purple-950/40 px-3 py-1.5 font-medium text-purple-200">
              {secretCount} Segredo(s) de Campanha
            </span>
          )}
        </div>
      </header>

      {/* Filter Bar */}
      <section
        aria-label="Filtros da Enciclopédia"
        className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900/60 p-4"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label
              htmlFor="encyclopedia-search"
              className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
            >
              Buscar por nome, alias ou resumo
            </label>
            <input
              id="encyclopedia-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex.: Cairus, Porto Brisa, Ordem..."
              className="mt-1 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 placeholder:text-stone-500 focus:border-amber-500 focus:outline-none sm:text-sm"
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="encyclopedia-type-filter"
              className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
            >
              Tipo de Entidade
            </label>
            <select
              id="encyclopedia-type-filter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 focus:border-amber-500 focus:outline-none sm:text-sm"
            >
              <option value="all">Todos os tipos ({entities.length})</option>
              {ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ENTITY_TYPE_LABELS[t] ?? t} ({countsByType[t] ?? 0})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="encyclopedia-canon-filter"
              className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
            >
              Status Canônico
            </label>
            <select
              id="encyclopedia-canon-filter"
              value={canonFilter}
              onChange={(e) => setCanonFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 focus:border-amber-500 focus:outline-none sm:text-sm"
            >
              <option value="all">Todos</option>
              {CANON_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {CANON_STATUS_META[status].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="button"
              aria-pressed={secretOnly}
              onClick={() => setSecretOnly((prev) => !prev)}
              className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                secretOnly
                  ? 'border-purple-500/80 bg-purple-950/70 text-purple-100'
                  : 'border-stone-700 bg-stone-950 text-stone-300 hover:border-purple-700/60 hover:text-purple-200'
              }`}
            >
              {secretOnly ? '★ Segredo de Campanha' : 'Segredo de Campanha'}
            </button>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-1 text-xs">
            <span className="text-stone-400">
              Filtros ativos aplicados sobre a lista.
            </span>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setTypeFilter('all');
                setCanonFilter('all');
                setSecretOnly(false);
              }}
              className="font-semibold text-amber-300 hover:text-amber-200"
            >
              Limpar filtros
            </button>
          </div>
        )}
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

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, idx) => (
            <div
              key={idx}
              className="h-40 animate-pulse rounded-2xl border border-stone-800 bg-stone-900/50"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-stone-800 bg-stone-900/40 p-8 text-center">
          <p className="text-sm font-medium text-stone-200">
            Nenhuma entidade encontrada com os filtros atuais.
          </p>
          <p className="mt-1 text-xs text-stone-400">
            Ajuste os filtros ou use a barra <strong>Atualização Viva</strong>{' '}
            acima para propor um novo registro.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((entity) => {
            const canonMeta = getCanonBadgeMeta(entity.canonStatus);
            return (
              <Link
                key={entity.id}
                href={`/worlds/${encodeURIComponent(worldSlug)}/entities/${encodeURIComponent(entity.id)}`}
                className="group flex flex-col justify-between rounded-2xl border border-stone-800 bg-stone-900/60 p-4 transition hover:border-amber-600/60 hover:bg-stone-900"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="rounded-md border border-stone-700 bg-stone-950 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-stone-300 uppercase">
                      {ENTITY_TYPE_LABELS[entity.type] ?? entity.type}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded px-2 py-0.5 text-[10px] font-bold text-stone-950"
                        style={{ backgroundColor: canonMeta.badgeColor }}
                      >
                        {canonMeta.label}
                      </span>
                      {entity.isSecret && (
                        <span className="rounded border border-purple-700/60 bg-purple-950/70 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                          Segredo de Campanha
                        </span>
                      )}
                    </div>
                  </div>

                  <h2 className="mt-2.5 text-base font-bold text-stone-100 group-hover:text-amber-300">
                    {entity.name}
                  </h2>

                  {entity.aliases.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {entity.aliases.slice(0, 4).map((alias) => (
                        <span
                          key={alias}
                          className="rounded bg-stone-800/80 px-1.5 py-0.5 text-[10px] text-stone-300"
                        >
                          {alias}
                        </span>
                      ))}
                      {entity.aliases.length > 4 && (
                        <span className="text-[10px] text-stone-500">
                          +{entity.aliases.length - 4}
                        </span>
                      )}
                    </div>
                  )}

                  <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-stone-300">
                    {entity.summary ||
                      'Sem resumo consolidado nos documentos sincronizados.'}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-stone-800/80 pt-2.5 text-[11px] text-stone-400">
                  <span>
                    {entity.hubNotesMd.trim().length > 0
                      ? 'Contém Registros do Hub'
                      : 'Somente fontes originais'}
                  </span>
                  <span className="font-medium text-amber-300/90 group-hover:text-amber-200">
                    Abrir ficha →
                  </span>
                </div>
                <span className="sr-only">
                  Atualizado em {formatIsoDateTimePt(entity.updatedAt)}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
