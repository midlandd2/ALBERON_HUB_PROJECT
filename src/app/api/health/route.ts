import { NextResponse } from 'next/server';
import { getApiDeps, handleApiError } from '@/lib/api/context';

export async function GET() {
  try {
    const deps = await getApiDeps();
    const docsAdapter =
      deps.env.AUTH_MODE === 'google-oauth' ||
      Boolean(deps.env.GOOGLE_CLIENT_ID && deps.env.GOOGLE_CLIENT_SECRET)
        ? 'google-oauth'
        : 'local-cli';

    return NextResponse.json({
      ok: true,
      authMode: deps.env.AUTH_MODE,
      storageDriver: deps.env.STORAGE_DRIVER,
      docsAdapter,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
