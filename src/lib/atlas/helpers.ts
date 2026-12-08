export const ATLAS_COORD_MIN = 0;
export const ATLAS_COORD_MAX = 1000;

export interface FactionColorEntry {
  label: string;
  hex: string;
}

export type FactionPalette = Record<string, FactionColorEntry>;

export const DEFAULT_ATLAS_FACTION_PALETTE: FactionPalette = {
  vermelho: { label: 'Império Talosiano', hex: '#dc2626' },
  azul: { label: 'Hoste de Zothar', hex: '#2563eb' },
  amarelo: { label: 'Aliança Mercantil / Solar', hex: '#d97706' },
  verde: { label: 'Domínios Silvestres / Élfas', hex: '#16a34a' },
  neutro: { label: 'Independente / Neutro', hex: '#6b7280' },
};

/**
 * Clamps a normalized atlas coordinate to [0, 1000].
 * Non-finite inputs fall back to 0.
 */
export function clampNorm(value: number): number {
  if (!Number.isFinite(value)) {
    return ATLAS_COORD_MIN;
  }
  return Math.min(ATLAS_COORD_MAX, Math.max(ATLAS_COORD_MIN, value));
}

/**
 * Converts normalized image coordinates (top-left [0, 0] -> bottom-right [1000, 1000])
 * into Leaflet L.CRS.Simple [lat, lng] coordinates ([1000 - yNorm, xNorm]).
 */
export function normToLatLng(xNorm: number, yNorm: number): [number, number] {
  const cx = clampNorm(xNorm);
  const cy = clampNorm(yNorm);
  return [ATLAS_COORD_MAX - cy, cx];
}

/**
 * Converts Leaflet L.CRS.Simple [lat, lng] coordinates back into clamped
 * normalized [0, 1000] image coordinates.
 */
export function latLngToNorm(
  lat: number,
  lng: number
): { xNorm: number; yNorm: number } {
  return {
    xNorm: clampNorm(lng),
    yNorm: clampNorm(ATLAS_COORD_MAX - lat),
  };
}

/**
 * Converts an array of normalized [xNorm, yNorm] points into Leaflet [lat, lng] tuples.
 */
export function normPointsToLatLngs(
  points: ReadonlyArray<readonly [number, number]>
): Array<[number, number]> {
  return points.map(([x, y]) => normToLatLng(x, y));
}

/**
 * Immutably inserts a clamped [xNorm, yNorm] vertex at `index`.
 */
export function insertPolygonVertex(
  points: ReadonlyArray<readonly [number, number]>,
  index: number,
  pt: readonly [number, number]
): Array<[number, number]> {
  const next = points.map(([x, y]): [number, number] => [x, y]);
  const safeIndex = Math.min(next.length, Math.max(0, Math.trunc(index)));
  next.splice(safeIndex, 0, [clampNorm(pt[0]), clampNorm(pt[1])]);
  return next;
}

/**
 * Immutably updates a vertex at `index` with clamped coordinates.
 */
export function updatePolygonVertex(
  points: ReadonlyArray<readonly [number, number]>,
  index: number,
  pt: readonly [number, number]
): Array<[number, number]> {
  return points.map(([x, y], idx): [number, number] =>
    idx === index ? [clampNorm(pt[0]), clampNorm(pt[1])] : [x, y]
  );
}

/**
 * Immutably removes the vertex at `index`, enforcing minimum vertex counts
 * (3 for polygons, 2 for routes).
 */
export function removePolygonVertex(
  points: ReadonlyArray<readonly [number, number]>,
  index: number,
  geometryType: 'polygon' | 'route'
): Array<[number, number]> {
  const minVertices = geometryType === 'polygon' ? 3 : 2;
  const copy = points.map(([x, y]): [number, number] => [x, y]);
  if (copy.length <= minVertices || index < 0 || index >= copy.length) {
    return copy;
  }
  copy.splice(index, 1);
  return copy;
}

/**
 * Resolves a faction alignment color key to its hex string.
 */
export function getFactionColorHex(
  colorKey: string,
  palette?: FactionPalette
): string {
  return (
    palette?.[colorKey]?.hex ??
    DEFAULT_ATLAS_FACTION_PALETTE[colorKey]?.hex ??
    palette?.neutro?.hex ??
    DEFAULT_ATLAS_FACTION_PALETTE.neutro.hex
  );
}

/**
 * Resolves a faction alignment color key to its human-readable label.
 */
export function getFactionColorLabel(
  colorKey: string,
  palette?: FactionPalette
): string {
  return (
    palette?.[colorKey]?.label ??
    DEFAULT_ATLAS_FACTION_PALETTE[colorKey]?.label ??
    colorKey
  );
}

const CHILD_TO_PARENT_RELATION_TYPES = new Set([
  'located_in',
  'part_of',
  'capital_of',
]);

/**
 * Given a relation and a target parent entity ID, returns the child entity ID if
 * the relation expresses geographic/political containment, or null otherwise.
 * - `located_in` / `part_of` / `capital_of`: child is `fromEntityId` when `toEntityId === parentEntityId`
 * - `contains`: child is `toEntityId` when `fromEntityId === parentEntityId`
 */
export function getContainmentChildEntityId(
  rel: {
    fromEntityId: string;
    toEntityId: string;
    relationType: string;
  },
  parentEntityId: string
): string | null {
  const normalizedType = rel.relationType.trim().toLowerCase();
  if (
    rel.toEntityId === parentEntityId &&
    rel.fromEntityId !== parentEntityId &&
    CHILD_TO_PARENT_RELATION_TYPES.has(normalizedType)
  ) {
    return rel.fromEntityId;
  }
  if (
    rel.fromEntityId === parentEntityId &&
    rel.toEntityId !== parentEntityId &&
    normalizedType === 'contains'
  ) {
    return rel.toEntityId;
  }
  return null;
}
