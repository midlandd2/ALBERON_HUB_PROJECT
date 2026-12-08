import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ExtractionResultSchema } from '@/lib/ai/schemas';
import {
  getApiDeps,
  getWorldBySlug,
  handleApiError,
  HttpError,
  isAuthMissingTokenError,
  parseJsonBody,
} from '@/lib/api/context';
import { requireWorldSession } from '@/lib/auth/session';
import {
  applyProposal,
  ProposalAlreadyResolvedError,
  ProposalNotFoundError,
} from '@/lib/domain/proposal-applier';

const ApplyProposalBodySchema = z.object({
  editedMutations: ExtractionResultSchema.optional(),
  editedDocWrites: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        proposedDocAppendMd: z.string(),
      })
    )
    .optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string; id: string }> }
) {
  try {
    const deps = await getApiDeps();
    const session = await requireWorldSession(req, deps.env);
    const { slug, id } = await context.params;
    const world = await getWorldBySlug(deps.db, slug);

    const body = await parseJsonBody(req, ApplyProposalBodySchema, {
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
      const result = await applyProposal({
        db: deps.db,
        worldId: world.id,
        proposalId: id,
        docsAdapter,
        editedMutations: body.editedMutations,
        editedDocWrites: body.editedDocWrites,
      });

      if (result.proposalStatus === 'PARTIAL_FAILED') {
        return NextResponse.json(
          {
            ...result,
            error:
              'One or more Google Doc writes failed. Succeeded writes were preserved for idempotent retry.',
          },
          { status: 502 }
        );
      }

      return NextResponse.json(result, { status: 200 });
    } catch (err) {
      if (
        err instanceof ProposalNotFoundError ||
        err instanceof ProposalAlreadyResolvedError ||
        err instanceof HttpError
      ) {
        throw err;
      }
      throw new HttpError(
        isAuthMissingTokenError(err) ? 401 : 502,
        `Failed to apply proposal: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  } catch (error) {
    return handleApiError(error);
  }
}
