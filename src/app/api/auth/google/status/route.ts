import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { oauthTokens } from '@/db/schema';
import { getApiDeps, handleApiError } from '@/lib/api/context';
import { readSignedSessionCookie } from '@/lib/auth/session';
import { getAllowedEmails } from '@/lib/env';

export async function GET(req: NextRequest) {
  try {
    const deps = await getApiDeps();
    const allowedEmails = getAllowedEmails(deps.env);
    const session = readSignedSessionCookie(
      req.headers.get('cookie'),
      deps.env.SESSION_SECRET
    );

    let authenticated = false;
    let email: string | null = null;

    if (deps.env.AUTH_MODE === 'google-oauth') {
      if (session && allowedEmails.includes(session.email.toLowerCase())) {
        authenticated = true;
        email = session.email;
      }
    } else {
      authenticated = true;
      email =
        session && allowedEmails.includes(session.email.toLowerCase())
          ? session.email
          : (allowedEmails[0] ?? 'midlandd2@gmail.com');
    }

    const hasOAuthCreds = Boolean(
      deps.env.GOOGLE_CLIENT_ID && deps.env.GOOGLE_CLIENT_SECRET
    );
    const hasTokenRow = email
      ? (
          await deps.db
            .select({ id: oauthTokens.id })
            .from(oauthTokens)
            .where(eq(oauthTokens.accountEmail, email))
            .limit(1)
        ).length > 0
      : false;

    const docsConnected =
      hasTokenRow || (deps.env.AUTH_MODE === 'local' && !hasOAuthCreds);

    return NextResponse.json({
      authenticated,
      email,
      docsConnected,
      mode: deps.env.AUTH_MODE,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
