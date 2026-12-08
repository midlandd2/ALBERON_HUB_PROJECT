import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { openQuestions } from '@/db/schema';
import { safeJsonParse } from '@/lib/ai/extractor';
import { getApiDeps, getWorldBySlug, handleApiError } from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const deps = await getApiDeps();
    await requireWorldSession(req, deps.env);
    const { slug } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const searchParams = req.nextUrl.searchParams;
    const priorityFilter = searchParams.get('priority')?.trim() || null;
    const statusFilter = searchParams.get('status')?.trim() || null;

    const rows = await deps.db
      .select()
      .from(openQuestions)
      .where(eq(openQuestions.worldId, world.id))
      .orderBy(asc(openQuestions.code));

    const questions = rows
      .filter((row) => {
        if (priorityFilter && row.priority !== priorityFilter) return false;
        if (statusFilter && row.status !== statusFilter) return false;
        return true;
      })
      .map((row) => ({
        id: row.id,
        worldId: row.worldId,
        code: row.code,
        category: row.category,
        priority: row.priority,
        status: row.status,
        question: row.question,
        whyItMatters: row.whyItMatters,
        answerSummary: row.answerSummary,
        linkedEntities: safeJsonParse<string[]>(row.linkedEntitiesJson, []),
        sourceDocId: row.sourceDocId,
      }));

    return NextResponse.json({ questions });
  } catch (error) {
    return handleApiError(error);
  }
}
