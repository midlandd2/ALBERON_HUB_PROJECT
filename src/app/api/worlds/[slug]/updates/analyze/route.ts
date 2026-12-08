import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { analyzeFreeformUpdate } from '@/lib/ai/extractor';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
  parseJsonBody,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';

const AnalyzeUpdateSchema = z.object({
  text: z.string().trim().min(1, 'Update text must not be empty'),
  linkedQuestionId: z.string().trim().min(1).optional(),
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

    const body = await parseJsonBody(req, AnalyzeUpdateSchema);

    try {
      const proposal = await analyzeFreeformUpdate({
        db: deps.db,
        worldId: world.id,
        text: body.text,
        linkedQuestionId: body.linkedQuestionId,
        aiClient: deps.textExtractorClient,
      });

      return NextResponse.json({ proposal }, { status: 201 });
    } catch (err) {
      throw new HttpError(
        502,
        `Structured lore extraction failed: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  } catch (error) {
    return handleApiError(error);
  }
}
