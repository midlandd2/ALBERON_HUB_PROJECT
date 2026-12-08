import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { calendarSystems, entities, eras, timelineEvents } from '@/db/schema';
import { safeJsonParse } from '@/lib/ai/extractor';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';
import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import {
  compareTimelineEvents,
  formatWorldDate,
  type CalendarSystemConfig,
  type GarianDateFormat,
} from '@/lib/calendar/garian';

const DateFormatSchema = z.enum(['FULL', 'CIVIL', 'NUMERIC', 'YEAR_ONLY']);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const searchParams = req.nextUrl.searchParams;
    const eraIdFilter = searchParams.get('eraId')?.trim() || null;
    const rawFormat = searchParams.get('format')?.trim() || 'FULL';
    const parsedFormat = DateFormatSchema.safeParse(rawFormat);
    if (!parsedFormat.success) {
      throw new HttpError(
        400,
        `Invalid date format "${rawFormat}". Expected FULL | CIVIL | NUMERIC | YEAR_ONLY`
      );
    }
    const format: GarianDateFormat = parsedFormat.data;

    const [calendarRows, worldEras, eventRows, worldEntities] =
      await Promise.all([
        deps.db
          .select()
          .from(calendarSystems)
          .where(eq(calendarSystems.worldId, world.id))
          .limit(1),
        deps.db
          .select()
          .from(eras)
          .where(eq(eras.worldId, world.id))
          .orderBy(asc(eras.sortOrder)),
        deps.db
          .select()
          .from(timelineEvents)
          .where(eq(timelineEvents.worldId, world.id)),
        deps.db
          .select({ id: entities.id, name: entities.name, slug: entities.slug })
          .from(entities)
          .where(eq(entities.worldId, world.id)),
      ]);

    const calendarConfig: CalendarSystemConfig = calendarRows[0]
      ? {
          name: calendarRows[0].name,
          months: safeJsonParse(
            calendarRows[0].monthsJson,
            ALBERON_GARIAN_CALENDAR.months
          ),
          weekdays: safeJsonParse(
            calendarRows[0].weekdaysJson,
            ALBERON_GARIAN_CALENDAR.weekdays
          ),
          intercalaryDays: safeJsonParse(
            calendarRows[0].intercalaryDaysJson,
            ALBERON_GARIAN_CALENDAR.intercalaryDays
          ),
          leapRule: safeJsonParse(
            calendarRows[0].leapRuleJson,
            ALBERON_GARIAN_CALENDAR.leapRule
          ),
        }
      : ALBERON_GARIAN_CALENDAR;

    const eraById = new Map(worldEras.map((e) => [e.id, e]));
    const eraOrderMap = new Map(worldEras.map((e) => [e.id, e.sortOrder]));
    const entityById = new Map(worldEntities.map((e) => [e.id, e]));

    const filteredEvents = eraIdFilter
      ? eventRows.filter((e) => e.eraId === eraIdFilter)
      : eventRows;

    const sortedEvents = [...filteredEvents].sort((a, b) =>
      compareTimelineEvents(a, b, eraOrderMap)
    );

    const events = sortedEvents.map((evt) => {
      const era = eraById.get(evt.eraId);
      const eraCode = era?.code ?? '';
      const formattedDate = formatWorldDate(
        {
          eraCode,
          year: evt.year,
          monthIndex: evt.monthIndex,
          day: evt.day,
          precision: evt.datePrecision,
        },
        format,
        calendarConfig
      );
      const linkedEntityIds = safeJsonParse<string[]>(
        evt.linkedEntitiesJson,
        []
      );
      return {
        id: evt.id,
        worldId: evt.worldId,
        eraId: evt.eraId,
        eraCode,
        eraName: era?.name ?? '',
        year: evt.year,
        monthIndex: evt.monthIndex,
        day: evt.day,
        sequenceOrder: evt.sequenceOrder,
        datePrecision: evt.datePrecision,
        dateDisplay: evt.dateDisplay,
        formattedDate,
        title: evt.title,
        description: evt.description,
        canonStatus: evt.canonStatus,
        isSecret: Boolean(evt.isSecret),
        linkedEntityIds,
        linkedEntities: linkedEntityIds
          .map((eid) => entityById.get(eid))
          .filter((ent): ent is NonNullable<typeof ent> => Boolean(ent)),
        sourceRef: evt.sourceRef,
      };
    });

    return NextResponse.json({
      eras: worldEras,
      calendar: calendarConfig,
      events,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
