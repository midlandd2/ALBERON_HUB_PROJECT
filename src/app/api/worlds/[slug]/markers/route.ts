import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { mapMarkers } from '@/db/schema';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
  parseJsonBody,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';

const PatchMarkerSchema = z
  .object({
    markerId: z.string().trim().min(1),
    xNorm: z.number().finite().nullable().optional(),
    yNorm: z.number().finite().nullable().optional(),
    placementStatus: z.enum(['PLACED', 'UNPLACED']),
  })
  .superRefine((val, ctx) => {
    if (val.placementStatus === 'PLACED') {
      if (
        val.xNorm === null ||
        val.xNorm === undefined ||
        val.xNorm < 0 ||
        val.xNorm > 1000
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['xNorm'],
          message: 'xNorm must be a finite number in [0, 1000] when PLACED',
        });
      }
      if (
        val.yNorm === null ||
        val.yNorm === undefined ||
        val.yNorm < 0 ||
        val.yNorm > 1000
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['yNorm'],
          message: 'yNorm must be a finite number in [0, 1000] when PLACED',
        });
      }
    }
  });

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const body = await parseJsonBody(req, PatchMarkerSchema);

    const [existing] = await deps.db
      .select()
      .from(mapMarkers)
      .where(
        and(
          eq(mapMarkers.id, body.markerId),
          eq(mapMarkers.worldId, world.id)
        )
      )
      .limit(1);

    if (!existing) {
      throw new HttpError(404, `Map marker "${body.markerId}" not found`);
    }

    const nextX = body.placementStatus === 'PLACED' ? body.xNorm ?? null : null;
    const nextY = body.placementStatus === 'PLACED' ? body.yNorm ?? null : null;

    await deps.db
      .update(mapMarkers)
      .set({
        xNorm: nextX,
        yNorm: nextY,
        placementStatus: body.placementStatus,
      })
      .where(
        and(eq(mapMarkers.id, existing.id), eq(mapMarkers.worldId, world.id))
      );

    const [updated] = await deps.db
      .select()
      .from(mapMarkers)
      .where(eq(mapMarkers.id, existing.id))
      .limit(1);

    return NextResponse.json({ marker: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
