import { describe, it, expect } from 'vitest';
import {
  buildTimeCheckpoints,
  resolveEntityStateAtCheckpoint,
  type EraLike,
  type EntityEraStateLike,
  type TimelineMilestoneLike,
} from '@/lib/domain/checkpoints';

describe('Map Time-Slider Checkpoint Resolver', () => {
  const eras: EraLike[] = [
    { id: 'era-ep', code: 'E.P.', name: 'Era da Penumbra', sortOrder: 4 },
    { id: 'era-ee', code: 'E.E.', name: 'Era dos Escolhidos', sortOrder: 5 },
  ];
  const erasMap = new Map(eras.map((era) => [era.id, era]));

  it('handles intra-year session transitions in 84 E.E. without leaking future sessions backward', () => {
    const milestones: TimelineMilestoneLike[] = [
      {
        id: 'ms-s1',
        eraId: 'era-ee',
        year: 84,
        sequenceOrder: 1,
        title: '84 E.E. - Sessão 1',
      },
      {
        id: 'ms-s7',
        eraId: 'era-ee',
        year: 84,
        sequenceOrder: 7,
        title: '84 E.E. - Sessão 7',
      },
    ];

    const stonehavenStates: EntityEraStateLike[] = [
      {
        id: 'st-stone-base',
        entityId: 'ent-stonehaven',
        eraId: 'era-ee',
        yearFrom: null,
        yearTo: null,
        timelineMilestoneId: null,
        sequenceOrder: 0,
        alignmentColorKey: 'azul',
        statusLabel: 'Hoste de Zothar',
      },
      {
        id: 'st-stone-s1',
        entityId: 'ent-stonehaven',
        eraId: 'era-ee',
        yearFrom: 84,
        yearTo: null,
        timelineMilestoneId: 'ms-s1',
        sequenceOrder: 1,
        alignmentColorKey: 'vermelho',
        statusLabel: 'Império Talosiano',
      },
    ];

    const turnarusStates: EntityEraStateLike[] = [
      {
        id: 'st-turn-base',
        entityId: 'ent-turnarus',
        eraId: 'era-ee',
        yearFrom: null,
        yearTo: null,
        timelineMilestoneId: null,
        sequenceOrder: 0,
        alignmentColorKey: 'azul',
        statusLabel: 'Hoste de Zothar',
      },
      {
        id: 'st-turn-s7',
        entityId: 'ent-turnarus',
        eraId: 'era-ee',
        yearFrom: 84,
        yearTo: null,
        timelineMilestoneId: 'ms-s7',
        sequenceOrder: 7,
        alignmentColorKey: 'vermelho',
        statusLabel: 'Ocupação Imperial',
      },
    ];

    const checkpoints = buildTimeCheckpoints(
      eras,
      [...stonehavenStates, ...turnarusStates],
      milestones
    );

    expect(checkpoints).toHaveLength(3);
    expect(checkpoints.map((c) => [c.eraCode, c.year, c.sequenceOrder])).toEqual([
      ['E.E.', null, 0],
      ['E.E.', 84, 1],
      ['E.E.', 84, 7],
    ]);

    const before84 = checkpoints[0];
    const session1 = checkpoints[1];
    const session7 = checkpoints[2];

    expect(
      resolveEntityStateAtCheckpoint(stonehavenStates, erasMap, before84)
        ?.alignmentColorKey
    ).toBe('azul');
    expect(
      resolveEntityStateAtCheckpoint(turnarusStates, erasMap, before84)
        ?.alignmentColorKey
    ).toBe('azul');

    // At Sessão 1: Stonehaven flipped to vermelho, Turnarus MUST stay azul (no future Session 7 leak)
    expect(
      resolveEntityStateAtCheckpoint(stonehavenStates, erasMap, session1)
        ?.alignmentColorKey
    ).toBe('vermelho');
    expect(
      resolveEntityStateAtCheckpoint(turnarusStates, erasMap, session1)
        ?.alignmentColorKey
    ).toBe('azul');

    // At Sessão 7: both are vermelho
    expect(
      resolveEntityStateAtCheckpoint(stonehavenStates, erasMap, session7)
        ?.alignmentColorKey
    ).toBe('vermelho');
    expect(
      resolveEntityStateAtCheckpoint(turnarusStates, erasMap, session7)
        ?.alignmentColorKey
    ).toBe('vermelho');
  });

  it('respects open-ended (yearTo: null) vs bounded (yearTo: 15) ranges across eras', () => {
    const boundedStates: EntityEraStateLike[] = [
      {
        id: 'st-bounded',
        entityId: 'ent-outpost',
        eraId: 'era-ep',
        yearFrom: 1,
        yearTo: 15,
        timelineMilestoneId: null,
        sequenceOrder: 0,
        alignmentColorKey: 'amarelo',
        statusLabel: 'Protetorado Temporário',
      },
    ];

    const openEndedStates: EntityEraStateLike[] = [
      {
        id: 'st-open',
        entityId: 'ent-citadel',
        eraId: 'era-ep',
        yearFrom: 1,
        yearTo: null,
        timelineMilestoneId: null,
        sequenceOrder: 0,
        alignmentColorKey: 'verde',
        statusLabel: 'Aliança Perpétua',
      },
    ];

    const epYear10 = {
      id: 'cp-ep-10',
      eraId: 'era-ep',
      eraCode: 'E.P.',
      year: 10,
      sequenceOrder: 0,
      label: '10 E.P.',
    };
    const epYear15 = {
      id: 'cp-ep-15',
      eraId: 'era-ep',
      eraCode: 'E.P.',
      year: 15,
      sequenceOrder: 0,
      label: '15 E.P.',
    };
    const epYear16 = {
      id: 'cp-ep-16',
      eraId: 'era-ep',
      eraCode: 'E.P.',
      year: 16,
      sequenceOrder: 0,
      label: '16 E.P.',
    };
    const eeYear1 = {
      id: 'cp-ee-1',
      eraId: 'era-ee',
      eraCode: 'E.E.',
      year: 1,
      sequenceOrder: 0,
      label: '1 E.E.',
    };

    // Bounded range [1..15] in E.P. is active at 10 and 15, expired at 16 and in later era E.E.
    expect(
      resolveEntityStateAtCheckpoint(boundedStates, erasMap, epYear10)
        ?.alignmentColorKey
    ).toBe('amarelo');
    expect(
      resolveEntityStateAtCheckpoint(boundedStates, erasMap, epYear15)
        ?.alignmentColorKey
    ).toBe('amarelo');
    expect(
      resolveEntityStateAtCheckpoint(boundedStates, erasMap, epYear16)
    ).toBeNull();
    expect(
      resolveEntityStateAtCheckpoint(boundedStates, erasMap, eeYear1)
    ).toBeNull();

    // Open-ended range [1..null] in E.P. remains active at E.P. 16 and across into E.E.
    expect(
      resolveEntityStateAtCheckpoint(openEndedStates, erasMap, epYear16)
        ?.alignmentColorKey
    ).toBe('verde');
    expect(
      resolveEntityStateAtCheckpoint(openEndedStates, erasMap, eeYear1)
        ?.alignmentColorKey
    ).toBe('verde');
  });

  it('orders checkpoints across eras by (era.sortOrder, year ?? 0, sequenceOrder) and deduplicates milestone + state slots', () => {
    const milestones: TimelineMilestoneLike[] = [
      {
        id: 'ms-ee-s1',
        eraId: 'era-ee',
        year: 84,
        sequenceOrder: 1,
        title: 'Sessão 1',
      },
      {
        id: 'ms-ep-5',
        eraId: 'era-ep',
        year: 5,
        sequenceOrder: 0,
        title: 'Queda do Véu',
      },
    ];

    const states: EntityEraStateLike[] = [
      {
        id: 's1',
        entityId: 'e1',
        eraId: 'era-ee',
        yearFrom: 84,
        yearTo: null,
        timelineMilestoneId: 'ms-ee-s1',
        sequenceOrder: 1,
        alignmentColorKey: 'vermelho',
        statusLabel: 'Ocupado',
      },
      {
        id: 's2',
        entityId: 'e1',
        eraId: 'era-ee',
        yearFrom: null,
        yearTo: null,
        timelineMilestoneId: null,
        sequenceOrder: 0,
        alignmentColorKey: 'azul',
        statusLabel: 'Livre',
      },
    ];

    const checkpoints = buildTimeCheckpoints(eras, states, milestones);
    expect(checkpoints).toHaveLength(3);
    expect(checkpoints.map((c) => [c.eraCode, c.year, c.sequenceOrder])).toEqual([
      ['E.P.', 5, 0],
      ['E.E.', null, 0],
      ['E.E.', 84, 1],
    ]);
    expect(checkpoints[0].label).toContain('Queda do Véu');
    expect(checkpoints[2].label).toContain('Sessão 1');
  });
});
