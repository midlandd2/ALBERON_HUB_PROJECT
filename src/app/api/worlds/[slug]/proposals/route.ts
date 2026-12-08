import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import {
  docBindings,
  syncAuditLog,
  syncProposalDocWrites,
  syncProposals,
} from '@/db/schema';
import { safeJsonParse } from '@/lib/ai/extractor';
import type {
  CanonConflict,
  ExtractionResult,
  SyncProposalWithWrites,
} from '@/lib/ai/schemas';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';

const ProposalStatusFilterSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED']);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const statusParam = req.nextUrl.searchParams.get('status')?.trim() || null;
    if (statusParam) {
      const parsed = ProposalStatusFilterSchema.safeParse(statusParam);
      if (!parsed.success) {
        throw new HttpError(
          400,
          `Invalid proposal status "${statusParam}". Expected PENDING | APPROVED | REJECTED`
        );
      }
    }

    const proposalRows = await deps.db
      .select()
      .from(syncProposals)
      .where(
        statusParam
          ? and(
              eq(syncProposals.worldId, world.id),
              eq(
                syncProposals.status,
                statusParam as 'PENDING' | 'APPROVED' | 'REJECTED'
              )
            )
          : eq(syncProposals.worldId, world.id)
      )
      .orderBy(desc(syncProposals.createdAt));

    const proposalIds = proposalRows.map((p) => p.id);
    const writeRows =
      proposalIds.length > 0
        ? await deps.db
            .select()
            .from(syncProposalDocWrites)
            .where(inArray(syncProposalDocWrites.proposalId, proposalIds))
        : [];

    const writesByProposal = new Map<string, typeof writeRows>();
    for (const write of writeRows) {
      const list = writesByProposal.get(write.proposalId) ?? [];
      list.push(write);
      writesByProposal.set(write.proposalId, list);
    }

    const proposals: SyncProposalWithWrites[] = proposalRows.map((row) => ({
      id: row.id,
      worldId: row.worldId,
      origin: row.origin,
      rawInput: row.rawInput,
      proposedMutations: safeJsonParse<ExtractionResult>(
        row.proposedMutationsJson,
        {
          summary: '',
          entitiesToUpsert: [],
          eraStates: [],
          relations: [],
          timelineEvents: [],
          questionUpdates: [],
          canonConflicts: [],
          docWrites: [],
        }
      ),
      canonConflicts: safeJsonParse<CanonConflict[]>(
        row.canonConflictsJson,
        []
      ),
      status: row.status,
      createdAt: row.createdAt,
      resolvedAt: row.resolvedAt,
      docWrites: writesByProposal.get(row.id) ?? [],
    }));

    const [auditRows, bindingRows] = await Promise.all([
      deps.db
        .select()
        .from(syncAuditLog)
        .where(eq(syncAuditLog.worldId, world.id))
        .orderBy(desc(syncAuditLog.createdAt)),
      deps.db
        .select({
          id: docBindings.id,
          worldId: docBindings.worldId,
          googleDocId: docBindings.googleDocId,
          title: docBindings.title,
          role: docBindings.role,
          hubTabId: docBindings.hubTabId,
          hubTabTitle: docBindings.hubTabTitle,
          lastRevisionId: docBindings.lastRevisionId,
          lastModifiedTime: docBindings.lastModifiedTime,
          lastSyncedHash: docBindings.lastSyncedHash,
        })
        .from(docBindings)
        .where(eq(docBindings.worldId, world.id)),
    ]);

    const auditLog = auditRows.map((row) => ({
      id: row.id,
      worldId: row.worldId,
      proposalId: row.proposalId,
      appliedSummary: row.appliedSummary,
      results: safeJsonParse<Record<string, unknown>>(row.resultsJson, {}),
      createdAt: row.createdAt,
    }));

    return NextResponse.json({
      proposals,
      auditLog,
      docBindings: bindingRows,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
