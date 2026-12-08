'use client';

import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AtlasCheckpoint,
  AtlasMapRecord,
  AtlasPayload,
  AtlasRegionRecord,
  EntitySummaryOption,
} from '@/lib/atlas/types';
import { DEFAULT_ATLAS_FACTION_PALETTE } from '@/lib/atlas/helpers';
import { MapDrawControls, type MapInteractionMode } from './MapDrawControls';
import { RegionSidePanel } from './RegionSidePanel';
import { TimeSliderBar } from './TimeSliderBar';
import { UnplacedTray } from './UnplacedTray';

const HybridMapCanvas = dynamic(() => import('./HybridMapCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[540px] items-center justify-center rounded-xl border border-amber-900/30 bg-stone-950/70 text-sm text-amber-200/70">
      Carregando mapa interativo de Alberon...
    </div>
  ),
});

interface AtlasClientProps {
  worldSlug: string;
}

export function AtlasClient({ worldSlug }: AtlasClientProps) {
  const searchParams = useSearchParams();
  const requestedMapId = searchParams.get('mapId');
  const requestedEntityId = searchParams.get('entityId');

  const [atlas, setAtlas] = useState<AtlasPayload | null>(null);
  const [entities, setEntities] = useState<EntitySummaryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkpointLoading, setCheckpointLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  const [activeMapId, setActiveMapId] = useState<string | null>(null);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);

  const [mode, setMode] = useState<MapInteractionMode>('view');
  const [placingMarkerId, setPlacingMarkerId] = useState<string | null>(null);
  const [savingMarkerId, setSavingMarkerId] = useState<string | null>(null);

  const [editingRegionId, setEditingRegionId] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftColorKey, setDraftColorKey] = useState('neutro');
  const [draftEntityId, setDraftEntityId] = useState('');
  const [savingRegion, setSavingRegion] = useState(false);

  const activeCheckpointRef = useRef<AtlasCheckpoint | null>(null);
  const hasLoadedRef = useRef(false);
  const atlasRequestSeqRef = useRef(0);
  const lastAppliedDeepLinkRef = useRef<string | null>(null);

  const buildAtlasUrl = useCallback(
    (checkpoint?: AtlasCheckpoint | null) => {
      const base = `/api/worlds/${encodeURIComponent(worldSlug)}/atlas`;
      if (!checkpoint) return base;
      const params = new URLSearchParams();
      params.set('eraId', checkpoint.eraId);
      if (checkpoint.year !== null) {
        params.set('year', String(checkpoint.year));
      }
      params.set('sequence', String(checkpoint.sequenceOrder));
      return `${base}?${params.toString()}`;
    },
    [worldSlug]
  );

  const fetchAtlas = useCallback(
    async (checkpoint?: AtlasCheckpoint | null, isCheckpointScrub = false) => {
      const requestSeq = ++atlasRequestSeqRef.current;
      if (isCheckpointScrub || hasLoadedRef.current) {
        setCheckpointLoading(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetch(buildAtlasUrl(checkpoint));
        if (requestSeq !== atlasRequestSeqRef.current) {
          return;
        }
        if (res.status === 401 || res.status === 403) {
          setAuthRequired(true);
          const payload = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(payload.error || 'Autenticação necessária');
        }
        if (!res.ok) {
          const payload = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(payload.error || `Erro ${res.status} ao carregar Atlas`);
        }

        const data = (await res.json()) as AtlasPayload;
        if (requestSeq !== atlasRequestSeqRef.current) {
          return;
        }
        hasLoadedRef.current = true;
        setAuthRequired(false);
        setAtlas(data);
        activeCheckpointRef.current = data.activeCheckpoint;

        setActiveMapId((prev) => {
          if (
            requestedMapId &&
            data.maps.some((m) => m.id === requestedMapId)
          ) {
            return requestedMapId;
          }
          if (prev && data.maps.some((m) => m.id === prev)) {
            return prev;
          }
          const rootContinent = data.maps.find((m) => m.kind === 'continent');
          return rootContinent?.id ?? data.maps[0]?.id ?? null;
        });
      } catch (err) {
        if (requestSeq === atlasRequestSeqRef.current) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (requestSeq === atlasRequestSeqRef.current) {
          setLoading(false);
          setCheckpointLoading(false);
        }
      }
    },
    [buildAtlasUrl]
  );

  const fetchEntityOptions = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/entities`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        entities?: EntitySummaryOption[];
      };
      if (Array.isArray(data.entities)) {
        setEntities(data.entities);
      }
    } catch {
      // Non-fatal: draw controls still allow unlinked labels.
    }
  }, [worldSlug]);

  useEffect(() => {
    hasLoadedRef.current = false;
    activeCheckpointRef.current = null;
    lastAppliedDeepLinkRef.current = null;
    setActiveMapId(null);
    setSelectedEntityId(null);
    setSelectedRegionId(null);
    void fetchAtlas(null, false);
    void fetchEntityOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldSlug]);

  useEffect(() => {
    if (!atlas) return;
    if (!requestedMapId && !requestedEntityId) return;
    const deepLinkKey = `${worldSlug}::${requestedMapId ?? ''}::${requestedEntityId ?? ''}`;
    if (lastAppliedDeepLinkRef.current === deepLinkKey) return;
    lastAppliedDeepLinkRef.current = deepLinkKey;

    if (requestedMapId && atlas.maps.some((m) => m.id === requestedMapId)) {
      setActiveMapId(requestedMapId);
    }
    if (requestedEntityId) {
      setSelectedEntityId(requestedEntityId);
    }
  }, [atlas, worldSlug, requestedMapId, requestedEntityId]);

  useEffect(() => {
    const handleAtlasRefresh = () => {
      void fetchAtlas(activeCheckpointRef.current, true);
      void fetchEntityOptions();
    };
    window.addEventListener('alberon:atlas-refresh', handleAtlasRefresh);
    return () => {
      window.removeEventListener('alberon:atlas-refresh', handleAtlasRefresh);
    };
  }, [fetchAtlas, fetchEntityOptions]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPlacingMarkerId(null);
        setEditingRegionId(null);
        setDraftPoints([]);
        setMode('view');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const maps = atlas?.maps ?? [];
  const activeMap = useMemo(
    () => maps.find((m) => m.id === activeMapId) ?? maps[0] ?? null,
    [maps, activeMapId]
  );

  const markersOnActiveMap = useMemo(
    () =>
      (atlas?.markers ?? []).filter(
        (m) => !activeMap || m.mapId === activeMap.id
      ),
    [atlas, activeMap]
  );

  const unplacedOnActiveMap = useMemo(
    () =>
      markersOnActiveMap.filter((m) => m.placementStatus === 'UNPLACED'),
    [markersOnActiveMap]
  );

  const regionsOnActiveMap = useMemo(
    () =>
      (atlas?.regions ?? []).filter(
        (r) => !activeMap || r.mapId === activeMap.id
      ),
    [atlas, activeMap]
  );

  const placingMarker = useMemo(
    () =>
      placingMarkerId
        ? (atlas?.markers ?? []).find((m) => m.id === placingMarkerId) ?? null
        : null,
    [atlas, placingMarkerId]
  );

  const editingRegion = useMemo(
    () =>
      editingRegionId
        ? regionsOnActiveMap.find((r) => r.id === editingRegionId) ?? null
        : null,
    [regionsOnActiveMap, editingRegionId]
  );

  const patchMarkerPosition = async (
    markerId: string,
    placementStatus: 'PLACED' | 'UNPLACED',
    xNorm: number | null,
    yNorm: number | null
  ) => {
    setSavingMarkerId(markerId);
    setError(null);
    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/markers`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            markerId,
            xNorm,
            yNorm,
            placementStatus,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Erro ${res.status} ao atualizar pino`);
      }

      setAtlas((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          markers: prev.markers.map((m) =>
            m.id === markerId
              ? { ...m, placementStatus, xNorm, yNorm }
              : m
          ),
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      await fetchAtlas(activeCheckpointRef.current, true);
    } finally {
      setSavingMarkerId(null);
    }
  };

  const handleStartPlace = (markerId: string | null) => {
    setPlacingMarkerId(markerId);
    setEditingRegionId(null);
    setDraftPoints([]);
    setMode(markerId ? 'place' : 'view');
  };

  const handlePlaceMarkerOnMap = async (
    markerId: string,
    xNorm: number,
    yNorm: number
  ) => {
    const marker = (atlas?.markers ?? []).find((m) => m.id === markerId);
    setPlacingMarkerId(null);
    setMode('view');
    await patchMarkerPosition(markerId, 'PLACED', xNorm, yNorm);
    if (marker) {
      setSelectedEntityId(marker.entityId);
    }
  };

  const handleMoveMarker = async (
    markerId: string,
    xNorm: number,
    yNorm: number
  ) => {
    await patchMarkerPosition(markerId, 'PLACED', xNorm, yNorm);
  };

  const handleUnplaceMarker = async (markerId: string) => {
    await patchMarkerPosition(markerId, 'UNPLACED', null, null);
  };

  const handleSetMode = (nextMode: MapInteractionMode) => {
    setPlacingMarkerId(null);
    setEditingRegionId(null);
    setDraftPoints([]);
    if (nextMode === 'draw_polygon' || nextMode === 'draw_route') {
      setDraftLabel('');
      setDraftColorKey('neutro');
      setDraftEntityId('');
    }
    setMode(nextMode);
  };

  const handleStartEditRegion = (region: AtlasRegionRecord) => {
    setPlacingMarkerId(null);
    setDraftPoints([]);
    setEditingRegionId(region.id);
    setSelectedRegionId(region.id);
    setDraftLabel(region.label);
    setDraftColorKey(region.colorKey);
    setDraftEntityId(region.entityId ?? '');
    setMode('edit_region');
    if (region.entityId) {
      setSelectedEntityId(region.entityId);
    }
  };

  const handleStopEditRegion = () => {
    setEditingRegionId(null);
    setMode('view');
  };

  const handleSaveDraftRegion = async () => {
    if (!activeMap) return;
    const geometryType = mode === 'draw_route' ? 'route' : 'polygon';
    const minPoints = geometryType === 'polygon' ? 3 : 2;
    if (draftPoints.length < minPoints) return;

    setSavingRegion(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/regions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mapId: activeMap.id,
            entityId: draftEntityId || null,
            geometryType,
            points: draftPoints,
            colorKey: draftColorKey,
            label: draftLabel.trim(),
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Erro ${res.status} ao criar forma`);
      }

      setDraftPoints([]);
      setDraftLabel('');
      setDraftEntityId('');
      setMode('view');
      await fetchAtlas(activeCheckpointRef.current, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingRegion(false);
    }
  };

  const handleUpdateEditingPoints = async (
    regionId: string,
    nextPoints: Array<[number, number]>
  ) => {
    setAtlas((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        regions: prev.regions.map((r) =>
          r.id === regionId ? { ...r, points: nextPoints } : r
        ),
      };
    });

    setSavingRegion(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/regions/${encodeURIComponent(
          regionId
        )}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ points: nextPoints }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Erro ${res.status} ao atualizar vértices`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      await fetchAtlas(activeCheckpointRef.current, true);
    } finally {
      setSavingRegion(false);
    }
  };

  const handleSaveRegionMeta = async () => {
    if (!editingRegionId) return;
    setSavingRegion(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/regions/${encodeURIComponent(
          editingRegionId
        )}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            label: draftLabel.trim(),
            colorKey: draftColorKey,
            entityId: draftEntityId || null,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Erro ${res.status} ao salvar metadados`);
      }
      setEditingRegionId(null);
      setMode('view');
      await fetchAtlas(activeCheckpointRef.current, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingRegion(false);
    }
  };

  const handleDeleteRegion = async (regionId: string) => {
    setSavingRegion(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/regions/${encodeURIComponent(
          regionId
        )}`,
        { method: 'DELETE' }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Erro ${res.status} ao excluir região`);
      }
      if (editingRegionId === regionId) {
        setEditingRegionId(null);
        setMode('view');
      }
      if (selectedRegionId === regionId) {
        setSelectedRegionId(null);
      }
      await fetchAtlas(activeCheckpointRef.current, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingRegion(false);
    }
  };

  const handleSelectRegionOnMap = (region: AtlasRegionRecord) => {
    setSelectedRegionId(region.id);
    if (region.entityId) {
      setSelectedEntityId(region.entityId);
    }
  };

  const handleSelectMap = (mapId: string) => {
    setActiveMapId(mapId);
    setPlacingMarkerId(null);
    setEditingRegionId(null);
    setSelectedRegionId(null);
    setDraftPoints([]);
    setMode('view');
    setError(null);
  };

  const handleGeneratedChildMap = async (generatedMap: AtlasMapRecord) => {
    await fetchAtlas(activeCheckpointRef.current, true);
    handleSelectMap(generatedMap.id);
  };

  const factionPalette =
    atlas?.world.factionPalette ?? DEFAULT_ATLAS_FACTION_PALETTE;

  if (loading && !atlas) {
    return (
      <div className="mx-auto max-w-[1600px] p-4 sm:p-6">
        <div className="flex min-h-[480px] items-center justify-center rounded-xl border border-stone-800 bg-stone-900/70 text-sm text-stone-300">
          Carregando Atlas vivo de {worldSlug}...
        </div>
      </div>
    );
  }

  if (authRequired) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <div className="rounded-xl border border-amber-800/60 bg-stone-900 p-6 text-center">
          <h1 className="text-lg font-bold text-amber-200">
            Autenticação Google necessária
          </h1>
          <p className="mt-2 text-sm text-stone-300">{error}</p>
          <a
            href="/api/auth/google/login"
            className="mt-4 inline-block rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-500"
          >
            Entrar com Google
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[1640px] flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
            Atlas Vivo Híbrido
          </span>
          <h1 className="text-2xl font-bold text-stone-100">
            {atlas?.world.name ?? worldSlug}
          </h1>
        </div>

        <div className="flex items-center gap-2 text-xs text-stone-400">
          <span>
            {markersOnActiveMap.filter((m) => m.placementStatus === 'PLACED').length}{' '}
            marcadores no mapa
          </span>
          <span>•</span>
          <span>{unplacedOnActiveMap.length} na bandeja</span>
          <span>•</span>
          <span>{regionsOnActiveMap.length} regiões/rotas</span>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded px-2 py-0.5 text-red-300 hover:bg-red-900/50"
          >
            Fechar
          </button>
        </div>
      )}

      <TimeSliderBar
        checkpoints={atlas?.checkpoints ?? []}
        activeCheckpoint={atlas?.activeCheckpoint ?? null}
        factionPalette={factionPalette}
        loading={checkpointLoading}
        onSelectCheckpoint={(cp) => {
          void fetchAtlas(cp, true);
        }}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 xl:col-span-9">
          <HybridMapCanvas
            activeMap={activeMap}
            allMaps={maps}
            markers={markersOnActiveMap}
            regions={regionsOnActiveMap}
            factionPalette={factionPalette}
            mode={mode}
            placingMarker={placingMarker}
            selectedEntityId={selectedEntityId}
            selectedRegionId={selectedRegionId}
            editingRegion={editingRegion}
            draftPoints={draftPoints}
            draftColorKey={draftColorKey}
            onSelectMap={handleSelectMap}
            onSelectEntity={(entityId) => setSelectedEntityId(entityId)}
            onSelectRegion={handleSelectRegionOnMap}
            onPlaceMarker={(markerId, xNorm, yNorm) => {
              void handlePlaceMarkerOnMap(markerId, xNorm, yNorm);
            }}
            onMoveMarker={(markerId, xNorm, yNorm) => {
              void handleMoveMarker(markerId, xNorm, yNorm);
            }}
            onAddDraftPoint={(pt) =>
              setDraftPoints((prev) => [...prev, pt])
            }
            onUpdateEditingPoints={(regionId, nextPoints) => {
              void handleUpdateEditingPoints(regionId, nextPoints);
            }}
          />
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4 xl:col-span-3">
          <UnplacedTray
            markers={unplacedOnActiveMap}
            placingMarkerId={placingMarkerId}
            selectedEntityId={selectedEntityId}
            factionPalette={factionPalette}
            savingMarkerId={savingMarkerId}
            onStartPlace={handleStartPlace}
            onSelectEntity={(entityId) => setSelectedEntityId(entityId)}
          />

          <MapDrawControls
            mode={mode}
            regions={regionsOnActiveMap}
            selectedRegionId={selectedRegionId}
            editingRegionId={editingRegionId}
            draftPoints={draftPoints}
            draftLabel={draftLabel}
            draftColorKey={draftColorKey}
            draftEntityId={draftEntityId}
            entities={entities}
            factionPalette={factionPalette}
            savingRegion={savingRegion}
            onSetMode={handleSetMode}
            onChangeDraftLabel={setDraftLabel}
            onChangeDraftColorKey={setDraftColorKey}
            onChangeDraftEntityId={setDraftEntityId}
            onUndoDraftPoint={() =>
              setDraftPoints((prev) => prev.slice(0, -1))
            }
            onClearDraft={() => setDraftPoints([])}
            onSaveDraftRegion={() => {
              void handleSaveDraftRegion();
            }}
            onStartEditRegion={handleStartEditRegion}
            onStopEditRegion={handleStopEditRegion}
            onSaveRegionMeta={() => {
              void handleSaveRegionMeta();
            }}
            onDeleteRegion={(regionId) => {
              void handleDeleteRegion(regionId);
            }}
          />

          <RegionSidePanel
            worldSlug={worldSlug}
            selectedEntityId={selectedEntityId}
            activeMap={activeMap}
            allMaps={maps}
            allMarkers={atlas?.markers ?? []}
            factionPalette={factionPalette}
            savingMarkerId={savingMarkerId}
            onSelectEntity={(entityId) => setSelectedEntityId(entityId)}
            onSelectMap={handleSelectMap}
            onStartPlaceMarker={(markerId) => handleStartPlace(markerId)}
            onUnplaceMarker={(markerId) => {
              void handleUnplaceMarker(markerId);
            }}
            onGeneratedChildMap={(generatedMap) => {
              void handleGeneratedChildMap(generatedMap);
            }}
          />
        </div>
      </div>
    </div>
  );
}
