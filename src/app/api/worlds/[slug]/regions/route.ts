import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { entities, mapRegions, maps } from '@/db/schema';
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

const CreateRegionSchema = z
  .object({
    mapId: z.string().trim().min(1),
    entityId: z.string().trim().min(1).nullable().optional(),
    geometryType: z.enum(['polygon', 'route']),
    points: z.array(PointSchema),
    colorKey: z.string().trim().min(1),
    label: z.string(),
  })
  .superRefine((val, ctx) => {
    const minPoints = val.geometryType === 'polygon' ? 3 : 2;
    if (val.points.length < minPoints) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['points'],
        message: `${val.geometryType} requires at least ${minPoints} points`,
      });
    }
  });

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const body = await parseJsonBody(req, CreateRegionSchema);

    const [mapRow] = await deps.db
      .select({ id: maps.id })
      .from(maps)
      .where(and(eq(maps.id, body.mapId), eq(maps.worldId, world.id)))
      .limit(1);

    if (!mapRow) {
      throw new HttpError(404, `Map "${body.mapId}" not found in world`);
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

    const regionRow = {
      id: randomUUID(),
      worldId: world.id,
      mapId: body.mapId,
      entityId: body.entityId ?? null,
      geometryType: body.geometryType,
      pointsJson: JSON.stringify(body.points),
      colorKey: body.colorKey,
      label: body.label,
    };

    await deps.db.insert(mapRegions).values(regionRow);

    return NextResponse.json(
      {
        region: {
          ...regionRow,
          points: body.points,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
