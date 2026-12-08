import { NextRequest, NextResponse } from 'next/server';
import { getApiDeps, handleApiError, HttpError } from '@/lib/api/context';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  try {
    const deps = await getApiDeps();
    const { key: rawSegments } = await context.params;

    if (!rawSegments || rawSegments.length === 0) {
      throw new HttpError(400, 'Asset key is required');
    }

    const decodedSegments: string[] = [];
    for (const seg of rawSegments) {
      try {
        decodedSegments.push(decodeURIComponent(seg));
      } catch {
        throw new HttpError(400, 'Invalid URL-encoded asset key');
      }
    }

    const key = decodedSegments.join('/');
    const obj = await deps.storage.get(key);
    if (!obj) {
      throw new HttpError(404, 'Asset not found');
    }

    return new NextResponse(new Uint8Array(obj.data), {
      status: 200,
      headers: {
        'Content-Type': obj.contentType,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
