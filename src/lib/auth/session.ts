import crypto from 'node:crypto';
import { getAllowedEmails, getEnv, type EnvConfig } from '@/lib/env';

export const SESSION_COOKIE_NAME = 'alberon_session';
export const OAUTH_STATE_COOKIE_NAME = 'alberon_oauth_state';
export const DEV_DEFAULT_SESSION_SECRET =
  'alberon-hub-local-dev-session-secret-change-me';
export const MIN_OAUTH_SESSION_SECRET_LENGTH = 32;
const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export class AuthError extends Error {
  readonly status: 401 | 403 | 500;

  constructor(status: 401 | 403 | 500, message: string) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

/**
 * Ensures SESSION_SECRET is strong and non-default whenever Google OAuth is used.
 */
export function assertValidSessionSecretForOAuth(secret: string): void {
  if (
    !secret ||
    secret === DEV_DEFAULT_SESSION_SECRET ||
    secret.length < MIN_OAUTH_SESSION_SECRET_LENGTH
  ) {
    throw new AuthError(
      500,
      `SESSION_SECRET must be at least ${MIN_OAUTH_SESSION_SECRET_LENGTH} characters and must not use the local development default when google-oauth is enabled.`
    );
  }
}

interface SessionPayload {
  email: string;
  iat: number;
  exp: number;
}

function signPayload(payloadB64: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(payloadB64, 'utf8')
    .digest('base64url');
}

/**
 * Parses an HTTP Cookie header string into a key-value map.
 */
export function parseCookieHeader(
  cookieHeader: string | null | undefined
): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }

  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawValue);
    } catch {
      result[key] = rawValue;
    }
  }
  return result;
}

/**
 * Creates an HMAC-SHA256 signed session token for `email`.
 */
export function createSignedSessionCookie(
  email: string,
  secret: string,
  ttlSeconds = DEFAULT_SESSION_TTL_SECONDS
): string {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error('Cannot create session cookie for empty email');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    email: normalizedEmail,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

/**
 * Verifies a signed session token from a Cookie header (or raw token string).
 */
export function readSignedSessionCookie(
  cookieHeader: string | null | undefined,
  secret: string
): { email: string } | null {
  if (!cookieHeader || !secret) {
    return null;
  }

  const parsedCookies = parseCookieHeader(cookieHeader);
  let token = parsedCookies[SESSION_COOKIE_NAME];
  if (!token && !cookieHeader.includes('=')) {
    token = cookieHeader.trim();
  }
  if (!token) {
    return null;
  }

  const dotIndex = token.indexOf('.');
  if (dotIndex <= 0) {
    return null;
  }

  const payloadB64 = token.slice(0, dotIndex);
  const providedSig = token.slice(dotIndex + 1);
  if (!payloadB64 || !providedSig) {
    return null;
  }

  const expectedSig = signPayload(payloadB64, secret);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const rawJson = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const payload = JSON.parse(rawJson) as Partial<SessionPayload>;
    if (
      typeof payload.email !== 'string' ||
      !payload.email.trim() ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSec) {
      return null;
    }
    return { email: payload.email.trim().toLowerCase() };
  } catch {
    return null;
  }
}

/**
 * Enforces world API authentication and allowlist membership.
 * In `AUTH_MODE=local`, falls back to the primary configured local email.
 * In `AUTH_MODE=google-oauth`, throws AuthError(401) if unauthenticated or AuthError(403) if outside ALLOWED_EMAILS.
 */
export async function requireWorldSession(
  req: Request,
  env: EnvConfig = getEnv()
): Promise<{ email: string }> {
  if (env.AUTH_MODE === 'google-oauth') {
    assertValidSessionSecretForOAuth(env.SESSION_SECRET);
  }

  const allowedEmails = getAllowedEmails(env);
  const session = readSignedSessionCookie(
    req.headers.get('cookie'),
    env.SESSION_SECRET
  );

  if (env.AUTH_MODE === 'local') {
    if (session && allowedEmails.includes(session.email.toLowerCase())) {
      return { email: session.email };
    }
    return { email: allowedEmails[0] ?? 'midlandd2@gmail.com' };
  }

  if (!session) {
    throw new AuthError(401, 'Authentication required');
  }

  if (!allowedEmails.includes(session.email.toLowerCase())) {
    throw new AuthError(
      403,
      `Account "${session.email}" is not authorized to access Alberon Hub.`
    );
  }

  return { email: session.email };
}
