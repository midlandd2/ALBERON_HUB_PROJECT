import { describe, expect, it } from 'vitest';
import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import {
  buildGarianMonthGrid,
  filterEntities,
  sortOpenQuestions,
} from '@/lib/views/helpers';

describe('filterEntities', () => {
  const sampleEntities = [
    {
      id: 'e1',
      type: 'character',
      slug: 'kaelen-cairus',
      name: 'Kaelen Cairus',
      aliases: ['O Escudo Dourado', 'Grão-Regente'],
      summary: 'Guardião da Casa Cairus durante a Guerra das Cinzas.',
      canonStatus: 'CONFIRMADO',
      isSecret: false,
    },
    {
      id: 'e2',
      type: 'faction',
      slug: 'ordem-da-aurora',
      name: 'Ordem da Aurora',
      aliases: ['Vigilantes do Sol'],
      summary: 'Facção clerical dedicada à preservação dos tratados antigos.',
      canonStatus: 'TRADIÇÃO',
      isSecret: false,
    },
    {
      id: 'e3',
      type: 'lore_topic',
      slug: 'selo-de-metmor',
      name: 'Selo de Metmor',
      aliases: ['Chave Sombria'],
      summary: 'Artefato oculto mencionado apenas nos registros secretos.',
      canonStatus: 'INCERTO',
      isSecret: true,
    },
  ];

  it('filters by type, canonStatus, and secretOnly', () => {
    expect(filterEntities(sampleEntities, { type: 'faction' })).toHaveLength(1);
    expect(filterEntities(sampleEntities, { type: 'faction' })[0]?.id).toBe(
      'e2'
    );

    expect(
      filterEntities(sampleEntities, { canonStatus: 'CONFIRMADO' })
    ).toHaveLength(1);
    expect(
      filterEntities(sampleEntities, { canonStatus: 'CONFIRMADO' })[0]?.id
    ).toBe('e1');

    expect(filterEntities(sampleEntities, { secretOnly: true })).toHaveLength(
      1
    );
    expect(
      filterEntities(sampleEntities, { secretOnly: true })[0]?.id
    ).toBe('e3');
  });

  it('performs case- and accent-insensitive search across name, aliases, and summary', () => {
    // Matches name with different casing
    expect(
      filterEntities(sampleEntities, { query: 'KAELEN' }).map((e) => e.id)
    ).toEqual(['e1']);

    // Matches alias without accents ("Grão-Regente" -> "grao")
    expect(
      filterEntities(sampleEntities, { query: 'grao-regente' }).map((e) => e.id)
    ).toEqual(['e1']);

    // Matches summary without accents ("Facção" -> "faccao")
    expect(
      filterEntities(sampleEntities, { query: 'faccao clerical' }).map(
        (e) => e.id
      )
    ).toEqual(['e2']);
  });
});

describe('buildGarianMonthGrid', () => {
  it('builds 5 rows of 6 days (1..30, Alvor..Convívio) and 6 Concordância days for long year 84 E.E.', () => {
    const grid = buildGarianMonthGrid(6, 84, ALBERON_GARIAN_CALENDAR);

    expect(grid.month.index).toBe(6);
    expect(grid.month.name).toBe('Ceifa');
    expect(grid.isLongYear).toBe(true);
    expect(grid.daysInYear).toBe(366);
    expect(grid.weeks).toHaveLength(5);

    const allDays: number[] = [];
    for (const week of grid.weeks) {
      expect(week).toHaveLength(6);
      expect(week[0]?.weekdayName).toBe('Alvor');
      expect(week[5]?.weekdayName).toBe('Convívio');
      for (const cell of week) {
        allDays.push(cell.day);
      }
    }
    expect(allDays).toEqual(Array.from({ length: 30 }, (_, idx) => idx + 1));

    expect(grid.concordanciaDays).toHaveLength(6);
    expect(grid.concordanciaDays.some((d) => d.name === 'Estrelas')).toBe(true);
  });

  it('omits Estrelas on Metmor exception year 128 E.E. (365 days)', () => {
    const grid = buildGarianMonthGrid(1, 128, ALBERON_GARIAN_CALENDAR);

    expect(grid.isLongYear).toBe(false);
    expect(grid.daysInYear).toBe(365);
    expect(grid.concordanciaDays).toHaveLength(5);
    expect(grid.concordanciaDays.some((d) => d.name === 'Estrelas')).toBe(
      false
    );
  });
});

describe('sortOpenQuestions', () => {
  it('orders EM_ABERTO + ALTA first and RESPONDIDA + BAIXA last without mutating input', () => {
    const input = [
      { id: 'q1', code: 'Q-04', status: 'RESPONDIDA', priority: 'BAIXA' },
      { id: 'q2', code: 'Q-02', status: 'PARCIAL', priority: 'ALTA' },
      { id: 'q3', code: 'Q-03', status: 'EM_ABERTO', priority: 'MÉDIA' },
      { id: 'q4', code: 'Q-01', status: 'EM_ABERTO', priority: 'ALTA' },
      { id: 'q5', code: 'Q-05', status: 'RESPONDIDA', priority: 'ALTA' },
      { id: 'q6', code: 'Q-06', status: 'EM_ABERTO', priority: 'BAIXA' },
    ];
    const snapshot = [...input];

    const sorted = sortOpenQuestions(input);

    expect(input).toEqual(snapshot);
    expect(sorted.map((q) => q.id)).toEqual([
      'q4', // EM_ABERTO + ALTA
      'q3', // EM_ABERTO + MÉDIA
      'q6', // EM_ABERTO + BAIXA
      'q2', // PARCIAL + ALTA
      'q5', // RESPONDIDA + ALTA
      'q1', // RESPONDIDA + BAIXA
    ]);
  });
});
