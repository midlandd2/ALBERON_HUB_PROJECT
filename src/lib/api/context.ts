import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { google } from 'googleapis';
import { ZodError, type z, type ZodTypeDef } from 'zod';
import { createDb, ensureSchema, getDb, type AppDatabase } from '@/db';
import { worlds } from '@/db/schema';
import {
  createGeminiTextExtractorClient,
  type TextExtractorClient,
} from '@/lib/ai/extractor';
import {
  createGeminiImageGeneratorClient,
  EntityNotFoundError,
  type ImageGeneratorClient,
} from '@/lib/ai/image-generator';
import { AuthError } from '@/lib/auth/session';
import {
  getDocsSyncAdapter,
  ProtectedProseTabError,
  type DocsSyncAdapter,
  type OAuthCredentialsPayload,
} from '@/lib/docs-sync';
import {
  ProposalAlreadyResolvedError,
  ProposalNotFoundError,
} from '@/lib/domain/proposal-applier';
import { getEnv, type EnvConfig } from '@/lib/env';
import {
  getStorageAdapter,
  PathTraversalError,
  type StorageAdapter,
} from '@/lib/storage';

export const DEFAULT_FACTION_PALETTE: Record<
  string,
  { label: string; hex: string }
> = {
  vermelho: { label: 'Império Talosiano', hex: '#dc2626' },
  azul: { label: 'Hoste de Zothar', hex: '#2563eb' },
  amarelo: { label: 'Aliança Mercantil / Solar', hex: '#d97706' },
  verde: { label: 'Domínios Silvestres / Élfas', hex: '#16a34a' },
  neutro: { label: 'Independente / Neutro', hex: '#6b7280' },
};

export class HttpError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}

export interface OAuthClientLike {
  generateAuthUrl(opts: {
    access_type?: string;
    prompt?: string;
    scope?: string[];
    state?: string;
  }): string;
  getToken(code: string): Promise<{ tokens: OAuthCredentialsPayload }>;
  setCredentials(tokens: OAuthCredentialsPayload): void;
  getUserEmail(): Promise<string | null>;
}

export interface ApiDeps {
  env: EnvConfig;
  db: AppDatabase;
  storage: StorageAdapter;
  getDocsAdapter: (accountEmail?: string) => DocsSyncAdapter;
  textExtractorClient?: TextExtractorClient;
  imageGeneratorClient?: ImageGeneratorClient;
  createOAuthClient: (env: EnvConfig) => OAuthClientLike;
}

export interface ApiDepsOverride {
  env?: EnvConfig;
  db?: AppDatabase;
  storage?: StorageAdapter;
  getDocsAdapter?: (accountEmail?: string) => DocsSyncAdapter;
  textExtractorClient?: TextExtractorClient;
  imageGeneratorClient?: ImageGeneratorClient;
  createOAuthClient?: (env: EnvConfig) => OAuthClientLike;
}

const schemaInitByClient = new WeakMap<object, Promise<void>>();

/**
 * Runs `ensureSchema(db)` at most once per underlying libSQL client connection,
 * guaranteeing `PRAGMA foreign_keys = ON` and DDL are initialized before queries.
 */
export async function getInitializedDb(
  customDb?: AppDatabase
): Promise<AppDatabase> {
  const db = customDb ?? getDb();
  const clientKey = db.$client as unknown as object;
  let initPromise = schemaInitByClient.get(clientKey);
  if (!initPromise) {
    initPromise = ensureSchema(db.$client).catch((err) => {
      schemaInitByClient.delete(clientKey);
      throw err;
    });
    schemaInitByClient.set(clientKey, initPromise);
  }
  await initPromise;
  return db;
}

function createDefaultOAuthClient(env: EnvConfig): OAuthClientLike {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new HttpError(
      500,
      'Google OAuth environment variables (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET) are not configured.'
    );
  }

  const oauth2Client = new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI
  );

  return {
    generateAuthUrl: (opts) => oauth2Client.generateAuthUrl(opts),
    getToken: async (code) => {
      const { tokens } = await oauth2Client.getToken(code);
      return { tokens };
    },
    setCredentials: (tokens) => oauth2Client.setCredentials(tokens),
    getUserEmail: async () => {
      const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
      const res = await oauth2.userinfo.get();
      return res.data.email ?? null;
    },
  };
}

let activeOverride: ApiDepsOverride | null = null;
const cachedDbByUrl = new Map<string, AppDatabase>();

/**
 * Overrides API dependencies (intended for deterministic integration testing).
 */
export function setApiDepsOverride(override: ApiDepsOverride): void {
  activeOverride = override;
}

/**
 * Clears any active API dependency override.
 */
export function clearApiDepsOverride(): void {
  activeOverride = null;
}

/**
 * Resolves runtime or overridden dependencies for API route handlers.
 */
export async function getApiDeps(): Promise<ApiDeps> {
  const env = activeOverride?.env ?? getEnv();

  let db: AppDatabase;
  if (activeOverride?.db) {
    db = await getInitializedDb(activeOverride.db);
  } else if (activeOverride?.env) {
    let envDb = cachedDbByUrl.get(env.DATABASE_URL);
    if (!envDb) {
      envDb = createDb(env.DATABASE_URL, env.DATABASE_AUTH_TOKEN);
      cachedDbByUrl.set(env.DATABASE_URL, envDb);
    }
    db = await getInitializedDb(envDb);
  } else {
    db = await getInitializedDb();
  }

  const storage = activeOverride?.storage ?? getStorageAdapter(env);
  const getDocsAdapter =
    activeOverride?.getDocsAdapter ??
    ((accountEmail?: string) => getDocsSyncAdapter(env, db, accountEmail));

  const textExtractorClient =
    activeOverride?.textExtractorClient ??
    (env.GEMINI_API_KEY
      ? createGeminiTextExtractorClient({
          apiKey: env.GEMINI_API_KEY,
          model: env.GEMINI_TEXT_MODEL,
        })
      : undefined);

  const imageGeneratorClient =
    activeOverride?.imageGeneratorClient ??
    (env.GEMINI_API_KEY
      ? createGeminiImageGeneratorClient({
          apiKey: env.GEMINI_API_KEY,
          model: env.GEMINI_IMAGE_MODEL,
        })
      : undefined);

  const createOAuthClient =
    activeOverride?.createOAuthClient ?? createDefaultOAuthClient;

  return {
    env,
    db,
    storage,
    getDocsAdapter,
    textExtractorClient,
    imageGeneratorClient,
    createOAuthClient,
  };
}

/**
 * Looks up a world by slug or throws HttpError(404).
 */
export async function getWorldBySlug(db: AppDatabase, slug: string) {
  const [world] = await db
    .select()
    .from(worlds)
    .where(eq(worlds.slug, slug))
    .limit(1);

  if (!world) {
    throw new HttpError(404, `World "${slug}" not found`);
  }

  return world;
}

/**
 * Parses and Zod-validates a JSON request body, throwing HttpError(400) on failure.
 */
export async function parseJsonBody<T>(
  req: Request,
  schema: z.ZodType<T, ZodTypeDef, unknown>,
  options: { allowEmpty?: boolean } = {}
): Promise<T> {
  const rawText = await req.text();
  if (!rawText.trim()) {
    if (options.allowEmpty) {
      const emptyParsed = schema.safeParse({});
      if (emptyParsed.success) {
        return emptyParsed.data;
      }
    }
    throw new HttpError(400, 'Request body must be valid JSON');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new HttpError(400, 'Invalid JSON request body');
  }

  const validated = schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new HttpError(400, 'Validation error', validated.error.flatten());
  }
  return validated.data;
}

/**
 * Maps domain, auth, validation, and storage errors into standard JSON responses.
 */
export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }
  if (error instanceof HttpError) {
    return NextResponse.json(
      {
        error: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
      { status: error.status }
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: 'Validation error', details: error.flatten() },
      { status: 400 }
    );
  }
  if (error instanceof PathTraversalError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (
    error instanceof EntityNotFoundError ||
    error instanceof ProposalNotFoundError
  ) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof ProposalAlreadyResolvedError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (error instanceof ProtectedProseTabError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }

  const message =
    error instanceof Error ? error.message : 'Internal server error';
  return NextResponse.json({ error: message }, { status: 500 });
}

export function isAuthMissingTokenError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('no stored oauth tokens') ||
    msg.includes('/api/auth/google/login') ||
    msg.includes('authentication required')
  );
}
