import { z } from 'zod';

const emptyToUndefined = (val: unknown): unknown => {
  if (typeof val === 'string' && val.trim() === '') {
    return undefined;
  }
  return val;
};

const envSchema = z.object({
  DATABASE_URL: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .default('file:C:/Users/Lenovo/Downloads/ALBERON_HUB/data/alberon-hub.db')
  ),
  DATABASE_AUTH_TOKEN: z.preprocess(emptyToUndefined, z.string().optional()),
  STORAGE_DRIVER: z.preprocess(
    emptyToUndefined,
    z.enum(['local', 's3']).default('local')
  ),
  LOCAL_ASSETS_DIR: z.preprocess(
    emptyToUndefined,
    z.string().default('C:/Users/Lenovo/Downloads/ALBERON_HUB/data/assets')
  ),
  S3_ENDPOINT: z.preprocess(emptyToUndefined, z.string().optional()),
  S3_BUCKET: z.preprocess(emptyToUndefined, z.string().optional()),
  S3_ACCESS_KEY_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  S3_SECRET_ACCESS_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  AUTH_MODE: z.preprocess(
    emptyToUndefined,
    z.enum(['local', 'google-oauth']).default('local')
  ),
  ALLOWED_EMAILS: z.preprocess(
    emptyToUndefined,
    z.string().default('midlandd2@gmail.com')
  ),
  SESSION_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().default('alberon-hub-local-dev-session-secret-change-me')
  ),
  GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  GEMINI_TEXT_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().default('gemini-2.5-flash')
  ),
  GEMINI_IMAGE_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().default('gemini-2.5-flash-image')
  ),
  GOOGLE_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  GOOGLE_CLIENT_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),
  GOOGLE_REDIRECT_URI: z.preprocess(
    emptyToUndefined,
    z.string().default('http://localhost:3000/api/auth/google/callback')
  ),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function getEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  return envSchema.parse(source);
}

export function getAllowedEmails(env: EnvConfig = getEnv()): string[] {
  return env.ALLOWED_EMAILS.split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}
