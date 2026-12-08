export type GarianDateFormat = 'FULL' | 'CIVIL' | 'NUMERIC' | 'YEAR_ONLY';

export type DatePrecision =
  | 'FULL'
  | 'CIVIL'
  | 'NUMERIC'
  | 'YEAR_ONLY'
  | 'ERA_ONLY'
  | 'UNDATED';

export interface CalendarMonthConfig {
  index: number;
  name: string;
  season: string;
  days: number;
}

export interface IntercalaryDayConfig {
  order: number;
  name: string;
  theme: string;
  leapOnly?: boolean;
}

export interface LeapRuleConfig {
  divisibleBy: number;
  exceptDivisibleBy: number;
}

export interface CalendarSystemConfig {
  name: string;
  months: CalendarMonthConfig[];
  weekdays: string[];
  intercalaryDays: IntercalaryDayConfig[];
  leapRule: LeapRuleConfig;
}

export interface WorldDateInput {
  eraCode: string;
  year?: number | null;
  monthIndex?: number | null;
  day?: number | null;
  precision: DatePrecision;
}

export interface TimelineSortable {
  eraId?: string | null;
  eraCode?: string | null;
  year?: number | null;
  monthIndex?: number | null;
  day?: number | null;
  sequenceOrder?: number | null;
}

export type EraOrderMap = Record<string, number> | Map<string, number>;

/**
 * Evaluates the configurable Metmor-style leap rule for an integer year.
 */
export function isLongYear(
  year: number,
  rule: CalendarSystemConfig['leapRule']
): boolean {
  if (!Number.isInteger(year) || rule.divisibleBy <= 0) {
    return false;
  }
  if (year % rule.divisibleBy !== 0) {
    return false;
  }
  if (rule.exceptDivisibleBy > 0 && year % rule.exceptDivisibleBy === 0) {
    return false;
  }
  return true;
}

/**
 * Returns total days in the given year (month days plus active intercalary days).
 */
export function daysInYear(year: number, config: CalendarSystemConfig): number {
  const monthDays = config.months.reduce((sum, month) => sum + month.days, 0);
  const longYear = isLongYear(year, config.leapRule);
  const intercalaryCount = config.intercalaryDays.filter(
    (entry) => !entry.leapOnly || longYear
  ).length;
  return monthDays + intercalaryCount;
}

/**
 * Computes the civic weekday name for a standard month day (1..30).
 * Because 30 is divisible by 6 and intercalary days sit outside the civic week,
 * weekdayIndex = (day - 1) % weekdays.length holds for every month.
 */
export function getWeekdayName(
  day: number,
  config: CalendarSystemConfig
): string | null {
  if (
    !Number.isInteger(day) ||
    day < 1 ||
    day > 30 ||
    config.weekdays.length === 0
  ) {
    return null;
  }
  const weekdayIndex = (day - 1) % config.weekdays.length;
  return config.weekdays[weekdayIndex] ?? null;
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Formats a world date according to precision and GarianDateFormat without fabricating missing components.
 */
export function formatWorldDate(
  input: WorldDateInput,
  format: GarianDateFormat,
  config: CalendarSystemConfig
): string {
  if (input.precision === 'UNDATED') {
    return 'Sem data';
  }

  const eraSuffix = input.eraCode.trim();
  if (input.precision === 'ERA_ONLY') {
    return eraSuffix || 'Sem data';
  }

  if (input.year == null) {
    return eraSuffix || 'Sem data';
  }

  const yearPart = eraSuffix ? `${input.year} ${eraSuffix}` : `${input.year}`;

  if (input.precision === 'YEAR_ONLY' || format === 'YEAR_ONLY') {
    return yearPart;
  }

  // Month index 13 represents Dias da Concordância (intercalary days outside the civic week).
  if (input.monthIndex === 13) {
    if (input.day != null) {
      if (format === 'NUMERIC') {
        return `${padTwo(input.day)}/13/${yearPart}`;
      }
      const intercalary = config.intercalaryDays.find(
        (entry) => entry.order === input.day
      );
      if (intercalary) {
        return `Dia da Concordância (${intercalary.name}), ${yearPart}`;
      }
      return `Dia da Concordância ${input.day}, ${yearPart}`;
    }
    return `Dias da Concordância, ${yearPart}`;
  }

  const month =
    input.monthIndex != null
      ? config.months.find((entry) => entry.index === input.monthIndex)
      : undefined;

  if (!month) {
    return yearPart;
  }

  if (input.day == null) {
    if (format === 'NUMERIC') {
      return `${padTwo(month.index)}/${yearPart}`;
    }
    return `${month.name}, ${yearPart}`;
  }

  if (format === 'NUMERIC') {
    return `${padTwo(input.day)}/${padTwo(month.index)}/${yearPart}`;
  }

  if (format === 'CIVIL') {
    return `${input.day} de ${month.name}, ${yearPart}`;
  }

  const weekday =
    input.day <= month.days ? getWeekdayName(input.day, config) : null;
  return weekday
    ? `${weekday}, ${input.day} de ${month.name} de ${yearPart}`
    : `${input.day} de ${month.name}, ${yearPart}`;
}

function compareNumberAsc(x: number, y: number): number {
  if (x === y) return 0;
  return x < y ? -1 : 1;
}

function resolveEraOrder(
  item: TimelineSortable,
  eraOrderMap: EraOrderMap
): number {
  const lookup = (key: string | null | undefined): number | undefined => {
    if (!key) return undefined;
    if (eraOrderMap instanceof Map) {
      return eraOrderMap.get(key);
    }
    return Object.prototype.hasOwnProperty.call(eraOrderMap, key)
      ? eraOrderMap[key]
      : undefined;
  };

  return (
    lookup(item.eraId) ?? lookup(item.eraCode) ?? Number.POSITIVE_INFINITY
  );
}

/**
 * Deterministic chronological comparator supporting undated and era-only events.
 * Sorts by (eraOrder, year NULLS FIRST, monthIndex NULLS FIRST, day NULLS FIRST, sequenceOrder).
 */
export function compareTimelineEvents(
  a: TimelineSortable,
  b: TimelineSortable,
  eraOrderMap: EraOrderMap
): number {
  return (
    compareNumberAsc(
      resolveEraOrder(a, eraOrderMap),
      resolveEraOrder(b, eraOrderMap)
    ) ||
    compareNumberAsc(
      a.year ?? Number.NEGATIVE_INFINITY,
      b.year ?? Number.NEGATIVE_INFINITY
    ) ||
    compareNumberAsc(
      a.monthIndex ?? Number.NEGATIVE_INFINITY,
      b.monthIndex ?? Number.NEGATIVE_INFINITY
    ) ||
    compareNumberAsc(
      a.day ?? Number.NEGATIVE_INFINITY,
      b.day ?? Number.NEGATIVE_INFINITY
    ) ||
    compareNumberAsc(a.sequenceOrder ?? 0, b.sequenceOrder ?? 0)
  );
}
