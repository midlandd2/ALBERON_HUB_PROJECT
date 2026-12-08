import type { PrefillUpdateEventDetail } from '@/components/updates/LivingUpdateBar';
import {
  CANON_STATUS_META,
  isValidCanonStatus,
  type CanonStatusMeta,
} from '@/lib/canon/protocol';
import {
  daysInYear,
  getWeekdayName,
  isLongYear,
  type CalendarMonthConfig,
  type CalendarSystemConfig,
  type IntercalaryDayConfig,
} from '@/lib/calendar/garian';

export interface EntityFilterTarget {
  type: string;
  canonStatus: string;
  isSecret: boolean;
  name: string;
  aliases: string[];
  summary: string;
  slug?: string;
  hubNotesMd?: string;
}

export interface EntityFilterOptions {
  type?: string | null;
  canonStatus?: string | null;
  secretOnly?: boolean;
  query?: string | null;
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterEntities<T extends EntityFilterTarget>(
  entities: readonly T[],
  options: EntityFilterOptions
): T[] {
  const typeFilter =
    options.type && options.type !== 'all' ? options.type.trim() : null;
  const canonFilter =
    options.canonStatus && options.canonStatus !== 'all'
      ? options.canonStatus.trim()
      : null;
  const normalizedQuery = options.query
    ? normalizeSearchText(options.query)
    : '';

  return entities.filter((entity) => {
    if (typeFilter && entity.type !== typeFilter) return false;
    if (canonFilter && entity.canonStatus !== canonFilter) return false;
    if (options.secretOnly && !entity.isSecret) return false;

    if (normalizedQuery) {
      const haystack = normalizeSearchText(
        [
          entity.name,
          entity.slug ?? '',
          entity.summary,
          entity.hubNotesMd ?? '',
          ...entity.aliases,
        ].join(' ')
      );
      if (!haystack.includes(normalizedQuery)) return false;
    }

    return true;
  });
}

export interface GarianCalendarCell {
  day: number;
  weekdayName: string;
  weekdayIndex: number;
}

export interface GarianMonthGrid {
  month: CalendarMonthConfig;
  year: number;
  weekdays: string[];
  weeks: GarianCalendarCell[][];
  isLongYear: boolean;
  daysInYear: number;
  concordanciaDays: IntercalaryDayConfig[];
}

export function buildGarianMonthGrid(
  monthIndex: number,
  year: number,
  config: CalendarSystemConfig
): GarianMonthGrid {
  const month =
    config.months.find((entry) => entry.index === monthIndex) ??
    config.months[0] ?? {
      index: monthIndex,
      name: `Mês ${monthIndex}`,
      season: '',
      days: 30,
    };

  const weekLength = Math.max(1, config.weekdays.length);
  const weeks: GarianCalendarCell[][] = [];
  let currentWeek: GarianCalendarCell[] = [];

  for (let day = 1; day <= month.days; day++) {
    const weekdayIndex = (day - 1) % weekLength;
    const weekdayName =
      getWeekdayName(day, config) ??
      config.weekdays[weekdayIndex] ??
      `Dia ${weekdayIndex + 1}`;

    currentWeek.push({
      day,
      weekdayName,
      weekdayIndex,
    });

    if (currentWeek.length === weekLength || day === month.days) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }

  const longYear = isLongYear(year, config.leapRule);
  const totalYearDays = daysInYear(year, config);
  const concordanciaDays = config.intercalaryDays
    .filter((entry) => !entry.leapOnly || longYear)
    .slice()
    .sort((a, b) => a.order - b.order);

  return {
    month,
    year,
    weekdays: config.weekdays,
    weeks,
    isLongYear: longYear,
    daysInYear: totalYearDays,
    concordanciaDays,
  };
}

export interface QuestionSortable {
  status: string;
  priority: string;
  code?: string | null;
}

const QUESTION_STATUS_RANK: Record<string, number> = {
  EM_ABERTO: 0,
  PARCIAL: 1,
  RESPONDIDA: 2,
};

const QUESTION_PRIORITY_RANK: Record<string, number> = {
  ALTA: 0,
  MÉDIA: 1,
  BAIXA: 2,
};

export function sortOpenQuestions<T extends QuestionSortable>(
  questions: readonly T[]
): T[] {
  return questions.slice().sort((a, b) => {
    const statusDiff =
      (QUESTION_STATUS_RANK[a.status] ?? 99) -
      (QUESTION_STATUS_RANK[b.status] ?? 99);
    if (statusDiff !== 0) return statusDiff;

    const priorityDiff =
      (QUESTION_PRIORITY_RANK[a.priority] ?? 99) -
      (QUESTION_PRIORITY_RANK[b.priority] ?? 99);
    if (priorityDiff !== 0) return priorityDiff;

    return (a.code ?? '').localeCompare(b.code ?? '', 'pt-BR');
  });
}

export const ENTITY_TYPE_LABELS: Record<string, string> = {
  region: 'Região',
  settlement: 'Assentamento',
  faction: 'Facção',
  character: 'Personagem',
  race: 'Raça / Povo',
  religion: 'Religião / Ordem',
  session: 'Sessão',
  artifact: 'Artefato',
  lore_topic: 'Tópico de Lore',
};

export const DOC_ROLE_LABELS: Record<
  string,
  { label: string; classes: string }
> = {
  active_canon: {
    label: 'Cânone Ativo',
    classes: 'border-emerald-700/60 bg-emerald-950/60 text-emerald-200',
  },
  promoted_pdf: {
    label: 'PDF Promovido',
    classes: 'border-amber-700/60 bg-amber-950/60 text-amber-200',
  },
  hub_atlas: {
    label: 'Atlas do Hub',
    classes: 'border-indigo-700/60 bg-indigo-950/60 text-indigo-200',
  },
};

export const QUESTION_STATUS_META: Record<
  string,
  { label: string; classes: string }
> = {
  EM_ABERTO: {
    label: 'Em aberto',
    classes: 'border-amber-700/60 bg-amber-950/60 text-amber-200',
  },
  PARCIAL: {
    label: 'Parcial',
    classes: 'border-sky-700/60 bg-sky-950/60 text-sky-200',
  },
  RESPONDIDA: {
    label: 'Respondida',
    classes: 'border-emerald-700/60 bg-emerald-950/60 text-emerald-200',
  },
};

export const QUESTION_PRIORITY_META: Record<
  string,
  { label: string; classes: string }
> = {
  ALTA: {
    label: 'Alta',
    classes: 'border-red-700/60 bg-red-950/60 text-red-200',
  },
  MÉDIA: {
    label: 'Média',
    classes: 'border-amber-700/60 bg-amber-950/50 text-amber-200',
  },
  BAIXA: {
    label: 'Baixa',
    classes: 'border-stone-700 bg-stone-800/80 text-stone-300',
  },
};

export const ALIGNMENT_BADGE_CLASSES: Record<string, string> = {
  vermelho: 'border-red-700/60 bg-red-950/60 text-red-200',
  azul: 'border-blue-700/60 bg-blue-950/60 text-blue-200',
  amarelo: 'border-amber-700/60 bg-amber-950/60 text-amber-200',
  verde: 'border-emerald-700/60 bg-emerald-950/60 text-emerald-200',
  neutro: 'border-stone-700 bg-stone-800/80 text-stone-300',
};

export function getCanonBadgeMeta(status: string): CanonStatusMeta {
  if (isValidCanonStatus(status)) {
    return CANON_STATUS_META[status];
  }
  return {
    key: 'INCERTO',
    label: status,
    description: '',
    badgeColor: '#6b7280',
  };
}

export function formatIsoDateTimePt(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function dispatchPrefillUpdate(detail: PrefillUpdateEventDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<PrefillUpdateEventDetail>('alberon:prefill-update', {
      detail,
    })
  );
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
