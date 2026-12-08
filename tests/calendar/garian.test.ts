import { describe, it, expect } from 'vitest';
import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import {
  isLongYear,
  daysInYear,
  getWeekdayName,
  formatWorldDate,
  compareTimelineEvents,
} from '@/lib/calendar/garian';

describe('ALBERON_GARIAN_CALENDAR preset', () => {
  it('defines 12 months of 30 days, 6 civic weekdays, 6 Dias da Concordância, and Metmor leap rule', () => {
    expect(ALBERON_GARIAN_CALENDAR.months).toHaveLength(12);
    expect(ALBERON_GARIAN_CALENDAR.months.map((m) => m.name)).toEqual([
      'Alvorada',
      'Semeadura',
      'Floração',
      'Solalto',
      'Estio',
      'Ceifa',
      'Âmbar',
      'Folhacaída',
      'Brumas',
      'Geada',
      'Noitelonga',
      'Degelo',
    ]);
    expect(ALBERON_GARIAN_CALENDAR.months.every((m) => m.days === 30)).toBe(true);
    expect(ALBERON_GARIAN_CALENDAR.weekdays).toEqual([
      'Alvor',
      'Ofício',
      'Mercado',
      'Conselho',
      'Vigília',
      'Convívio',
    ]);
    expect(ALBERON_GARIAN_CALENDAR.intercalaryDays).toHaveLength(6);
    expect(ALBERON_GARIAN_CALENDAR.intercalaryDays[5]).toMatchObject({
      order: 6,
      name: 'Estrelas',
      theme: 'Correção solar',
      leapOnly: true,
    });
    expect(ALBERON_GARIAN_CALENDAR.leapRule).toEqual({
      divisibleBy: 4,
      exceptDivisibleBy: 128,
    });
  });
});

describe('Metmor leap rule & year length', () => {
  it('calculates long years and total days per year accurately', () => {
    const rule = ALBERON_GARIAN_CALENDAR.leapRule;

    expect(isLongYear(84, rule)).toBe(true);
    expect(daysInYear(84, ALBERON_GARIAN_CALENDAR)).toBe(366);

    expect(isLongYear(128, rule)).toBe(false);
    expect(daysInYear(128, ALBERON_GARIAN_CALENDAR)).toBe(365);

    expect(isLongYear(256, rule)).toBe(false);
    expect(daysInYear(256, ALBERON_GARIAN_CALENDAR)).toBe(365);

    expect(isLongYear(23, rule)).toBe(false);
    expect(daysInYear(23, ALBERON_GARIAN_CALENDAR)).toBe(365);

    expect(isLongYear(4, rule)).toBe(true);
    expect(daysInYear(4, ALBERON_GARIAN_CALENDAR)).toBe(366);
  });
});

describe('getWeekdayName', () => {
  it('computes civic weekday invariant (day - 1) % 6 for valid days 1..30', () => {
    expect(getWeekdayName(1, ALBERON_GARIAN_CALENDAR)).toBe('Alvor');
    expect(getWeekdayName(5, ALBERON_GARIAN_CALENDAR)).toBe('Vigília');
    expect(getWeekdayName(6, ALBERON_GARIAN_CALENDAR)).toBe('Convívio');
    expect(getWeekdayName(7, ALBERON_GARIAN_CALENDAR)).toBe('Alvor');
    expect(getWeekdayName(14, ALBERON_GARIAN_CALENDAR)).toBe('Ofício');
    expect(getWeekdayName(30, ALBERON_GARIAN_CALENDAR)).toBe('Convívio');
  });

  it('returns null for out-of-range or non-integer days', () => {
    expect(getWeekdayName(0, ALBERON_GARIAN_CALENDAR)).toBeNull();
    expect(getWeekdayName(31, ALBERON_GARIAN_CALENDAR)).toBeNull();
    expect(getWeekdayName(-3, ALBERON_GARIAN_CALENDAR)).toBeNull();
    expect(getWeekdayName(14.5, ALBERON_GARIAN_CALENDAR)).toBeNull();
  });
});

describe('formatWorldDate', () => {
  it('renders 14/06/23 E.E. across all 4 GarianDateFormat modes', () => {
    const input = {
      eraCode: 'E.E.',
      year: 23,
      monthIndex: 6,
      day: 14,
      precision: 'FULL' as const,
    };

    expect(formatWorldDate(input, 'FULL', ALBERON_GARIAN_CALENDAR)).toBe(
      'Ofício, 14 de Ceifa de 23 E.E.'
    );
    expect(formatWorldDate(input, 'CIVIL', ALBERON_GARIAN_CALENDAR)).toBe(
      '14 de Ceifa, 23 E.E.'
    );
    expect(formatWorldDate(input, 'NUMERIC', ALBERON_GARIAN_CALENDAR)).toBe(
      '14/06/23 E.E.'
    );
    expect(formatWorldDate(input, 'YEAR_ONLY', ALBERON_GARIAN_CALENDAR)).toBe(
      '23 E.E.'
    );
  });

  it('pads single-digit day and month in NUMERIC format', () => {
    const input = {
      eraCode: 'E.E.',
      year: 84,
      monthIndex: 1,
      day: 5,
      precision: 'FULL' as const,
    };

    expect(formatWorldDate(input, 'FULL', ALBERON_GARIAN_CALENDAR)).toBe(
      'Vigília, 5 de Alvorada de 84 E.E.'
    );
    expect(formatWorldDate(input, 'NUMERIC', ALBERON_GARIAN_CALENDAR)).toBe(
      '05/01/84 E.E.'
    );
  });

  it('handles UNDATED, ERA_ONLY, and YEAR_ONLY precisions without fabricating dates', () => {
    expect(
      formatWorldDate(
        { eraCode: 'E.I.', year: null, monthIndex: null, day: null, precision: 'UNDATED' },
        'FULL',
        ALBERON_GARIAN_CALENDAR
      )
    ).toBe('Sem data');

    expect(
      formatWorldDate(
        { eraCode: 'E.A.', year: null, monthIndex: null, day: null, precision: 'ERA_ONLY' },
        'FULL',
        ALBERON_GARIAN_CALENDAR
      )
    ).toBe('E.A.');

    expect(
      formatWorldDate(
        { eraCode: 'E.P.', year: 12, monthIndex: null, day: null, precision: 'YEAR_ONLY' },
        'FULL',
        ALBERON_GARIAN_CALENDAR
      )
    ).toBe('12 E.P.');
  });

  it('formats Dias da Concordância (monthIndex 13) outside the civic week', () => {
    const input = {
      eraCode: 'E.E.',
      year: 84,
      monthIndex: 13,
      day: 6,
      precision: 'FULL' as const,
    };

    expect(formatWorldDate(input, 'FULL', ALBERON_GARIAN_CALENDAR)).toBe(
      'Dia da Concordância (Estrelas), 84 E.E.'
    );
    expect(formatWorldDate(input, 'NUMERIC', ALBERON_GARIAN_CALENDAR)).toBe(
      '06/13/84 E.E.'
    );
  });
});

describe('compareTimelineEvents', () => {
  it('sorts undated, era-only, year-only, and full dates deterministically', () => {
    const eraOrderMap = {
      'era-ei': 1,
      'era-ea': 2,
      'era-ee': 5,
    };

    const events = [
      { id: 'ee-84-m1-s2', eraId: 'era-ee', year: 84, monthIndex: 1, day: 5, sequenceOrder: 2 },
      { id: 'ea-undated-2', eraId: 'era-ea', year: null, monthIndex: null, day: null, sequenceOrder: 2 },
      { id: 'ee-23-m6', eraId: 'era-ee', year: 23, monthIndex: 6, day: 14, sequenceOrder: 0 },
      { id: 'ei-undated', eraId: 'era-ei', year: null, monthIndex: null, day: null, sequenceOrder: 0 },
      { id: 'ea-undated-1', eraId: 'era-ea', year: null, monthIndex: null, day: null, sequenceOrder: 1 },
      { id: 'ee-84-m1-s1', eraId: 'era-ee', year: 84, monthIndex: 1, day: 5, sequenceOrder: 1 },
      { id: 'ee-year-only', eraId: 'era-ee', year: 84, monthIndex: null, day: null, sequenceOrder: 0 },
    ];

    const sorted = [...events].sort((a, b) => compareTimelineEvents(a, b, eraOrderMap));

    expect(sorted.map((e) => e.id)).toEqual([
      'ei-undated',
      'ea-undated-1',
      'ea-undated-2',
      'ee-23-m6',
      'ee-year-only',
      'ee-84-m1-s1',
      'ee-84-m1-s2',
    ]);
  });
});
