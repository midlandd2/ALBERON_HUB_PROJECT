import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { calendarSystems, worlds } from '@/db/schema';
import { safeJsonParse } from '@/lib/ai/extractor';
import {
  DEFAULT_FACTION_PALETTE,
  getApiDeps,
  handleApiError,
  HttpError,
  parseJsonBody,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';
import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import { DEFAULT_CANON_PROTOCOL } from '@/lib/canon/protocol';

const CreateWorldSchema = z.object({
  name: z.string().trim().min(1),
  slug: z
    .string()
    .trim()
    .min(1)
    .regex(
      /^[a-z0-9-]+$/,
      'Slug must contain only lowercase letters, numbers, and hyphens'
    ),
  calendarName: z.string().trim().min(1).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);

    const rows = await deps.db
      .select()
      .from(worlds)
      .orderBy(asc(worlds.createdAt));

    return NextResponse.json({
      worlds: rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        ownerEmail: row.ownerEmail,
        canonProtocol: safeJsonParse(row.canonProtocolJson, DEFAULT_CANON_PROTOCOL),
        factionPalette: safeJsonParse(
          row.factionPaletteJson,
          DEFAULT_FACTION_PALETTE
        ),
        driveFolderId: row.driveFolderId,
        createdAt: row.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const deps = await getApiDeps();
    const session = await requireWorldSession(req, deps.env);
    const body = await parseJsonBody(req, CreateWorldSchema);

    const [existing] = await deps.db
      .select({ id: worlds.id })
      .from(worlds)
      .where(eq(worlds.slug, body.slug))
      .limit(1);

    if (existing) {
      throw new HttpError(409, `World slug "${body.slug}" already exists`);
    }

    const worldId = randomUUID();
    const now = new Date().toISOString();

    await deps.db.transaction(async (tx) => {
      await tx.insert(worlds).values({
        id: worldId,
        slug: body.slug,
        name: body.name,
        ownerEmail: session.email,
        canonProtocolJson: JSON.stringify(DEFAULT_CANON_PROTOCOL),
        factionPaletteJson: JSON.stringify(DEFAULT_FACTION_PALETTE),
        driveFolderId: null,
        createdAt: now,
      });

      await tx.insert(calendarSystems).values({
        id: randomUUID(),
        worldId,
        name: body.calendarName ?? ALBERON_GARIAN_CALENDAR.name,
        monthsJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.months),
        weekdaysJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.weekdays),
        intercalaryDaysJson: JSON.stringify(
          ALBERON_GARIAN_CALENDAR.intercalaryDays
        ),
        leapRuleJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.leapRule),
      });
    });

    return NextResponse.json(
      {
        world: {
          id: worldId,
          slug: body.slug,
          name: body.name,
          ownerEmail: session.email,
          canonProtocol: DEFAULT_CANON_PROTOCOL,
          factionPalette: DEFAULT_FACTION_PALETTE,
          driveFolderId: null,
          createdAt: now,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
