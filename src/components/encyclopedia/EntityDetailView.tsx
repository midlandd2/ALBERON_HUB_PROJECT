'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { EntityDetailPayload } from '@/lib/atlas/types';
import {
  ALIGNMENT_BADGE_CLASSES,
  DOC_ROLE_LABELS,
  ENTITY_TYPE_LABELS,
  dispatchPrefillUpdate,
  formatIsoDateTimePt,
  getCanonBadgeMeta,
} from '@/lib/views/helpers';

interface EntityDetailViewProps {
  worldSlug: string;
  entityId: string;
}

export function EntityDetailView({
  worldSlug,
  entityId,
}: EntityDetailViewProps) {
  const [detail, setDetail] = useState<EntityDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  const loadEntityDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuthRequired(false);

    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/entities/${encodeURIComponent(entityId)}`
      );
      const data = (await res.json().catch(() => ({}))) as Partial<
        EntityDetailPayload & { error?: string }
      >;

      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        throw new Error(data.error || 'Autenticação Google necessária');
      }
      if (!res.ok || !data.entity) {
        throw new Error(
          data.error || `Erro ${res.status} ao carregar entidade`
        );
      }

      setDetail(data as EntityDetailPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [worldSlug, entityId]);

  useEffect(() => {
    void loadEntityDetail();
  }, [loadEntityDetail]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadEntityDetail();
    };
    window.addEventListener('alberon:atlas-refresh', handleRefresh);
    return () => {
      window.removeEventListener('alberon:atlas-refresh', handleRefresh);
    };
  }, [loadEntityDetail]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1640px] space-y-4 px-4 py-6 sm:px-6">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-stone-900" />
        <div className="h-44 animate-pulse rounded-2xl border border-stone-800 bg-stone-900/50" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-64 animate-pulse rounded-2xl border border-stone-800 bg-stone-900/50" />
          <div className="h-64 animate-pulse rounded-2xl border border-stone-800 bg-stone-900/50" />
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-[1640px] space-y-4 px-4 py-6 sm:px-6">
        <Link
          href={`/worlds/${encodeURIComponent(worldSlug)}/encyclopedia`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200"
        >
          ← Voltar para a Enciclopédia
        </Link>

        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-900/60 bg-red-950/50 p-5 text-sm text-red-200"
        >
          <span>{error || 'Entidade não encontrada.'}</span>
          {authRequired && (
            <a
              href="/api/auth/google/login"
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
            >
              Entrar com Google
            </a>
          )}
        </div>
      </div>
    );
  }

  const { entity, sources, eraStates, relations, markers } = detail;
  const canonMeta = getCanonBadgeMeta(entity.canonStatus);

  const handleSuggestEdit = () => {
    dispatchPrefillUpdate({
      suggestEntity: entity.id,
      suggestName: entity.name,
    });
  };

  return (
    <div className="mx-auto max-w-[1640px] space-y-6 px-4 py-6 sm:px-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link
          href={`/worlds/${encodeURIComponent(worldSlug)}/encyclopedia`}
          className="font-semibold text-amber-300 hover:text-amber-200"
        >
          ← Voltar para a Enciclopédia
        </Link>
        <span className="font-mono text-[11px] text-stone-500">
          slug: {entity.slug} · atualizado {formatIsoDateTimePt(entity.updatedAt)}
        </span>
      </div>

      {/* Hero / Summary */}
      <section className="rounded-2xl border border-stone-800 bg-stone-900/70 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-stone-700 bg-stone-950 px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-stone-300 uppercase">
                {ENTITY_TYPE_LABELS[entity.type] ?? entity.type}
              </span>
              <span
                className="rounded-md px-2.5 py-0.5 text-[11px] font-bold text-stone-950"
                style={{ backgroundColor: canonMeta.badgeColor }}
                title={canonMeta.description}
              >
                {canonMeta.label}
              </span>
              {entity.isSecret && (
                <span className="rounded-md border border-purple-700/70 bg-purple-950/80 px-2.5 py-0.5 text-[11px] font-semibold text-purple-200">
                  Segredo de Campanha
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-stone-100 sm:text-3xl">
              {entity.name}
            </h1>

            {entity.aliases.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-stone-400">Também conhecido como:</span>
                {entity.aliases.map((alias) => (
                  <span
                    key={alias}
                    className="rounded-md border border-stone-700/80 bg-stone-950 px-2 py-0.5 text-stone-200"
                  >
                    {alias}
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSuggestEdit}
            className="shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 shadow-sm transition hover:bg-amber-400"
          >
            Sugerir edição
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-stone-800 bg-stone-950/70 p-4">
          <h2 className="text-[11px] font-bold tracking-wider text-stone-400 uppercase">
            Resumo Canônico
          </h2>
          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-stone-200">
            {entity.summary ||
              'Nenhum resumo explícito registrado até o momento. Lacunas permanecem em aberto até confirmação nos documentos ou via Atualização Viva.'}
          </p>
        </div>
      </section>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Sources + Hub Notes */}
        <div className="space-y-6 lg:col-span-7">
          {/* Entity Sources per Google Doc */}
          <section className="rounded-2xl border border-stone-800 bg-stone-900/60 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold tracking-wider text-amber-300 uppercase">
                Fontes nos Google Docs ({sources.length})
              </h2>
              <span className="text-[11px] text-stone-400">
                Trechos distintos por documento
              </span>
            </div>

            {sources.length === 0 ? (
              <p className="mt-3 rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
                Nenhum trecho vinculado diretamente em{' '}
                <code className="text-stone-300">entity_sources</code> para esta
                entidade.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {sources.map((src) => {
                  const srcCanon = getCanonBadgeMeta(src.canonStatus);
                  const roleMeta = DOC_ROLE_LABELS[src.docRole] ?? {
                    label: src.docRole,
                    classes: 'border-stone-700 bg-stone-800 text-stone-300',
                  };
                  return (
                    <article
                      key={src.id}
                      className="rounded-xl border border-stone-800 bg-stone-950/75 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800/80 pb-2.5">
                        <div className="min-w-0">
                          <h3 className="truncate text-xs font-bold text-stone-100 sm:text-sm">
                            {src.docTitle || src.googleDocId || 'Documento'}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.classes}`}
                          >
                            {roleMeta.label}
                          </span>
                          <span
                            className="rounded px-2 py-0.5 text-[10px] font-bold text-stone-950"
                            style={{ backgroundColor: srcCanon.badgeColor }}
                          >
                            {srcCanon.label}
                          </span>
                          {src.googleDocId && (
                            <a
                              href={`https://docs.google.com/document/d/${encodeURIComponent(src.googleDocId)}/edit`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded border border-stone-700 bg-stone-900 px-2 py-0.5 text-[10px] font-medium text-amber-300 hover:border-amber-500"
                            >
                              Abrir Doc ↗
                            </a>
                          )}
                        </div>
                      </div>

                      <p className="mt-2.5 whitespace-pre-wrap text-xs leading-relaxed text-stone-300">
                        {src.excerptMd}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Hub Notes from Registros do Hub */}
          <section className="rounded-2xl border border-stone-800 bg-stone-900/60 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold tracking-wider text-amber-300 uppercase">
                Notas em Registros do Hub
              </h2>
              <span className="text-[11px] text-stone-400">
                Aba isolada (Aba 1 preservada)
              </span>
            </div>

            {entity.hubNotesMd.trim().length === 0 ? (
              <p className="mt-3 rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
                Sem adições registradas pelo Hub ainda. Use{' '}
                <strong>Sugerir edição</strong> para anexar uma nova nota à aba{' '}
                <em>Registros do Hub</em>.
              </p>
            ) : (
              <div className="mt-3 rounded-xl border border-stone-800 bg-stone-950/80 p-4">
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-stone-200">
                  {entity.hubNotesMd}
                </pre>
              </div>
            )}
          </section>
        </div>

        {/* Right: Relations + Era States + Map Pins */}
        <div className="space-y-6 lg:col-span-5">
          {/* Entity Relations */}
          <section className="rounded-2xl border border-stone-800 bg-stone-900/60 p-5">
            <h2 className="text-sm font-bold tracking-wider text-amber-300 uppercase">
              Relações &amp; Linhagens ({relations.length})
            </h2>

            {relations.length === 0 ? (
              <p className="mt-3 rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
                Nenhuma relação tipada registrada para esta entidade.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {relations.map((rel) => {
                  const isOutgoing = rel.fromEntityId === entity.id;
                  const targetId = isOutgoing
                    ? rel.toEntityId
                    : rel.fromEntityId;
                  const targetName = isOutgoing
                    ? rel.toEntityName
                    : rel.fromEntityName;
                  const targetType = isOutgoing
                    ? rel.toEntityType
                    : rel.fromEntityType;
                  const relCanon = getCanonBadgeMeta(rel.canonStatus);
                  const metaEntries = Object.entries(rel.metadata ?? {}).filter(
                    ([, v]) => v !== null && v !== undefined && v !== ''
                  );

                  return (
                    <li
                      key={rel.id}
                      className="rounded-xl border border-stone-800 bg-stone-950/75 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded border border-amber-700/50 bg-amber-950/40 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                          {rel.relationType}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-bold text-stone-950"
                            style={{ backgroundColor: relCanon.badgeColor }}
                          >
                            {relCanon.label}
                          </span>
                          {rel.isSecret && (
                            <span className="rounded border border-purple-700/60 bg-purple-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200">
                              Segredo
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-stone-300">
                        <span>{isOutgoing ? entity.name : ''}</span>
                        {!isOutgoing && (
                          <Link
                            href={`/worlds/${encodeURIComponent(worldSlug)}/entities/${encodeURIComponent(targetId)}`}
                            className="font-bold text-amber-300 underline decoration-amber-600/50 underline-offset-2 hover:text-amber-200"
                          >
                            {targetName || targetId}
                          </Link>
                        )}
                        <span className="text-stone-500">→</span>
                        {isOutgoing ? (
                          <Link
                            href={`/worlds/${encodeURIComponent(worldSlug)}/entities/${encodeURIComponent(targetId)}`}
                            className="font-bold text-amber-300 underline decoration-amber-600/50 underline-offset-2 hover:text-amber-200"
                          >
                            {targetName || targetId}
                          </Link>
                        ) : (
                          <span>{entity.name}</span>
                        )}
                        <span className="rounded bg-stone-900 px-1.5 py-0.5 text-[10px] text-stone-400">
                          {ENTITY_TYPE_LABELS[targetType] ?? targetType}
                        </span>
                      </div>

                      {metaEntries.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {metaEntries.map(([key, val]) => (
                            <span
                              key={key}
                              className="rounded bg-stone-900 px-2 py-0.5 text-[10px] text-stone-400"
                            >
                              {key}: {String(val)}
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Entity Era States */}
          <section className="rounded-2xl border border-stone-800 bg-stone-900/60 p-5">
            <h2 className="text-sm font-bold tracking-wider text-amber-300 uppercase">
              Estados por Era ({eraStates.length})
            </h2>

            {eraStates.length === 0 ? (
              <p className="mt-3 rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
                Nenhum estado geopolítico ou histórico registrado por era.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {eraStates.map((st) => {
                  const stCanon = getCanonBadgeMeta(st.canonStatus);
                  const colorClasses =
                    ALIGNMENT_BADGE_CLASSES[st.alignmentColorKey] ??
                    ALIGNMENT_BADGE_CLASSES.neutro;
                  return (
                    <li
                      key={st.id}
                      className="rounded-xl border border-stone-800 bg-stone-950/75 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-stone-100">
                          {st.eraCode}
                          {st.eraName ? ` — ${st.eraName}` : ''}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold text-stone-950"
                          style={{ backgroundColor: stCanon.badgeColor }}
                        >
                          {stCanon.label}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${colorClasses}`}
                        >
                          {st.statusLabel}
                        </span>
                        {(st.yearFrom !== null || st.yearTo !== null) && (
                          <span className="text-[11px] text-stone-400">
                            {st.yearFrom ?? '?'}
                            {st.yearTo !== null ? ` – ${st.yearTo}` : ''}
                          </span>
                        )}
                        {st.controllingFactionName && (
                          <span className="text-[11px] text-stone-300">
                            · Controle: <strong>{st.controllingFactionName}</strong>
                          </span>
                        )}
                      </div>

                      {st.notes && (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-stone-400">
                          {st.notes}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Linked Map Pins */}
          <section className="rounded-2xl border border-stone-800 bg-stone-900/60 p-5">
            <h2 className="text-sm font-bold tracking-wider text-amber-300 uppercase">
              Pinos no Atlas ({markers.length})
            </h2>

            {markers.length === 0 ? (
              <p className="mt-3 rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
                Nenhum marcador de mapa associado a esta entidade.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {markers.map((marker) => (
                  <li
                    key={marker.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-800 bg-stone-950/75 p-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-stone-100">
                        {marker.mapTitle || 'Mapa'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-stone-400">
                        {marker.placementStatus === 'PLACED' &&
                        marker.xNorm !== null &&
                        marker.yNorm !== null
                          ? `Posicionado (${Math.round(marker.xNorm * 100)}%, ${Math.round(marker.yNorm * 100)}%)`
                          : 'Aguardando posicionamento no mapa'}
                      </div>
                    </div>

                    <Link
                      href={`/worlds/${encodeURIComponent(worldSlug)}/atlas?mapId=${encodeURIComponent(marker.mapId)}&entityId=${encodeURIComponent(entity.id)}`}
                      className="rounded-lg border border-amber-700/60 bg-amber-950/40 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/50"
                    >
                      Ver no Atlas →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
