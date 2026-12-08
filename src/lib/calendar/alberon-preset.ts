import type { CalendarSystemConfig } from './garian';

export const ALBERON_GARIAN_CALENDAR: CalendarSystemConfig = {
  name: 'Calendário Gariano',
  months: [
    { index: 1, name: 'Alvorada', season: 'Tempo da Semente', days: 30 },
    { index: 2, name: 'Semeadura', season: 'Tempo da Semente', days: 30 },
    { index: 3, name: 'Floração', season: 'Tempo da Semente', days: 30 },
    { index: 4, name: 'Solalto', season: 'Tempo do Sol', days: 30 },
    { index: 5, name: 'Estio', season: 'Tempo do Sol', days: 30 },
    { index: 6, name: 'Ceifa', season: 'Tempo do Sol', days: 30 },
    { index: 7, name: 'Âmbar', season: 'Tempo das Folhas', days: 30 },
    { index: 8, name: 'Folhacaída', season: 'Tempo das Folhas', days: 30 },
    { index: 9, name: 'Brumas', season: 'Tempo das Folhas', days: 30 },
    { index: 10, name: 'Geada', season: 'Tempo do Frio', days: 30 },
    { index: 11, name: 'Noitelonga', season: 'Tempo do Frio', days: 30 },
    { index: 12, name: 'Degelo', season: 'Tempo do Frio', days: 30 },
  ],
  weekdays: ['Alvor', 'Ofício', 'Mercado', 'Conselho', 'Vigília', 'Convívio'],
  intercalaryDays: [
    { order: 1, name: 'Memória', theme: 'Passado' },
    { order: 2, name: 'Engenho', theme: 'Criação' },
    { order: 3, name: 'Partilha', theme: 'Prosperidade' },
    { order: 4, name: 'Concórdia', theme: 'Justiça' },
    { order: 5, name: 'União', theme: 'Reino' },
    {
      order: 6,
      name: 'Estrelas',
      theme: 'Correção solar',
      leapOnly: true,
    },
  ],
  leapRule: {
    divisibleBy: 4,
    exceptDivisibleBy: 128,
  },
};
