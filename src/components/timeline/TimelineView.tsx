'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import type {
  CalendarSystemConfig,
  DatePrecision,
  GarianDateFormat,
} from '@/lib/calendar/garian';
import { getCanonBadgeMeta } from '@/lib/views/helpers';
import {
  GarianCalendarWidget,
  type TimelineEraOption,
} from './GarianCalendarWidget';

export interface TimelineEventItem {
  id: string;
  worldId: string;
  eraId: string;
  eraCode: string;
  eraName: string;
  year: number | null;
  monthIndex: number | null;
  day: number | null;
  sequenceOrder: number;
  datePrecision: DatePrecision;
  dateDisplay: string;
  formattedDate: string;
  title: string;
  description: string;
  canonStatus: string;
  isSecret: boolean;
  linkedEntityIds: string[];
  linkedEntities: Array<{ id: string; name: string; slug: string }>;
  sourceRef: string | null;
}

interface TimelineApiPayload {
  eras: Array<
    TimelineEraOption & {
      worldId: string;
      startNote: string | null;
      endNote: string | null;
    }
  >;
  calendar: CalendarSystemConfig;
  events: TimelineEventItem[];
}

interface TimelineViewProps {
  worldSlug: string;
}

const FORMAT_OPTIONS: Array<{ value: GarianDateFormat; label: string }> = [
  { value: 'FULL', label: 'Completo (FULL)' },
  { value: 'CIVIL', label: 'Civil (CIVIL)' },
  { value: 'NUMERIC', label: 'Numérico (NUMERIC)' },
  { value: 'YEAR_ONLY', label: 'Somente Ano (YEAR_ONLY)' },
];

export function TimelineView({ worldSlug }: TimelineViewProps) {
  const [data, setData] = useState<TimelineApiPayload | null>(null);
  const [eraFilter, setEraFilter] = useState<string>('all');
  const [dateFormat, setDateFormat] = useState<GarianDateFormat>('FULL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  const loadTimeline = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuthRequired(false);

    try {
      const params = new URLSearchParams();
      params.set('format', dateFormat);
      if (eraFilter !== 'all') {
        params.set('eraId', eraFilter);
      }

      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/timeline?${params.toString()}`
      );
      const payload = (await res.json().catch(() => ({}))) as Partial<
        TimelineApiPayload & { error?: string }
      >;

      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        throw new Error(payload.error || 'Autenticação Google necessária');
      }
      if (!res.ok) {
        throw new Error(
          payload.error || `Erro ${res.status} ao carregar linha do tempo`
        );
      }

      setData({
        eras: Array.isArray(payload.eras) ? payload.eras : [],
        calendar: payload.calendar ?? ALBERON_GARIAN_CALENDAR,
        events: Array.isArray(payload.events) ? payload.events : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [worldSlug, eraFilter, dateFormat]);

  useEffect(() => {
    void loadTimeline();
  }, [loadTimeline]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadTimeline();
    };
    window.addEventListener('alberon:atlas-refresh', handleRefresh);
    return () => {
      window.removeEventListener('alberon:atlas-refresh', handleRefresh);
    };
  }, [loadTimeline]);

  const { datedEvents, undatedOrEraOnlyEvents } = useMemo(() => {
    const events = data?.events ?? [];
    const dated: TimelineEventItem[] = [];
    const undated: TimelineEventItem[] = [];

    for (const evt of events) {
      if (
        evt.datePrecision === 'UNDATED' ||
        evt.datePrecision === 'ERA_ONLY'
      ) {
        undated.push(evt);
      } else {
        dated.push(evt);
      }
    }

    return { datedEvents: dated, undatedOrEraOnlyEvents: undated };
  }, [data]);

  const calendar = data?.calendar ?? ALBERON_GARIAN_CALENDAR;
  const eras = data?.eras ?? [];

  return (
    <div className="mx-auto max-w-[1640px] space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-800 pb-4">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-amber-400 uppercase">
            Cronologia &amp; Calendário Gariano
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-stone-100">
            Linha do Tempo de Alberon
          </h1>
          <p className="mt-1 text-xs text-stone-400">
            Eventos ordenados por era e precisão real, preservando eventos sem
            data fixa em seção separada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg border border-stone-800 bg-stone-900 px-3 py-1.5 font-medium text-stone-300">
            <strong className="text-amber-300">{datedEvents.length}</strong>{' '}
            datado(s) ·{' '}
            <strong className="text-stone-100">
              {undatedOrEraOnlyEvents.length}
            </strong>{' '}
            sem data / apenas era
          </span>
        </div>
      </header>

      {/* Era + Format Controls */}
      <section
        aria-label="Controles da Linha do Tempo"
        className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-stone-800 bg-stone-900/60 p-4"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="timeline-era-filter"
              className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
            >
              Filtrar por Era
            </label>
            <select
              id="timeline-era-filter"
              value={eraFilter}
              onChange={(e) => setEraFilter(e.target.value)}
              className="mt-1 rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 focus:border-amber-500 focus:outline-none sm:text-sm"
            >
              <option value="all">Todas as eras</option>
              {eras.map((era) => (
                <option key={era.id} value={era.id}>
                  {era.code} — {era.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
            Formato de Data
          </span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={dateFormat === opt.value}
                onClick={() => setDateFormat(opt.value)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  dateFormat === opt.value
                    ? 'border-amber-500 bg-amber-500 text-stone-950'
                    : 'border-stone-700 bg-stone-950 text-stone-300 hover:border-amber-600/60'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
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

      {/* Main 2-column layout: Timeline Events + Garian Calendar Widget */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          {/* Chronological Events */}
          <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900/60 p-5">
            <h2 className="text-sm font-bold tracking-wider text-amber-300 uppercase">
              Marcos Cronológicos ({datedEvents.length})
            </h2>

            {loading && !data ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }, (_, idx) => (
                  <div
                    key={idx}
                    className="h-24 animate-pulse rounded-xl border border-stone-800 bg-stone-950/60"
                  />
                ))}
              </div>
            ) : datedEvents.length === 0 ? (
              <p className="rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
                Nenhum evento com ano/data definida para o filtro atual.
              </p>
            ) : (
              <ol className="space-y-3">
                {datedEvents.map((evt) => {
                  const canonMeta = getCanonBadgeMeta(evt.canonStatus);
                  return (
                    <li
                      key={evt.id}
                      className="rounded-xl border border-stone-800 bg-stone-950/75 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-amber-700/60 bg-amber-950/45 px-2 py-0.5 text-xs font-bold text-amber-200">
                            {evt.formattedDate}
                          </span>
                          {evt.dateDisplay &&
                            evt.dateDisplay !== evt.formattedDate && (
                              <span className="text-[11px] text-stone-400">
                                ({evt.dateDisplay})
                              </span>
                            )}
                          {evt.eraName && (
                            <span className="text-[11px] text-stone-400">
                              · {evt.eraName}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className="rounded px-2 py-0.5 text-[10px] font-bold text-stone-950"
                            style={{ backgroundColor: canonMeta.badgeColor }}
                          >
                            {canonMeta.label}
                          </span>
                          {evt.isSecret && (
                            <span className="rounded border border-purple-700/60 bg-purple-950/70 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                              Segredo
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="mt-2 text-sm font-bold text-stone-100">
                        {evt.title}
                      </h3>

                      {evt.description && (
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-stone-300">
                          {evt.description}
                        </p>
                      )}

                      {(evt.linkedEntities.length > 0 || evt.sourceRef) && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-800/80 pt-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {evt.linkedEntities.map((ent) => (
                              <Link
                                key={ent.id}
                                href={`/worlds/${encodeURIComponent(worldSlug)}/entities/${encodeURIComponent(ent.id)}`}
                                className="rounded-md border border-stone-700 bg-stone-900 px-2 py-0.5 font-medium text-amber-300 hover:border-amber-500"
                              >
                                {ent.name}
                              </Link>
                            ))}
                          </div>
                          {evt.sourceRef && (
                            <span className="text-stone-500">
                              Fonte: {evt.sourceRef}
                            </span>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* Dedicated Section: Sem data / Apenas era */}
          <section
            aria-label="Eventos Sem Data ou Apenas Era"
            className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900/60 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold tracking-wider text-stone-200 uppercase">
                Sem data / Apenas era ({undatedOrEraOnlyEvents.length})
              </h2>
              <span className="text-[11px] text-stone-400">
                Lacunas preservadas sem fabricação de ano numérico
              </span>
            </div>

            {undatedOrEraOnlyEvents.length === 0 ? (
              <p className="rounded-xl border border-stone-800 bg-stone-950/60 p-4 text-xs text-stone-400">
                Nenhum evento classificado como <em>Sem data</em> ou{' '}
                <em>Apenas era</em> neste filtro.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {undatedOrEraOnlyEvents.map((evt) => {
                  const canonMeta = getCanonBadgeMeta(evt.canonStatus);
                  return (
                    <li
                      key={evt.id}
                      className="rounded-xl border border-stone-800 bg-stone-950/75 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded border border-stone-700 bg-stone-900 px-2 py-0.5 text-[11px] font-semibold text-stone-200">
                            {evt.datePrecision === 'ERA_ONLY'
                              ? `Apenas era: ${evt.eraCode || evt.eraName}`
                              : 'Sem data'}
                          </span>
                          {evt.dateDisplay && (
                            <span className="text-[11px] text-stone-400">
                              {evt.dateDisplay}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className="rounded px-2 py-0.5 text-[10px] font-bold text-stone-950"
                            style={{ backgroundColor: canonMeta.badgeColor }}
                          >
                            {canonMeta.label}
                          </span>
                          {evt.isSecret && (
                            <span className="rounded border border-purple-700/60 bg-purple-950/70 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                              Segredo
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="mt-2 text-sm font-bold text-stone-100">
                        {evt.title}
                      </h3>

                      {evt.description && (
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-stone-300">
                          {evt.description}
                        </p>
                      )}

                      {evt.linkedEntities.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {evt.linkedEntities.map((ent) => (
                            <Link
                              key={ent.id}
                              href={`/worlds/${encodeURIComponent(worldSlug)}/entities/${encodeURIComponent(ent.id)}`}
                              className="rounded-md border border-stone-700 bg-stone-900 px-2 py-0.5 text-[11px] font-medium text-amber-300 hover:border-amber-500"
                            >
                              {ent.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right: Garian Calendar Widget */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20">
            <GarianCalendarWidget calendar={calendar} eras={eras} />
          </div>
        </div>
      </div>
    </div>
  );
}
