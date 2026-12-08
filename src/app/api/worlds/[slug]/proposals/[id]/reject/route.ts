import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import {
  syncAuditLog,
  syncProposalDocWrites,
  syncProposals,
} from '@/db/schema';
import { safeJsonParse } from '@/lib/ai/extractor';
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

    const [auditRows, appliedDocWrites] = await Promise.all([
      deps.db
        .select({ resultsJson: syncAuditLog.resultsJson })
        .from(syncAuditLog)
        .where(
          and(
            eq(syncAuditLog.worldId, world.id),
            eq(syncAuditLog.proposalId, id)
          )
        ),
      deps.db
        .select({ id: syncProposalDocWrites.id })
        .from(syncProposalDocWrites)
        .where(
          and(
            eq(syncProposalDocWrites.proposalId, id),
            eq(syncProposalDocWrites.applyStatus, 'APPLIED')
          )
        )
        .limit(1),
    ]);

    const hasAppliedDbMutations = auditRows.some((row) => {
      const parsed = safeJsonParse<{ dbMutationsApplied?: boolean }>(
        row.resultsJson,
        {}
      );
      return parsed.dbMutationsApplied === true;
    });

    if (hasAppliedDbMutations || appliedDocWrites.length > 0) {
      throw new HttpError(
        409,
        'Cannot reject a proposal that already has applied DB or Google Doc mutations'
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
