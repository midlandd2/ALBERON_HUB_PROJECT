import { defineConfig } from 'drizzle-kit';

const dbUrl =
  process.env.DATABASE_URL ??
  'file:C:/Users/Lenovo/Downloads/ALBERON_HUB/data/alberon-hub.db';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'turso',
  dbCredentials: {
    url: dbUrl,
    authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
  },
});
