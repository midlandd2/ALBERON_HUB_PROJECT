'use client';

import 'leaflet/dist/leaflet.css';

import { useEffect, useMemo } from 'react';
import L, { type LatLngBoundsExpression } from 'leaflet';
import {
  ImageOverlay,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  getFactionColorHex,
  insertPolygonVertex,
  latLngToNorm,
  normPointsToLatLngs,
  normToLatLng,
  removePolygonVertex,
  updatePolygonVertex,
  type FactionPalette,
} from '@/lib/atlas/helpers';
import type {
  AtlasMapRecord,
  AtlasMarkerRecord,
  AtlasRegionRecord,
} from '@/lib/atlas/types';
import type { MapInteractionMode } from './MapDrawControls';

const MAP_BOUNDS: LatLngBoundsExpression = [
  [0, 0],
  [1000, 1000],
];

const MAX_BOUNDS: LatLngBoundsExpression = [
  [-150, -150],
  [1150, 1150],
];

interface HybridMapCanvasProps {
  activeMap: AtlasMapRecord | null;
  allMaps: AtlasMapRecord[];
  markers: AtlasMarkerRecord[];
  regions: AtlasRegionRecord[];
  factionPalette: FactionPalette;
  mode: MapInteractionMode;
  placingMarker: AtlasMarkerRecord | null;
  selectedEntityId: string | null;
  selectedRegionId: string | null;
  editingRegion: AtlasRegionRecord | null;
  draftPoints: Array<[number, number]>;
  draftColorKey: string;
  onSelectMap: (mapId: string) => void;
  onSelectEntity: (entityId: string) => void;
  onSelectRegion: (region: AtlasRegionRecord) => void;
  onPlaceMarker: (markerId: string, xNorm: number, yNorm: number) => void;
  onMoveMarker: (markerId: string, xNorm: number, yNorm: number) => void;
  onAddDraftPoint: (pt: [number, number]) => void;
  onUpdateEditingPoints: (
    regionId: string,
    nextPoints: Array<[number, number]>
  ) => void;
}

function FitBoundsController({ mapId }: { mapId: string }) {
  const map = useMap();

  useEffect(() => {
    map.fitBounds(MAP_BOUNDS, { padding: [20, 20], animate: false });
  }, [map, mapId]);

  return null;
}

function MapClickHandler({
  mode,
  placingMarker,
  onPlaceMarker,
  onAddDraftPoint,
}: {
  mode: MapInteractionMode;
  placingMarker: AtlasMarkerRecord | null;
  onPlaceMarker: (markerId: string, xNorm: number, yNorm: number) => void;
  onAddDraftPoint: (pt: [number, number]) => void;
}) {
  useMapEvents({
    click(e) {
      const { xNorm, yNorm } = latLngToNorm(e.latlng.lat, e.latlng.lng);
      if (mode === 'place' && placingMarker) {
        onPlaceMarker(placingMarker.id, xNorm, yNorm);
        return;
      }
      if (mode === 'draw_polygon' || mode === 'draw_route') {
        onAddDraftPoint([xNorm, yNorm]);
      }
    },
  });

  return null;
}

function createPinIcon(
  colorHex: string,
  iconType: string,
  isSelected: boolean,
  isSecret: boolean
): L.DivIcon {
  const size = isSelected ? 24 : 19;
  const ring = isSelected
    ? '0 0 0 3px rgba(251, 191, 36, 0.9), 0 4px 10px rgba(0,0,0,0.65)'
    : '0 2px 8px rgba(0,0,0,0.65)';
  const glyph =
    iconType === 'capital'
      ? '★'
      : iconType === 'fortress'
        ? '♜'
        : iconType === 'port'
          ? '⚓'
          : iconType === 'ruin'
            ? '◈'
            : '';

  const secretBorder = isSecret
    ? '2px dashed #c084fc'
    : '2px solid #fef3c7';

  return L.divIcon({
    className: 'alberon-pin-wrapper',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${colorHex};border:${secretBorder};box-shadow:${ring};display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:${isSelected ? 12 : 10}px;font-weight:700;line-height:1;">${glyph}</div>`,
  });
}

function createVertexHandleIcon(canDelete: boolean): L.DivIcon {
  const title = canDelete
    ? 'Arraste para mover ou clique para remover vértice'
    : 'Arraste para mover (mínimo de pontos atingido)';
  return L.divIcon({
    className: 'alberon-vertex-handle',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    html: `<div title="${title}" style="width:14px;height:14px;border-radius:9999px;background:#ffffff;border:2px solid #f59e0b;box-shadow:0 1px 4px rgba(0,0,0,0.75);cursor:grab;"></div>`,
  });
}

function createMidpointHandleIcon(): L.DivIcon {
  return L.divIcon({
    className: 'alberon-vertex-handle',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    html: `<div title="Clique para inserir vértice" style="width:14px;height:14px;border-radius:9999px;background:rgba(245,158,11,0.85);border:1px solid #fffbeb;color:#1c1917;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1;cursor:pointer;">+</div>`,
  });
}

function createDraftVertexIcon(index: number): L.DivIcon {
  return L.divIcon({
    className: 'alberon-vertex-handle',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:#f59e0b;border:2px solid #fffbeb;color:#1c1917;font-size:9px;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1;">${index + 1}</div>`,
  });
}

export default function HybridMapCanvas({
  activeMap,
  allMaps,
  markers,
  regions,
  factionPalette,
  mode,
  placingMarker,
  selectedEntityId,
  selectedRegionId,
  editingRegion,
  draftPoints,
  draftColorKey,
  onSelectMap,
  onSelectEntity,
  onSelectRegion,
  onPlaceMarker,
  onMoveMarker,
  onAddDraftPoint,
  onUpdateEditingPoints,
}: HybridMapCanvasProps) {
  const mapBreadcrumbs = useMemo(() => {
    if (!activeMap) return [];
    const byId = new Map(allMaps.map((m) => [m.id, m]));
    const trail: AtlasMapRecord[] = [];
    const visited = new Set<string>();
    let cursor: AtlasMapRecord | undefined = activeMap;
    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      trail.unshift(cursor);
      cursor = cursor.parentMapId ? byId.get(cursor.parentMapId) : undefined;
    }
    return trail;
  }, [activeMap, allMaps]);

  const placedMarkers = useMemo(
    () =>
      markers.filter(
        (m) =>
          m.placementStatus === 'PLACED' &&
          m.xNorm !== null &&
          m.yNorm !== null
      ),
    [markers]
  );

  const midpointHandles = useMemo(() => {
    if (!editingRegion || editingRegion.points.length < 2) return [];
    const pts = editingRegion.points;
    const segments: Array<{
      insertIndex: number;
      pt: [number, number];
    }> = [];
    const count =
      editingRegion.geometryType === 'polygon' ? pts.length : pts.length - 1;

    for (let i = 0; i < count; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (!a || !b) continue;
      segments.push({
        insertIndex: i + 1,
        pt: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      });
    }
    return segments;
  }, [editingRegion]);

  const draftHex = getFactionColorHex(draftColorKey, factionPalette);
  const draftLatLngs = useMemo(
    () => normPointsToLatLngs(draftPoints),
    [draftPoints]
  );

  const isCrosshairMode =
    mode === 'place' || mode === 'draw_polygon' || mode === 'draw_route';

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-amber-900/40 bg-stone-950 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 bg-stone-900/90 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {activeMap?.parentMapId && (
            <button
              type="button"
              onClick={() => onSelectMap(activeMap.parentMapId!)}
              className="rounded border border-amber-700/60 bg-amber-950/60 px-2 py-1 font-semibold text-amber-200 transition hover:bg-amber-900/70"
            >
              ← Voltar ao mapa pai
            </button>
          )}

          <nav aria-label="Navegação de Mapas" className="flex items-center gap-1">
            {mapBreadcrumbs.map((crumb, idx) => {
              const isLast = idx === mapBreadcrumbs.length - 1;
              return (
                <span key={crumb.id} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-stone-600">/</span>}
                  <button
                    type="button"
                    onClick={() => onSelectMap(crumb.id)}
                    className={`rounded px-1.5 py-0.5 ${
                      isLast
                        ? 'font-semibold text-amber-200'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {crumb.title}
                  </button>
                </span>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {allMaps.length > 0 && (
            <select
              aria-label="Selecionar mapa ativo"
              value={activeMap?.id ?? ''}
              onChange={(e) => onSelectMap(e.target.value)}
              className="rounded border border-stone-700 bg-stone-950 px-2 py-1 text-xs text-stone-200 focus:border-amber-500 focus:outline-none"
            >
              {allMaps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.kind})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {!activeMap ? (
        <div className="flex flex-1 min-h-[540px] flex-col items-center justify-center p-8 text-center text-stone-400">
          <p className="text-sm font-medium text-stone-200">
            Nenhum mapa cadastrado para este mundo ainda.
          </p>
          <p className="mt-1 max-w-md text-xs text-stone-400">
            Execute o bootstrap ou gere uma arte regional no painel lateral
            após selecionar uma entidade.
          </p>
        </div>
      ) : (
        <div
          className={`relative flex-1 min-h-[540px] ${
            isCrosshairMode ? 'cursor-crosshair' : ''
          }`}
        >
          <MapContainer
            key={activeMap.id}
            crs={L.CRS.Simple}
            center={[500, 500]}
            zoom={0}
            minZoom={-2}
            maxZoom={3}
            zoomSnap={0.25}
            zoomDelta={0.5}
            maxBounds={MAX_BOUNDS}
            maxBoundsViscosity={0.75}
            className="h-full min-h-[540px] w-full"
          >
            <FitBoundsController mapId={activeMap.id} />
            <MapClickHandler
              mode={mode}
              placingMarker={placingMarker}
              onPlaceMarker={onPlaceMarker}
              onAddDraftPoint={onAddDraftPoint}
            />

            <ImageOverlay url={activeMap.assetUrl} bounds={MAP_BOUNDS} />

            {regions.map((region) => {
              if (region.points.length < 2) return null;
              const isEditingThis = editingRegion?.id === region.id;
              const isSelected = selectedRegionId === region.id;
              const hex = getFactionColorHex(
                region.resolvedColorKey,
                factionPalette
              );
              const positions = normPointsToLatLngs(region.points);

              if (region.geometryType === 'polygon' && positions.length >= 3) {
                return (
                  <Polygon
                    key={region.id}
                    positions={positions}
                    pathOptions={{
                      color: hex,
                      fillColor: hex,
                      fillOpacity: isEditingThis ? 0.34 : isSelected ? 0.28 : 0.18,
                      weight: isEditingThis || isSelected ? 3 : 2,
                    }}
                    eventHandlers={{
                      click: (e) => {
                        if (mode === 'view') {
                          L.DomEvent.stopPropagation(e);
                          onSelectRegion(region);
                        }
                      },
                    }}
                  >
                    <Tooltip sticky className="alberon-pin-tooltip">
                      <span>
                        {region.label || region.entityName || 'Região'}
                        {region.resolvedStatusLabel
                          ? ` — ${region.resolvedStatusLabel}`
                          : ''}
                      </span>
                    </Tooltip>
                  </Polygon>
                );
              }

              return (
                <Polyline
                  key={region.id}
                  positions={positions}
                  pathOptions={{
                    color: hex,
                    weight: isEditingThis || isSelected ? 5 : 3.5,
                    dashArray: '8 6',
                  }}
                  eventHandlers={{
                    click: (e) => {
                      if (mode === 'view') {
                        L.DomEvent.stopPropagation(e);
                        onSelectRegion(region);
                      }
                    },
                  }}
                >
                  <Tooltip sticky className="alberon-pin-tooltip">
                    <span>{region.label || region.entityName || 'Rota'}</span>
                  </Tooltip>
                </Polyline>
              );
            })}

            {mode === 'draw_polygon' && draftLatLngs.length >= 3 && (
              <Polygon
                positions={draftLatLngs}
                pathOptions={{
                  color: draftHex,
                  fillColor: draftHex,
                  fillOpacity: 0.25,
                  dashArray: '5 5',
                  weight: 2.5,
                }}
              />
            )}

            {((mode === 'draw_polygon' && draftLatLngs.length === 2) ||
              (mode === 'draw_route' && draftLatLngs.length >= 2)) && (
              <Polyline
                positions={draftLatLngs}
                pathOptions={{
                  color: draftHex,
                  dashArray: '6 5',
                  weight: 3.5,
                }}
              />
            )}

            {(mode === 'draw_polygon' || mode === 'draw_route') &&
              draftPoints.map((pt, idx) => (
                <Marker
                  key={`draft-pt-${idx}`}
                  position={normToLatLng(pt[0], pt[1])}
                  icon={createDraftVertexIcon(idx)}
                  interactive={false}
                />
              ))}

            {mode === 'edit_region' &&
              editingRegion &&
              editingRegion.points.map((pt, idx) => {
                const minPts =
                  editingRegion.geometryType === 'polygon' ? 3 : 2;
                const canDelete = editingRegion.points.length > minPts;
                return (
                  <Marker
                    key={`edit-vertex-${editingRegion.id}-${idx}`}
                    position={normToLatLng(pt[0], pt[1])}
                    icon={createVertexHandleIcon(canDelete)}
                    draggable
                    eventHandlers={{
                      dragend: (e) => {
                        const ll = (e.target as L.Marker).getLatLng();
                        const { xNorm, yNorm } = latLngToNorm(ll.lat, ll.lng);
                        const next = updatePolygonVertex(
                          editingRegion.points,
                          idx,
                          [xNorm, yNorm]
                        );
                        onUpdateEditingPoints(editingRegion.id, next);
                      },
                      click: (e) => {
                        L.DomEvent.stopPropagation(e);
                        if (!canDelete) return;
                        const next = removePolygonVertex(
                          editingRegion.points,
                          idx,
                          editingRegion.geometryType
                        );
                        onUpdateEditingPoints(editingRegion.id, next);
                      },
                    }}
                  />
                );
              })}

            {mode === 'edit_region' &&
              editingRegion &&
              midpointHandles.map((mid, idx) => (
                <Marker
                  key={`edit-mid-${editingRegion.id}-${idx}`}
                  position={normToLatLng(mid.pt[0], mid.pt[1])}
                  icon={createMidpointHandleIcon()}
                  eventHandlers={{
                    click: (e) => {
                      L.DomEvent.stopPropagation(e);
                      const next = insertPolygonVertex(
                        editingRegion.points,
                        mid.insertIndex,
                        mid.pt
                      );
                      onUpdateEditingPoints(editingRegion.id, next);
                    },
                  }}
                />
              ))}

            {placedMarkers.map((marker) => {
              const colorHex = getFactionColorHex(
                marker.resolvedAlignmentColorKey,
                factionPalette
              );
              const isSelected = selectedEntityId === marker.entityId;
              return (
                <Marker
                  key={marker.id}
                  position={normToLatLng(marker.xNorm!, marker.yNorm!)}
                  icon={createPinIcon(
                    colorHex,
                    marker.iconType,
                    isSelected,
                    marker.isSecret
                  )}
                  draggable={mode === 'view'}
                  eventHandlers={{
                    click: (e) => {
                      if (mode === 'view') {
                        L.DomEvent.stopPropagation(e);
                        onSelectEntity(marker.entityId);
                      }
                    },
                    dragend: (e) => {
                      const ll = (e.target as L.Marker).getLatLng();
                      const { xNorm, yNorm } = latLngToNorm(ll.lat, ll.lng);
                      onMoveMarker(marker.id, xNorm, yNorm);
                    },
                  }}
                >
                  <Tooltip
                    direction="top"
                    offset={[0, -12]}
                    className="alberon-pin-tooltip"
                  >
                    <div>
                      <div>{marker.entityName}</div>
                      {marker.resolvedStatusLabel && (
                        <div className="text-[10px] font-normal text-amber-200/80">
                          {marker.resolvedStatusLabel}
                        </div>
                      )}
                    </div>
                  </Tooltip>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      )}
    </div>
  );
}
