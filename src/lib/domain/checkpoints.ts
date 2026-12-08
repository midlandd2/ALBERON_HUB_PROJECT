export interface EraLike {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
}

export interface EntityEraStateLike {
  id: string;
  entityId: string;
  eraId: string;
  yearFrom: number | null;
  yearTo: number | null;
  timelineMilestoneId?: string | null;
  sequenceOrder: number;
  controllingFactionId?: string | null;
  alignmentColorKey: 'vermelho' | 'azul' | 'amarelo' | 'verde' | 'neutro';
  statusLabel: string;
  notes?: string | null;
  canonStatus?: string;
}

export interface TimelineMilestoneLike {
  id: string;
  eraId: string;
  year: number | null;
  sequenceOrder: number;
  title: string;
}

export interface MapCheckpoint {
  id: string;
  eraId: string;
  eraCode: string;
  year: number | null;
  sequenceOrder: number;
  label: string;
}

export type ErasLookup = ReadonlyMap<string, EraLike> | Record<string, EraLike>;

type TemporalKey = readonly [
  eraSortOrder: number,
  year: number,
  sequenceOrder: number,
];

function getEraFromLookup(
  erasMap: ErasLookup,
  eraId: string
): EraLike | undefined {
  if (erasMap instanceof Map) {
    return erasMap.get(eraId);
  }
  const record = erasMap as Record<string, EraLike>;
  return Object.prototype.hasOwnProperty.call(record, eraId)
    ? record[eraId]
    : undefined;
}

function compareTemporalKeys(a: TemporalKey, b: TemporalKey): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

function formatMilestoneLabel(
  era: EraLike,
  year: number | null,
  title: string
): string {
  if (year !== null) {
    const yearPrefix = `${year} ${era.code}`;
    if (title.includes(yearPrefix)) {
      return title;
    }
    return `${yearPrefix} - ${title}`;
  }

  if (title.includes(era.code)) {
    return title;
  }
  return `${era.code} - ${title}`;
}

function formatFallbackCheckpointLabel(
  era: EraLike,
  year: number | null,
  sequenceOrder: number
): string {
  if (year !== null) {
    const base = `${year} ${era.code}`;
    return sequenceOrder > 0 ? `${base} (#${sequenceOrder})` : base;
  }
  const base = `${era.code} (${era.name})`;
  return sequenceOrder > 0 ? `${base} (#${sequenceOrder})` : base;
}

/**
 * Builds an ordered, deduplicated list of discrete Map Time-Slider checkpoints
 * across eras, years, and intra-year session milestones.
 */
export function buildTimeCheckpoints(
  eras: readonly EraLike[],
  eraStates: readonly EntityEraStateLike[],
  milestones: readonly TimelineMilestoneLike[]
): MapCheckpoint[] {
  const eraById = new Map<string, EraLike>(eras.map((era) => [era.id, era]));
  const checkpointsBySlot = new Map<string, MapCheckpoint>();

  for (const milestone of milestones) {
    const era = eraById.get(milestone.eraId);
    if (!era) {
      continue;
    }
    const year = milestone.year ?? null;
    const sequenceOrder = milestone.sequenceOrder ?? 0;
    const slotKey = `${era.id}::${year ?? 'null'}::${sequenceOrder}`;

    if (!checkpointsBySlot.has(slotKey)) {
      checkpointsBySlot.set(slotKey, {
        id: milestone.id,
        eraId: era.id,
        eraCode: era.code,
        year,
        sequenceOrder,
        label: formatMilestoneLabel(era, year, milestone.title),
      });
    }
  }

  for (const state of eraStates) {
    const era = eraById.get(state.eraId);
    if (!era) {
      continue;
    }
    const year = state.yearFrom ?? null;
    const sequenceOrder = state.sequenceOrder ?? 0;
    const slotKey = `${era.id}::${year ?? 'null'}::${sequenceOrder}`;

    if (!checkpointsBySlot.has(slotKey)) {
      checkpointsBySlot.set(slotKey, {
        id: `cp:${era.id}:${year ?? 'base'}:${sequenceOrder}`,
        eraId: era.id,
        eraCode: era.code,
        year,
        sequenceOrder,
        label: formatFallbackCheckpointLabel(era, year, sequenceOrder),
      });
    }
  }

  return Array.from(checkpointsBySlot.values()).sort((a, b) => {
    const eraA = eraById.get(a.eraId)!;
    const eraB = eraById.get(b.eraId)!;
    const keyDiff = compareTemporalKeys(
      [eraA.sortOrder, a.year ?? 0, a.sequenceOrder],
      [eraB.sortOrder, b.year ?? 0, b.sequenceOrder]
    );
    if (keyDiff !== 0) {
      return keyDiff;
    }
    if (a.year === null && b.year !== null) return -1;
    if (a.year !== null && b.year === null) return 1;
    return 0;
  });
}

/**
 * Resolves the latest active entity_era_state at or before `activeCheckpoint`
 * ordered by `(era.sortOrder, year ?? 0, sequenceOrder)`.
 * Bounded states (`yearTo !== null`) do not carry past `yearTo` or into later eras,
 * while open-ended states (`yearTo === null`) remain active until superseded.
 */
export function resolveEntityStateAtCheckpoint<T extends EntityEraStateLike>(
  states: readonly T[],
  erasMap: ErasLookup,
  activeCheckpoint: MapCheckpoint | null | undefined
): T | null {
  if (!activeCheckpoint) {
    return null;
  }

  const activeEra = getEraFromLookup(erasMap, activeCheckpoint.eraId);
  if (!activeEra) {
    return null;
  }

  const checkpointYear = activeCheckpoint.year ?? 0;
  const checkpointKey: TemporalKey = [
    activeEra.sortOrder,
    checkpointYear,
    activeCheckpoint.sequenceOrder,
  ];

  let bestState: T | null = null;
  let bestKey: TemporalKey | null = null;

  for (const state of states) {
    const stateEra = getEraFromLookup(erasMap, state.eraId);
    if (!stateEra) {
      continue;
    }

    const stateKey: TemporalKey = [
      stateEra.sortOrder,
      state.yearFrom ?? 0,
      state.sequenceOrder,
    ];

    if (compareTemporalKeys(stateKey, checkpointKey) > 0) {
      continue;
    }

    if (state.yearTo !== null && state.yearTo !== undefined) {
      if (stateEra.sortOrder < activeEra.sortOrder) {
        continue;
      }
      if (
        stateEra.sortOrder === activeEra.sortOrder &&
        checkpointYear > state.yearTo
      ) {
        continue;
      }
    }

    if (bestKey === null || compareTemporalKeys(stateKey, bestKey) >= 0) {
      bestState = state;
      bestKey = stateKey;
    }
  }

  return bestState;
}
