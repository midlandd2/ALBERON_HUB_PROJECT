import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { maps } from '@/db/schema';
import {
  EntityNotFoundError,
  generateRegionOrCityVisual,
} from '@/lib/ai/image-generator';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
  parseJsonBody,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';

const GenerateMapSchema = z.object({
  entityId: z.string().trim().min(1),
  kind: z.enum(['region', 'city_panorama']),
  parentMapId: z.string().trim().min(1).optional(),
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

    const body = await parseJsonBody(req, GenerateMapSchema);

    if (body.parentMapId) {
      const [parentRow] = await deps.db
        .select({ id: maps.id })
        .from(maps)
        .where(
          and(eq(maps.id, body.parentMapId), eq(maps.worldId, world.id))
        )
        .limit(1);
      if (!parentRow) {
        throw new HttpError(
          404,
          `Parent map "${body.parentMapId}" not found in world`
        );
      }
    }

    try {
      const generatedMap = await generateRegionOrCityVisual({
        db: deps.db,
        storage: deps.storage,
        worldId: world.id,
        entityId: body.entityId,
        kind: body.kind,
        parentMapId: body.parentMapId,
        aiClient: deps.imageGeneratorClient,
      });

      return NextResponse.json({ map: generatedMap }, { status: 201 });
    } catch (err) {
      if (err instanceof EntityNotFoundError) {
        throw err;
      }
      throw new HttpError(
        502,
        `Gemini image generation failed: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  } catch (error) {
    return handleApiError(error);
  }
}
