import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { syncProposals } from '@/db/schema';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string; id: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug, id } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const [proposal] = await deps.db
      .select()
      .from(syncProposals)
      .where(
        and(eq(syncProposals.id, id), eq(syncProposals.worldId, world.id))
      )
      .limit(1);

    if (!proposal) {
      throw new HttpError(404, `Sync proposal "${id}" not found`);
    }

    if (proposal.status !== 'PENDING') {
      throw new HttpError(
        409,
        `Proposal "${id}" has already been resolved (${proposal.status})`
      );
    }

    const now = new Date().toISOString();
    await deps.db
      .update(syncProposals)
      .set({
        status: 'REJECTED',
        resolvedAt: now,
      })
      .where(
        and(eq(syncProposals.id, id), eq(syncProposals.worldId, world.id))
      );

    return NextResponse.json({
      proposal: {
        id: proposal.id,
        status: 'REJECTED',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
