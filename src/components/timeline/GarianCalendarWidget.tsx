'use client';

import { useMemo, useState } from 'react';
import {
  formatWorldDate,
  type CalendarSystemConfig,
  type GarianDateFormat,
} from '@/lib/calendar/garian';
import { buildGarianMonthGrid } from '@/lib/views/helpers';

export interface TimelineEraOption {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
}

interface GarianCalendarWidgetProps {
  calendar: CalendarSystemConfig;
  eras?: TimelineEraOption[];
}

const FORMAT_PREVIEW_LABELS: Array<{ key: GarianDateFormat; label: string }> = [
  { key: 'FULL', label: 'Completo' },
  { key: 'CIVIL', label: 'Civil' },
  { key: 'NUMERIC', label: 'Numérico' },
  { key: 'YEAR_ONLY', label: 'Somente Ano' },
];

export function GarianCalendarWidget({
  calendar,
  eras = [],
}: GarianCalendarWidgetProps) {
  const [year, setYear] = useState<number>(84);
  const [monthIndex, setMonthIndex] = useState<number>(
    calendar.months[0]?.index ?? 1
  );
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [selectedConcordanciaOrder, setSelectedConcordanciaOrder] = useState<
    number | null
  >(null);
  const [eraCode, setEraCode] = useState<string>(
    () => eras.find((e) => e.code === 'E.E.')?.code ?? eras[0]?.code ?? 'E.E.'
  );

  const effectiveEraCode =
    eras.length === 0
      ? eraCode
      : eras.some((e) => e.code === eraCode)
        ? eraCode
        : (eras.find((e) => e.code === 'E.E.')?.code ?? eras[0]!.code);

  const grid = useMemo(
    () => buildGarianMonthGrid(monthIndex, year, calendar),
    [monthIndex, year, calendar]
  );

  const activeConcordanciaOrder =
    selectedConcordanciaOrder !== null &&
    grid.concordanciaDays.some((d) => d.order === selectedConcordanciaOrder)
      ? selectedConcordanciaOrder
      : null;

  const formattedPreviews = useMemo(() => {
    const input =
      activeConcordanciaOrder !== null
        ? {
            eraCode: effectiveEraCode,
            year,
            monthIndex: 13,
            day: activeConcordanciaOrder,
            precision: 'FULL' as const,
          }
        : {
            eraCode: effectiveEraCode,
            year,
            monthIndex: grid.month.index,
            day: selectedDay,
            precision: 'FULL' as const,
          };

    return FORMAT_PREVIEW_LABELS.map((fmt) => ({
      ...fmt,
      formatted: formatWorldDate(input, fmt.key, calendar),
    }));
  }, [
    activeConcordanciaOrder,
    effectiveEraCode,
    year,
    grid.month.index,
    selectedDay,
    calendar,
  ]);

  const handleYearChange = (next: number) => {
    if (!Number.isFinite(next)) return;
    setYear(Math.trunc(next));
  };

  return (
    <section
      aria-label="Calendário Gariano Interativo"
      className="space-y-4 rounded-2xl border border-stone-800 bg-stone-900/70 p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-800 pb-3">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-amber-400 uppercase">
            Calendário do Mundo
          </p>
          <h2 className="text-lg font-bold text-stone-100">{calendar.name}</h2>
          <p className="mt-0.5 text-xs text-stone-400">
            12 meses × 30 dias (semanas de {calendar.weekdays.length} dias) +
            Dias da Concordância fora da semana civil.
          </p>
        </div>

        {/* Regra de Metmor Indicator */}
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            grid.isLongYear
              ? 'border-amber-600/60 bg-amber-950/45 text-amber-200'
              : 'border-stone-700 bg-stone-950 text-stone-300'
          }`}
        >
          <div className="font-bold">
            Regra de Metmor:{' '}
            {grid.isLongYear ? 'Ano Longo (366 dias)' : 'Ano Comum (365 dias)'}
          </div>
          <div className="mt-0.5 text-[11px] text-stone-400">
            Divisível por {calendar.leapRule.divisibleBy}, exceto por{' '}
            {calendar.leapRule.exceptDivisibleBy} · {grid.daysInYear} dias em{' '}
            {year} {effectiveEraCode}
          </div>
        </div>
      </div>

      {/* Controls: Era, Year, Month */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-3">
          <label
            htmlFor="garian-era-select"
            className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
          >
            Era
          </label>
          {eras.length > 0 ? (
            <select
              id="garian-era-select"
              value={effectiveEraCode}
              onChange={(e) => setEraCode(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 focus:border-amber-500 focus:outline-none"
            >
              {eras.map((era) => (
                <option key={era.id} value={era.code}>
                  {era.code} — {era.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="garian-era-select"
              type="text"
              value={effectiveEraCode}
              onChange={(e) => setEraCode(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 focus:border-amber-500 focus:outline-none"
            />
          )}
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor="garian-year-input"
            className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
          >
            Ano
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleYearChange(year - 1)}
              aria-label="Ano anterior"
              className="rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-2 text-xs font-bold text-stone-300 hover:border-amber-500 hover:text-amber-200"
            >
              −
            </button>
            <input
              id="garian-year-input"
              type="number"
              value={year}
              onChange={(e) => handleYearChange(Number(e.target.value))}
              className="w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-center font-mono text-xs text-stone-100 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleYearChange(year + 1)}
              aria-label="Próximo ano"
              className="rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-2 text-xs font-bold text-stone-300 hover:border-amber-500 hover:text-amber-200"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => handleYearChange(84)}
              title="Exemplo de ano longo (366 dias)"
              className="rounded-lg border border-stone-700 bg-stone-950 px-2 py-2 text-[11px] text-stone-300 hover:border-amber-500"
            >
              84
            </button>
            <button
              type="button"
              onClick={() => handleYearChange(128)}
              title="Exceção de Metmor (365 dias)"
              className="rounded-lg border border-stone-700 bg-stone-950 px-2 py-2 text-[11px] text-stone-300 hover:border-amber-500"
            >
              128
            </button>
          </div>
        </div>

        <div className="sm:col-span-5">
          <label
            htmlFor="garian-month-select"
            className="block text-[11px] font-semibold tracking-wider text-stone-400 uppercase"
          >
            Mês ({grid.month.season})
          </label>
          <select
            id="garian-month-select"
            value={grid.month.index}
            onChange={(e) => {
              setMonthIndex(Number(e.target.value));
              setSelectedConcordanciaOrder(null);
            }}
            className="mt-1 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 focus:border-amber-500 focus:outline-none"
          >
            {calendar.months.map((m) => (
              <option key={m.index} value={m.index}>
                {String(m.index).padStart(2, '0')} · {m.name} ({m.season})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 6-day week grid */}
      <div className="overflow-x-auto rounded-xl border border-stone-800 bg-stone-950/75">
        <table className="w-full border-collapse text-center text-xs">
          <thead>
            <tr className="border-b border-stone-800 bg-stone-900/80 text-[11px] font-bold tracking-wider text-amber-300 uppercase">
              {grid.weekdays.map((weekday) => (
                <th key={weekday} className="px-2 py-2">
                  {weekday}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.weeks.map((week, rowIdx) => (
              <tr
                key={rowIdx}
                className="border-b border-stone-800/60 last:border-b-0"
              >
                {week.map((cell) => {
                  const isSelected =
                    activeConcordanciaOrder === null &&
                    selectedDay === cell.day;
                  return (
                    <td key={cell.day} className="p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDay(cell.day);
                          setSelectedConcordanciaOrder(null);
                        }}
                        className={`flex w-full flex-col items-center justify-center rounded-lg py-2 transition ${
                          isSelected
                            ? 'bg-amber-500 font-bold text-stone-950 shadow-sm'
                            : 'text-stone-200 hover:bg-stone-800/80'
                        }`}
                      >
                        <span className="text-sm leading-none">{cell.day}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Dias da Concordância */}
      <div className="space-y-2 rounded-xl border border-stone-800 bg-stone-950/75 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-wider text-amber-300 uppercase">
            Dias da Concordância ({grid.concordanciaDays.length} dias após
            Degelo)
          </span>
          <span className="text-[11px] text-stone-400">
            Fora da semana civil de 6 dias
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {grid.concordanciaDays.map((entry) => {
            const isSelected = activeConcordanciaOrder === entry.order;
            return (
              <button
                key={entry.order}
                type="button"
                onClick={() => setSelectedConcordanciaOrder(entry.order)}
                className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500 font-bold text-stone-950'
                    : entry.leapOnly
                      ? 'border-amber-700/60 bg-amber-950/40 text-amber-200 hover:border-amber-500'
                      : 'border-stone-700 bg-stone-900 text-stone-200 hover:border-stone-500'
                }`}
              >
                <div>
                  {entry.order}. {entry.name}
                  {entry.leapOnly ? ' ★' : ''}
                </div>
                <div
                  className={`text-[10px] ${
                    isSelected ? 'text-stone-900' : 'text-stone-400'
                  }`}
                >
                  {entry.theme}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Date Formatter Preview */}
      <div className="space-y-2 rounded-xl border border-stone-800 bg-stone-950/75 p-3">
        <div className="text-[11px] font-bold tracking-wider text-stone-400 uppercase">
          Formatador de Data Selecionada
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {formattedPreviews.map((item) => (
            <div
              key={item.key}
              className="rounded-lg border border-stone-800/90 bg-stone-900/70 px-3 py-2"
            >
              <div className="text-[10px] font-semibold tracking-wider text-stone-400 uppercase">
                {item.label} ({item.key})
              </div>
              <div className="mt-0.5 text-xs font-semibold text-amber-200">
                {item.formatted}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
