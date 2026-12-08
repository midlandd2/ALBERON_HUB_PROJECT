'use client';

import type { FactionPalette } from '@/lib/atlas/helpers';
import { getFactionColorHex } from '@/lib/atlas/helpers';
import type { AtlasCheckpoint } from '@/lib/atlas/types';

interface TimeSliderBarProps {
  checkpoints: AtlasCheckpoint[];
  activeCheckpoint: AtlasCheckpoint | null;
  factionPalette: FactionPalette;
  loading?: boolean;
  onSelectCheckpoint: (checkpoint: AtlasCheckpoint) => void;
}

export function TimeSliderBar({
  checkpoints,
  activeCheckpoint,
  factionPalette,
  loading = false,
  onSelectCheckpoint,
}: TimeSliderBarProps) {
  const activeIndex = activeCheckpoint
    ? Math.max(
        0,
        checkpoints.findIndex(
          (cp) =>
            cp.id === activeCheckpoint.id ||
            (cp.eraId === activeCheckpoint.eraId &&
              cp.year === activeCheckpoint.year &&
              cp.sequenceOrder === activeCheckpoint.sequenceOrder)
        )
      )
    : Math.max(0, checkpoints.length - 1);

  const current = checkpoints[activeIndex] ?? activeCheckpoint;
  const paletteEntries = Object.entries(factionPalette);

  const handleStep = (delta: number) => {
    if (checkpoints.length === 0) return;
    const nextIdx = Math.min(
      checkpoints.length - 1,
      Math.max(0, activeIndex + delta)
    );
    const nextCp = checkpoints[nextIdx];
    if (nextCp) {
      onSelectCheckpoint(nextCp);
    }
  };

  return (
    <section
      aria-label="Linha do Tempo Política do Atlas"
      className="rounded-xl border border-amber-900/40 bg-stone-900/90 px-4 py-3 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="rounded bg-amber-950/80 px-2 py-0.5 text-xs font-semibold tracking-wide text-amber-300 uppercase">
            Marco Temporal
          </span>
          <h2 className="text-sm font-semibold text-stone-100">
            {current ? current.label : 'Nenhum marco temporal cadastrado'}
          </h2>
          {loading && (
            <span className="text-xs text-amber-300/80 animate-pulse">
              Atualizando alinhamentos...
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-300">
          {paletteEntries.map(([key, entry]) => (
            <div key={key} className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-white/30"
                style={{ backgroundColor: getFactionColorHex(key, factionPalette) }}
              />
              <span>{entry.label}</span>
            </div>
          ))}
        </div>
      </div>

      {checkpoints.length > 0 && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleStep(-1)}
              disabled={activeIndex <= 0 || loading}
              className="rounded-md border border-stone-700 bg-stone-800 px-2.5 py-1 text-xs font-medium text-stone-200 transition hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Marco anterior"
            >
              ◀ Anterior
            </button>

            <input
              type="range"
              min={0}
              max={Math.max(0, checkpoints.length - 1)}
              step={1}
              value={activeIndex}
              disabled={checkpoints.length <= 1 || loading}
              onChange={(e) => {
                const idx = Number(e.target.value);
                const next = checkpoints[idx];
                if (next) {
                  onSelectCheckpoint(next);
                }
              }}
              aria-label="Selecionar marco temporal"
              className="h-2 flex-1 cursor-pointer accent-amber-500"
            />

            <button
              type="button"
              onClick={() => handleStep(1)}
              disabled={activeIndex >= checkpoints.length - 1 || loading}
              className="rounded-md border border-stone-700 bg-stone-800 px-2.5 py-1 text-xs font-medium text-stone-200 transition hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Próximo marco"
            >
              Próximo ▶
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {checkpoints.map((cp, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => onSelectCheckpoint(cp)}
                  disabled={loading}
                  className={`rounded-md px-2.5 py-1 text-xs transition ${
                    isSelected
                      ? 'bg-amber-600 font-semibold text-stone-950 shadow'
                      : 'border border-stone-800 bg-stone-950/60 text-stone-300 hover:border-amber-700/60 hover:text-amber-200'
                  }`}
                >
                  {cp.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
