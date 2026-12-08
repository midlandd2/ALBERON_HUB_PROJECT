import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { entities, mapRegions } from '@/db/schema';
import { safeJsonParse } from '@/lib/ai/extractor';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
  parseJsonBody,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';

const PointSchema = z.tuple([
  z.number().finite().min(0).max(1000),
  z.number().finite().min(0).max(1000),
]);

const PatchRegionSchema = z.object({
  points: z.array(PointSchema).optional(),
  colorKey: z.string().trim().min(1).optional(),
  label: z.string().optional(),
  entityId: z.string().trim().min(1).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ slug: string; id: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug, id } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const [existing] = await deps.db
      .select()
      .from(mapRegions)
      .where(and(eq(mapRegions.id, id), eq(mapRegions.worldId, world.id)))
      .limit(1);

    if (!existing) {
      throw new HttpError(404, `Map region "${id}" not found`);
    }

    const body = await parseJsonBody(req, PatchRegionSchema);

    if (body.points !== undefined) {
      const minPoints = existing.geometryType === 'polygon' ? 3 : 2;
      if (body.points.length < minPoints) {
        throw new HttpError(
          400,
          `${existing.geometryType} requires at least ${minPoints} points`
        );
      }
    }

    if (body.entityId) {
      const [entityRow] = await deps.db
        .select({ id: entities.id })
        .from(entities)
        .where(
          and(eq(entities.id, body.entityId), eq(entities.worldId, world.id))
        )
        .limit(1);
      if (!entityRow) {
        throw new HttpError(
          404,
          `Entity "${body.entityId}" not found in world`
        );
      }
    }

    const nextPointsJson =
      body.points !== undefined
        ? JSON.stringify(body.points)
        : existing.pointsJson;

    await deps.db
      .update(mapRegions)
      .set({
        pointsJson: nextPointsJson,
        colorKey: body.colorKey ?? existing.colorKey,
        label: body.label ?? existing.label,
        entityId:
          body.entityId !== undefined ? body.entityId : existing.entityId,
      })
      .where(and(eq(mapRegions.id, id), eq(mapRegions.worldId, world.id)));

    const [updated] = await deps.db
      .select()
      .from(mapRegions)
      .where(eq(mapRegions.id, id))
      .limit(1);

    return NextResponse.json({
      region: {
        ...updated,
        points: safeJsonParse<Array<[number, number]>>(updated.pointsJson, []),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ slug: string; id: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug, id } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const [existing] = await deps.db
      .select({ id: mapRegions.id })
      .from(mapRegions)
      .where(and(eq(mapRegions.id, id), eq(mapRegions.worldId, world.id)))
      .limit(1);

    if (!existing) {
      throw new HttpError(404, `Map region "${id}" not found`);
    }

    await deps.db
      .delete(mapRegions)
      .where(and(eq(mapRegions.id, id), eq(mapRegions.worldId, world.id)));

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
