'use client';

import type { FactionPalette } from '@/lib/atlas/helpers';
import { getFactionColorHex } from '@/lib/atlas/helpers';
import type { AtlasMarkerRecord } from '@/lib/atlas/types';

interface UnplacedTrayProps {
  markers: AtlasMarkerRecord[];
  placingMarkerId: string | null;
  selectedEntityId: string | null;
  factionPalette: FactionPalette;
  savingMarkerId: string | null;
  onStartPlace: (markerId: string | null) => void;
  onSelectEntity: (entityId: string) => void;
}

export function UnplacedTray({
  markers,
  placingMarkerId,
  selectedEntityId,
  factionPalette,
  savingMarkerId,
  onStartPlace,
  onSelectEntity,
}: UnplacedTrayProps) {
  return (
    <section
      aria-label="Posicionar no Mapa"
      className="rounded-xl border border-stone-800 bg-stone-900/90 p-3 shadow-lg"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
          Posicionar no Mapa
        </h3>
        <span className="rounded-full bg-stone-800 px-2 py-0.5 text-xs font-semibold text-stone-300">
          {markers.length}
        </span>
      </div>

      {placingMarkerId && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-500/50 bg-amber-950/40 px-2.5 py-2 text-xs text-amber-200">
          <span>Clique no mapa para posicionar (Esc cancela)</span>
          <button
            type="button"
            onClick={() => onStartPlace(null)}
            className="rounded bg-stone-800 px-2 py-0.5 text-xs font-medium text-stone-200 hover:bg-stone-700"
          >
            Cancelar
          </button>
        </div>
      )}

      {markers.length === 0 ? (
        <p className="mt-2 text-xs text-stone-400">
          Todos os locais deste mapa já estão posicionados.
        </p>
      ) : (
        <ul className="mt-2.5 max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {markers.map((marker) => {
            const isPlacing = placingMarkerId === marker.id;
            const isSelected = selectedEntityId === marker.entityId;
            const isSaving = savingMarkerId === marker.id;
            const colorHex = getFactionColorHex(
              marker.resolvedAlignmentColorKey,
              factionPalette
            );

            return (
              <li
                key={marker.id}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                  isPlacing
                    ? 'border-amber-500 bg-amber-950/35'
                    : isSelected
                      ? 'border-amber-700/70 bg-stone-800/90'
                      : 'border-stone-800 bg-stone-950/60 hover:border-stone-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectEntity(marker.entityId)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/30"
                    style={{ backgroundColor: colorHex }}
                  />
                  <span className="truncate font-medium text-stone-100">
                    {marker.entityName}
                  </span>
                  {marker.isSecret && (
                    <span
                      title="Segredo de Campanha"
                      className="shrink-0 rounded bg-purple-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200"
                    >
                      Segredo
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onStartPlace(isPlacing ? null : marker.id)}
                  className={`shrink-0 rounded px-2 py-1 text-[11px] font-semibold transition ${
                    isPlacing
                      ? 'bg-amber-500 text-stone-950'
                      : 'border border-amber-700/50 bg-amber-950/50 text-amber-200 hover:bg-amber-900/60'
                  } disabled:opacity-50`}
                >
                  {isSaving ? 'Salvando...' : isPlacing ? 'Ativo' : 'Posicionar'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
