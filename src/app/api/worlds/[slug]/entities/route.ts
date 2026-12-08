import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { entities } from '@/db/schema';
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
    const typeFilter = searchParams.get('type')?.trim() || null;
    const canonFilter = searchParams.get('canonStatus')?.trim() || null;
    const qFilter = searchParams.get('q')?.trim().toLowerCase() || null;
    const secretOnlyParam = searchParams.get('secretOnly')?.trim().toLowerCase();

    const rows = await deps.db
      .select()
      .from(entities)
      .where(eq(entities.worldId, world.id))
      .orderBy(asc(entities.name));

    const filtered = rows
      .map((row) => ({
        id: row.id,
        worldId: row.worldId,
        type: row.type,
        slug: row.slug,
        name: row.name,
        aliases: safeJsonParse<string[]>(row.aliasesJson, []),
        summary: row.summary,
        hubNotesMd: row.hubNotesMd,
        canonStatus: row.canonStatus,
        isSecret: Boolean(row.isSecret),
        updatedAt: row.updatedAt,
      }))
      .filter((item) => {
        if (typeFilter && item.type !== typeFilter) return false;
        if (canonFilter && item.canonStatus !== canonFilter) return false;
        if (secretOnlyParam === 'true' && !item.isSecret) return false;
        if (secretOnlyParam === 'false' && item.isSecret) return false;
        if (qFilter) {
          const haystack = [
            item.name,
            item.slug,
            item.summary,
            item.hubNotesMd,
            ...item.aliases,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(qFilter)) return false;
        }
        return true;
      });

    return NextResponse.json({ entities: filtered });
  } catch (error) {
    return handleApiError(error);
  }
}
