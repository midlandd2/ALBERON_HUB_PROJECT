'use client';

import type { FactionPalette } from '@/lib/atlas/helpers';
import { getFactionColorHex } from '@/lib/atlas/helpers';
import type { AtlasRegionRecord, EntitySummaryOption } from '@/lib/atlas/types';

export type MapInteractionMode =
  | 'view'
  | 'place'
  | 'draw_polygon'
  | 'draw_route'
  | 'edit_region';

interface MapDrawControlsProps {
  mode: MapInteractionMode;
  regions: AtlasRegionRecord[];
  selectedRegionId: string | null;
  editingRegionId: string | null;
  draftPoints: Array<[number, number]>;
  draftLabel: string;
  draftColorKey: string;
  draftEntityId: string;
  entities: EntitySummaryOption[];
  factionPalette: FactionPalette;
  savingRegion: boolean;
  onSetMode: (mode: MapInteractionMode) => void;
  onChangeDraftLabel: (value: string) => void;
  onChangeDraftColorKey: (value: string) => void;
  onChangeDraftEntityId: (value: string) => void;
  onUndoDraftPoint: () => void;
  onClearDraft: () => void;
  onSaveDraftRegion: () => void;
  onStartEditRegion: (region: AtlasRegionRecord) => void;
  onStopEditRegion: () => void;
  onSaveRegionMeta: () => void;
  onDeleteRegion: (regionId: string) => void;
}

export function MapDrawControls({
  mode,
  regions,
  selectedRegionId,
  editingRegionId,
  draftPoints,
  draftLabel,
  draftColorKey,
  draftEntityId,
  entities,
  factionPalette,
  savingRegion,
  onSetMode,
  onChangeDraftLabel,
  onChangeDraftColorKey,
  onChangeDraftEntityId,
  onUndoDraftPoint,
  onClearDraft,
  onSaveDraftRegion,
  onStartEditRegion,
  onStopEditRegion,
  onSaveRegionMeta,
  onDeleteRegion,
}: MapDrawControlsProps) {
  const isDrawing = mode === 'draw_polygon' || mode === 'draw_route';
  const isEditing = mode === 'edit_region' && editingRegionId !== null;
  const minPoints = mode === 'draw_polygon' ? 3 : 2;
  const paletteEntries = Object.entries(factionPalette);

  const linkableEntities = entities.filter((e) =>
    ['region', 'faction', 'settlement'].includes(e.type)
  );

  const editingRegion = editingRegionId
    ? regions.find((r) => r.id === editingRegionId) ?? null
    : null;

  return (
    <section
      aria-label="Desenho e Edição de Regiões e Rotas"
      className="rounded-xl border border-stone-800 bg-stone-900/90 p-3 shadow-lg"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
          Regiões &amp; Rotas
        </h3>
        <span className="rounded-full bg-stone-800 px-2 py-0.5 text-xs font-semibold text-stone-300">
          {regions.length}
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onSetMode('view')}
          className={`rounded-md px-2 py-1.5 text-xs font-medium transition ${
            mode === 'view' || mode === 'place'
              ? 'bg-amber-600 text-stone-950 font-semibold'
              : 'border border-stone-700 bg-stone-950/60 text-stone-300 hover:border-stone-600'
          }`}
        >
          Navegar
        </button>
        <button
          type="button"
          onClick={() => onSetMode('draw_polygon')}
          className={`rounded-md px-2 py-1.5 text-xs font-medium transition ${
            mode === 'draw_polygon'
              ? 'bg-amber-600 text-stone-950 font-semibold'
              : 'border border-stone-700 bg-stone-950/60 text-stone-300 hover:border-stone-600'
          }`}
        >
          + Polígono
        </button>
        <button
          type="button"
          onClick={() => onSetMode('draw_route')}
          className={`rounded-md px-2 py-1.5 text-xs font-medium transition ${
            mode === 'draw_route'
              ? 'bg-amber-600 text-stone-950 font-semibold'
              : 'border border-stone-700 bg-stone-950/60 text-stone-300 hover:border-stone-600'
          }`}
        >
          + Rota
        </button>
      </div>

      {(isDrawing || isEditing) && (
        <div className="mt-3 space-y-2.5 rounded-lg border border-amber-800/40 bg-stone-950/70 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-amber-200">
              {mode === 'draw_polygon'
                ? 'Novo Polígono de Região'
                : mode === 'draw_route'
                  ? 'Nova Rota / Estrada'
                  : `Editando: ${editingRegion?.label || 'Forma'}`}
            </span>
            {isDrawing && (
              <span className="text-stone-400">
                {draftPoints.length} pts (mín. {minPoints})
              </span>
            )}
          </div>

          {isDrawing && (
            <p className="text-[11px] text-stone-400">
              Clique no mapa para adicionar vértices em ordem.
            </p>
          )}
          {isEditing && (
            <p className="text-[11px] text-stone-400">
              Arraste os vértices brancos, clique no &quot;+&quot; para inserir ponto ou clique no vértice para remover.
            </p>
          )}

          <div className="space-y-2">
            <div>
              <label className="mb-1 block text-[11px] text-stone-400">
                Rótulo
              </label>
              <input
                type="text"
                value={draftLabel}
                onChange={(e) => onChangeDraftLabel(e.target.value)}
                placeholder={
                  mode === 'draw_route'
                    ? 'Ex: Estrada Real para Stonehaven'
                    : 'Ex: Fronteira de Blackwood'
                }
                className="w-full rounded-md border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-100 placeholder-stone-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-stone-400">
                  Cor / Facção
                </label>
                <select
                  value={draftColorKey}
                  onChange={(e) => onChangeDraftColorKey(e.target.value)}
                  className="w-full rounded-md border border-stone-700 bg-stone-900 px-2 py-1.5 text-xs text-stone-100 focus:border-amber-500 focus:outline-none"
                >
                  {paletteEntries.map(([key, entry]) => (
                    <option key={key} value={key}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-stone-400">
                  Entidade vinculada
                </label>
                <select
                  value={draftEntityId}
                  onChange={(e) => onChangeDraftEntityId(e.target.value)}
                  className="w-full rounded-md border border-stone-700 bg-stone-900 px-2 py-1.5 text-xs text-stone-100 focus:border-amber-500 focus:outline-none"
                >
                  <option value="">Sem vínculo</option>
                  {linkableEntities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {isDrawing ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={onUndoDraftPoint}
                disabled={draftPoints.length === 0 || savingRegion}
                className="rounded border border-stone-700 bg-stone-800 px-2 py-1 text-xs text-stone-200 hover:bg-stone-700 disabled:opacity-40"
              >
                Desfazer
              </button>
              <button
                type="button"
                onClick={onClearDraft}
                disabled={draftPoints.length === 0 || savingRegion}
                className="rounded border border-stone-700 bg-stone-800 px-2 py-1 text-xs text-stone-200 hover:bg-stone-700 disabled:opacity-40"
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={onSaveDraftRegion}
                disabled={draftPoints.length < minPoints || savingRegion}
                className="ml-auto rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {savingRegion ? 'Salvando...' : 'Salvar Forma'}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={onSaveRegionMeta}
                disabled={savingRegion}
                className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                {savingRegion ? 'Salvando...' : 'Salvar Metadados'}
              </button>
              <button
                type="button"
                onClick={onStopEditRegion}
                disabled={savingRegion}
                className="ml-auto rounded border border-stone-700 bg-stone-800 px-2.5 py-1 text-xs text-stone-200 hover:bg-stone-700"
              >
                Concluir
              </button>
            </div>
          )}
        </div>
      )}

      {regions.length > 0 && (
        <ul className="mt-2.5 max-h-44 space-y-1.5 overflow-y-auto pr-1">
          {regions.map((region) => {
            const isEditingThis = editingRegionId === region.id;
            const isSelected = selectedRegionId === region.id;
            const hex = getFactionColorHex(
              region.resolvedColorKey,
              factionPalette
            );

            return (
              <li
                key={region.id}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                  isEditingThis || isSelected
                    ? 'border-amber-600/70 bg-stone-800/90'
                    : 'border-stone-800 bg-stone-950/60'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/30"
                    style={{ backgroundColor: hex }}
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-stone-100">
                      {region.label || region.entityName || 'Sem rótulo'}
                    </div>
                    <div className="text-[10px] text-stone-400">
                      {region.geometryType === 'polygon' ? 'Polígono' : 'Rota'} •{' '}
                      {region.points.length} pts
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={savingRegion}
                    onClick={() =>
                      isEditingThis
                        ? onStopEditRegion()
                        : onStartEditRegion(region)
                    }
                    className="rounded border border-stone-700 bg-stone-800 px-2 py-0.5 text-[11px] text-stone-200 hover:bg-stone-700"
                  >
                    {isEditingThis ? 'Fechar' : 'Editar'}
                  </button>
                  <button
                    type="button"
                    disabled={savingRegion}
                    onClick={() => onDeleteRegion(region.id)}
                    className="rounded border border-red-900/60 bg-red-950/50 px-2 py-0.5 text-[11px] text-red-300 hover:bg-red-900/60"
                  >
                    Excluir
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
