import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
  isAuthMissingTokenError,
  parseJsonBody,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';
import { pullDocsForWorld } from '@/lib/domain/sync-puller';

const SyncPullBodySchema = z.object({
  docBindingIds: z.array(z.string().trim().min(1)).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const deps = await getApiDeps();
    const session = await requireWorldSession(req, deps.env);
    const { slug } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const body = await parseJsonBody(req, SyncPullBodySchema, {
      allowEmpty: true,
    });

    let docsAdapter;
    try {
      docsAdapter = deps.getDocsAdapter(session.email);
    } catch (err) {
      throw new HttpError(
        isAuthMissingTokenError(err) ? 401 : 502,
        err instanceof Error ? err.message : String(err)
      );
    }

    try {
      const result = await pullDocsForWorld({
        db: deps.db,
        worldId: world.id,
        docsAdapter,
        docBindingIds: body.docBindingIds,
        aiClient: deps.textExtractorClient,
      });

      return NextResponse.json(result, { status: 200 });
    } catch (err) {
      throw new HttpError(
        isAuthMissingTokenError(err) ? 401 : 502,
        `Google Docs pull failed: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  } catch (error) {
    return handleApiError(error);
  }
}
