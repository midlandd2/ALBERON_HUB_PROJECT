import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getApiDeps, handleApiError } from '@/lib/api/context';
import {
  assertValidSessionSecretForOAuth,
  OAUTH_STATE_COOKIE_NAME,
} from '@/lib/auth/session';

const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/userinfo.email',
];

export async function GET() {
  try {
    const deps = await getApiDeps();
    assertValidSessionSecretForOAuth(deps.env.SESSION_SECRET);
    const oauthClient = deps.createOAuthClient(deps.env);
    const state = crypto.randomBytes(24).toString('hex');

    const authUrl = oauthClient.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: GOOGLE_OAUTH_SCOPES,
      state,
    });

    const response = NextResponse.redirect(authUrl, { status: 302 });
    response.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 600,
      secure: deps.env.GOOGLE_REDIRECT_URI.startsWith('https://'),
    });
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
