import type { FactionPalette } from './helpers';

export interface AtlasWorldInfo {
  id: string;
  slug: string;
  name: string;
  factionPalette: FactionPalette;
}

export interface AtlasEra {
  id: string;
  worldId: string;
  code: string;
  name: string;
  sortOrder: number;
  startNote: string | null;
  endNote: string | null;
}

export interface AtlasMapRecord {
  id: string;
  worldId: string;
  parentMapId: string | null;
  regionEntityId: string | null;
  kind: 'continent' | 'region' | 'city_panorama';
  title: string;
  assetKey: string;
  assetUrl: string;
  width: number;
  height: number;
  eraId: string | null;
  yearSnapshot: number | null;
  generatedByAi: boolean;
  promptSnapshot: string | null;
}

export interface AtlasMarkerRecord {
  id: string;
  worldId: string;
  mapId: string;
  entityId: string;
  xNorm: number | null;
  yNorm: number | null;
  placementStatus: 'PLACED' | 'UNPLACED';
  iconType: string;
  overrideColorKey: string | null;
  entityName: string;
  entitySlug: string;
  entityType: string;
  canonStatus: string;
  isSecret: boolean;
  resolvedAlignmentColorKey: string;
  resolvedStatusLabel: string | null;
  resolvedFactionId: string | null;
  resolvedFactionName: string | null;
}

export interface AtlasRegionRecord {
  id: string;
  worldId: string;
  mapId: string;
  entityId: string | null;
  geometryType: 'polygon' | 'route';
  pointsJson: string;
  points: Array<[number, number]>;
  colorKey: string;
  label: string;
  entityName: string | null;
  resolvedColorKey: string;
  resolvedStatusLabel: string | null;
}

export interface AtlasCheckpoint {
  id: string;
  eraId: string;
  eraCode: string;
  year: number | null;
  sequenceOrder: number;
  label: string;
}

export interface AtlasPayload {
  world: AtlasWorldInfo;
  eras: AtlasEra[];
  eraStates: unknown[];
  maps: AtlasMapRecord[];
  markers: AtlasMarkerRecord[];
  regions: AtlasRegionRecord[];
  checkpoints: AtlasCheckpoint[];
  activeCheckpoint: AtlasCheckpoint | null;
}

export interface EntitySummaryOption {
  id: string;
  name: string;
  type: string;
  canonStatus: string;
  isSecret: boolean;
}

export interface EntityDetailPayload {
  entity: {
    id: string;
    worldId: string;
    type: string;
    slug: string;
    name: string;
    aliases: string[];
    summary: string;
    hubNotesMd: string;
    canonStatus: string;
    isSecret: boolean;
    updatedAt: string;
  };
  sources: Array<{
    id: string;
    docBindingId: string;
    excerptMd: string;
    canonStatus: string;
    docTitle: string;
    googleDocId: string;
    docRole: string;
  }>;
  eraStates: Array<{
    id: string;
    eraId: string;
    yearFrom: number | null;
    yearTo: number | null;
    sequenceOrder: number;
    alignmentColorKey: string;
    statusLabel: string;
    notes: string | null;
    canonStatus: string;
    eraCode: string;
    eraName: string;
    controllingFactionName: string | null;
  }>;
  relations: Array<{
    id: string;
    fromEntityId: string;
    fromEntityName: string;
    fromEntityType: string;
    toEntityId: string;
    toEntityName: string;
    toEntityType: string;
    relationType: string;
    metadata: Record<string, unknown>;
    canonStatus: string;
    isSecret: boolean;
  }>;
  markers: Array<{
    id: string;
    mapId: string;
    placementStatus: 'PLACED' | 'UNPLACED';
    xNorm: number | null;
    yNorm: number | null;
    mapTitle: string;
    mapKind: string;
  }>;
}
