'use client';

import { useEffect, useState } from 'react';
import { CANON_STATUS_META, isValidCanonStatus } from '@/lib/canon/protocol';
import type { FactionPalette } from '@/lib/atlas/helpers';
import {
  getContainmentChildEntityId,
  getFactionColorHex,
} from '@/lib/atlas/helpers';
import type {
  AtlasMapRecord,
  AtlasMarkerRecord,
  EntityDetailPayload,
} from '@/lib/atlas/types';

interface RegionSidePanelProps {
  worldSlug: string;
  selectedEntityId: string | null;
  activeMap: AtlasMapRecord | null;
  allMaps: AtlasMapRecord[];
  allMarkers: AtlasMarkerRecord[];
  factionPalette: FactionPalette;
  savingMarkerId: string | null;
  onSelectEntity: (entityId: string) => void;
  onSelectMap: (mapId: string) => void;
  onStartPlaceMarker: (markerId: string) => void;
  onUnplaceMarker: (markerId: string) => void;
  onGeneratedChildMap: (map: AtlasMapRecord) => void;
}

export function RegionSidePanel({
  worldSlug,
  selectedEntityId,
  activeMap,
  allMaps,
  allMarkers,
  factionPalette,
  savingMarkerId,
  onSelectEntity,
  onSelectMap,
  onStartPlaceMarker,
  onUnplaceMarker,
  onGeneratedChildMap,
}: RegionSidePanelProps) {
  const [detail, setDetail] = useState<EntityDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatingKind, setGeneratingKind] = useState<
    'region' | 'city_panorama' | null
  >(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  useEffect(() => {
    setDetail(null);
    setError(null);
    setGenerateError(null);

    if (!selectedEntityId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetch(
      `/api/worlds/${encodeURIComponent(worldSlug)}/entities/${encodeURIComponent(
        selectedEntityId
      )}`
    )
      .then(async (res) => {
        if (!res.ok) {
          const payload = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(payload.error || `Erro ${res.status}`);
        }
        return res.json() as Promise<EntityDetailPayload>;
      })
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [worldSlug, selectedEntityId]);

  const activeMarker =
    selectedEntityId && activeMap
      ? allMarkers.find(
          (m) => m.entityId === selectedEntityId && m.mapId === activeMap.id
        ) ?? null
      : null;

  const childMaps = selectedEntityId
    ? allMaps.filter((m) => m.regionEntityId === selectedEntityId)
    : [];

  const handleGenerateVisual = async (kind: 'region' | 'city_panorama') => {
    if (!selectedEntityId) return;
    setGeneratingKind(kind);
    setGenerateError(null);
    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/maps/generate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            entityId: selectedEntityId,
            kind,
            parentMapId: activeMap?.id,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        map?: AtlasMapRecord;
        error?: string;
      };
      if (!res.ok || !data.map) {
        throw new Error(data.error || `Erro ${res.status} ao gerar arte`);
      }
      onGeneratedChildMap(data.map);
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : String(err));
    } finally {
      setGeneratingKind(null);
    }
  };

  if (!selectedEntityId) {
    return (
      <aside
        aria-label="Painel de Detalhes da Região"
        className="rounded-xl border border-stone-800 bg-stone-900/90 p-4 text-sm text-stone-400 shadow-lg"
      >
        <h3 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
          Detalhes do Local / Região
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-stone-400">
          Clique em um marcador, região no mapa ou item da bandeja para
          inspecionar o cânone, assentamentos vinculados, sub-mapas e gerar arte
          regional sob demanda.
        </p>
      </aside>
    );
  }

  const entity = detail?.entity;
  const canonMeta =
    entity && isValidCanonStatus(entity.canonStatus)
      ? CANON_STATUS_META[entity.canonStatus]
      : null;

  const childSettlements =
    detail?.relations
      .map((rel) => {
        if (!selectedEntityId) return null;
        const childId = getContainmentChildEntityId(rel, selectedEntityId);
        if (!childId) return null;
        const isFromChild = childId === rel.fromEntityId;
        const childType = isFromChild ? rel.fromEntityType : rel.toEntityType;
        const childName = isFromChild ? rel.fromEntityName : rel.toEntityName;
        if (childType !== 'settlement' && childType !== 'region') {
          return null;
        }
        return {
          id: rel.id,
          childEntityId: childId,
          childEntityName: childName,
          relationType: rel.relationType,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null) ?? [];

  return (
    <aside
      aria-label="Painel de Detalhes da Região"
      className="space-y-3 rounded-xl border border-stone-800 bg-stone-900/90 p-4 shadow-lg"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold tracking-wider text-amber-300/90 uppercase">
            {entity?.type ?? activeMarker?.entityType ?? 'entidade'}
          </span>
          <h3 className="text-base font-bold text-stone-100">
            {entity?.name ?? activeMarker?.entityName ?? 'Carregando...'}
          </h3>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {canonMeta && (
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-bold text-stone-950"
              style={{ backgroundColor: canonMeta.badgeColor }}
              title={canonMeta.description}
            >
              {canonMeta.key}
            </span>
          )}
          {(entity?.isSecret || activeMarker?.isSecret) && (
            <span className="rounded-full border border-purple-500/40 bg-purple-950/80 px-2 py-0.5 text-[11px] font-semibold text-purple-200">
              Segredo de Campanha
            </span>
          )}
        </div>
      </div>

      {loading && (
        <p className="text-xs text-stone-400 animate-pulse">
          Carregando detalhes canônicos...
        </p>
      )}
      {error && (
        <p className="rounded border border-red-900/60 bg-red-950/40 px-2.5 py-1.5 text-xs text-red-300">
          {error}
        </p>
      )}

      {activeMarker && (
        <div className="rounded-lg border border-stone-800 bg-stone-950/70 p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full border border-white/30"
                style={{
                  backgroundColor: getFactionColorHex(
                    activeMarker.resolvedAlignmentColorKey,
                    factionPalette
                  ),
                }}
              />
              <span className="text-stone-200">
                {activeMarker.resolvedStatusLabel ||
                  activeMarker.resolvedFactionName ||
                  'Sem estado político'}
              </span>
            </div>

            {activeMarker.placementStatus === 'PLACED' ? (
              <button
                type="button"
                disabled={savingMarkerId === activeMarker.id}
                onClick={() => onUnplaceMarker(activeMarker.id)}
                className="rounded border border-stone-700 bg-stone-800 px-2 py-1 text-[11px] text-stone-200 hover:bg-stone-700 disabled:opacity-40"
              >
                {savingMarkerId === activeMarker.id
                  ? 'Removendo...'
                  : 'Remover do mapa'}
              </button>
            ) : (
              <button
                type="button"
                disabled={savingMarkerId === activeMarker.id}
                onClick={() => onStartPlaceMarker(activeMarker.id)}
                className="rounded bg-amber-600 px-2 py-1 text-[11px] font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-40"
              >
                Posicionar no mapa
              </button>
            )}
          </div>
        </div>
      )}

      {entity?.summary && (
        <p className="text-xs leading-relaxed text-stone-300">{entity.summary}</p>
      )}

      {entity?.hubNotesMd && (
        <div className="rounded-lg border border-stone-800 bg-stone-950/60 p-2.5">
          <div className="mb-1 text-[11px] font-semibold text-amber-300/90 uppercase">
            Registros do Hub
          </div>
          <p className="whitespace-pre-wrap text-xs text-stone-300">
            {entity.hubNotesMd}
          </p>
        </div>
      )}

      {childSettlements.length > 0 && (
        <div>
          <h4 className="mb-1.5 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
            Assentamentos &amp; Sub-regiões ({childSettlements.length})
          </h4>
          <ul className="space-y-1">
            {childSettlements.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectEntity(item.childEntityId)}
                  className="flex w-full items-center justify-between rounded-md border border-stone-800 bg-stone-950/60 px-2.5 py-1.5 text-left text-xs text-stone-200 transition hover:border-amber-700/60 hover:text-amber-200"
                >
                  <span>{item.childEntityName}</span>
                  <span className="text-[10px] text-stone-400">
                    {item.relationType}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {childMaps.length > 0 && (
        <div>
          <h4 className="mb-1.5 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
            Mapas &amp; Panoramas Vinculados
          </h4>
          <div className="space-y-1">
            {childMaps.map((childMap) => {
              const isViewing = activeMap?.id === childMap.id;
              return (
                <button
                  key={childMap.id}
                  type="button"
                  onClick={() => onSelectMap(childMap.id)}
                  className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition ${
                    isViewing
                      ? 'border-amber-500 bg-amber-950/40 text-amber-200'
                      : 'border-stone-800 bg-stone-950/60 text-stone-200 hover:border-amber-700/60'
                  }`}
                >
                  <span className="truncate">{childMap.title}</span>
                  <span className="ml-2 shrink-0 text-[10px] text-stone-400">
                    {childMap.kind === 'city_panorama' ? 'Panorama' : 'Região'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="border-t border-stone-800 pt-3">
        <div className="mb-2 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
          Arte Cartográfica Sob Demanda (Cânone)
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={generatingKind !== null}
            onClick={() => void handleGenerateVisual('region')}
            className="rounded-lg border border-amber-700/60 bg-amber-950/50 px-2.5 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-900/60 disabled:opacity-50"
          >
            {generatingKind === 'region'
              ? 'Gerando...'
              : 'Gerar Arte da Região'}
          </button>
          <button
            type="button"
            disabled={generatingKind !== null}
            onClick={() => void handleGenerateVisual('city_panorama')}
            className="rounded-lg border border-stone-700 bg-stone-800 px-2.5 py-2 text-xs font-semibold text-stone-200 transition hover:bg-stone-700 disabled:opacity-50"
          >
            {generatingKind === 'city_panorama'
              ? 'Gerando...'
              : 'Gerar Panorama'}
          </button>
        </div>
        {generateError && (
          <p className="mt-2 rounded border border-red-900/60 bg-red-950/40 px-2 py-1 text-[11px] text-red-300">
            {generateError}
          </p>
        )}
      </div>
    </aside>
  );
}
