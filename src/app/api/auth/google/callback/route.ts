import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { oauthTokens } from '@/db/schema';
import { getApiDeps, handleApiError } from '@/lib/api/context';
import {
  AuthError,
  createSignedSessionCookie,
  OAUTH_STATE_COOKIE_NAME,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
} from '@/lib/auth/session';
import { decryptOAuthTokens, encryptOAuthTokens } from '@/lib/docs-sync';
import { getAllowedEmails } from '@/lib/env';

export async function GET(req: NextRequest) {
  try {
    const deps = await getApiDeps();
    const params = req.nextUrl.searchParams;
    const oauthError = params.get('error');
    const code = params.get('code');
    const state = params.get('state');

    if (oauthError) {
      throw new AuthError(401, `Google OAuth denied: ${oauthError}`);
    }
    if (!code) {
      throw new AuthError(401, 'Missing authorization code');
    }

    const cookies = parseCookieHeader(req.headers.get('cookie'));
    const expectedState = cookies[OAUTH_STATE_COOKIE_NAME];
    if (!state || !expectedState || state !== expectedState) {
      throw new AuthError(401, 'Invalid or missing OAuth state');
    }

    const oauthClient = deps.createOAuthClient(deps.env);
    let tokens;
    try {
      const tokenRes = await oauthClient.getToken(code);
      tokens = tokenRes.tokens;
    } catch (err) {
      throw new AuthError(
        401,
        `Failed to exchange OAuth authorization code: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }

    oauthClient.setCredentials(tokens);
    const rawEmail = await oauthClient.getUserEmail();
    if (!rawEmail || !rawEmail.trim()) {
      throw new AuthError(401, 'Google account email could not be verified');
    }

    const email = rawEmail.trim().toLowerCase();
    const allowedEmails = getAllowedEmails(deps.env);
    if (!allowedEmails.includes(email)) {
      throw new AuthError(
        403,
        `Account "${email}" is not in ALLOWED_EMAILS.`
      );
    }

    const existingRows = await deps.db
      .select()
      .from(oauthTokens)
      .where(eq(oauthTokens.accountEmail, email))
      .limit(1);

    let mergedTokens = tokens;
    if (existingRows[0] && !tokens.refresh_token) {
      try {
        const previous = decryptOAuthTokens(
          existingRows[0].encryptedTokensJson,
          deps.env.SESSION_SECRET
        );
        mergedTokens = {
          ...tokens,
          refresh_token: previous.refresh_token ?? tokens.refresh_token,
        };
      } catch {
        // Ignore undecryptable prior payload and store fresh tokens.
      }
    }

    const encrypted = encryptOAuthTokens(mergedTokens, deps.env.SESSION_SECRET);
    const now = new Date().toISOString();

    if (existingRows[0]) {
      await deps.db
        .update(oauthTokens)
        .set({
          encryptedTokensJson: encrypted,
          updatedAt: now,
        })
        .where(eq(oauthTokens.id, existingRows[0].id));
    } else {
      await deps.db.insert(oauthTokens).values({
        id: randomUUID(),
        accountEmail: email,
        encryptedTokensJson: encrypted,
        updatedAt: now,
      });
    }

    const sessionToken = createSignedSessionCookie(email, deps.env.SESSION_SECRET);
    const response = NextResponse.redirect(new URL('/', req.url), {
      status: 302,
    });
    response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
      secure: deps.env.GOOGLE_REDIRECT_URI.startsWith('https://'),
    });
    response.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
