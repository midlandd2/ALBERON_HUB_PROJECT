import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { getEnv } from '@/lib/env';
import * as schema from './schema';

export type AppDatabase = LibSQLDatabase<typeof schema> & {
  $client: Client;
};

function ensureLocalFileDirectory(url: string): void {
  if (!url.startsWith('file:')) {
    return;
  }
  const filePath = url.slice('file:'.length);
  if (!filePath || filePath === ':memory:' || filePath.startsWith(':memory:')) {
    return;
  }
  const normalized =
    process.platform === 'win32' && /^\/[A-Za-z]:/.test(filePath)
      ? filePath.slice(1)
      : filePath;
  const parentDir = path.dirname(normalized);
  if (parentDir && parentDir !== '.') {
    mkdirSync(parentDir, { recursive: true });
  }
}

export function createDb(url: string, authToken?: string): AppDatabase {
  ensureLocalFileDirectory(url);
  const client = createClient({
    url,
    authToken: authToken || undefined,
  });
  return drizzle(client, { schema });
}

const SCHEMA_DDL_STATEMENTS: readonly string[] = [
  'PRAGMA foreign_keys = ON',
  `CREATE TABLE IF NOT EXISTS worlds (
    id TEXT PRIMARY KEY NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    owner_email TEXT NOT NULL,
    canon_protocol_json TEXT NOT NULL,
    faction_palette_json TEXT NOT NULL,
    drive_folder_id TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS calendar_systems (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL UNIQUE REFERENCES worlds(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    months_json TEXT NOT NULL,
    weekdays_json TEXT NOT NULL,
    intercalary_days_json TEXT NOT NULL,
    leap_rule_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS eras (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    start_note TEXT,
    end_note TEXT
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS eras_world_code_idx ON eras (world_id, code)`,
  `CREATE INDEX IF NOT EXISTS eras_world_sort_idx ON eras (world_id, sort_order)`,
  `CREATE TABLE IF NOT EXISTS entities (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    slug TEXT NOT NULL,
    name TEXT NOT NULL,
    aliases_json TEXT NOT NULL DEFAULT '[]',
    summary TEXT NOT NULL DEFAULT '',
    hub_notes_md TEXT NOT NULL DEFAULT '',
    canon_status TEXT NOT NULL,
    is_secret INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS entities_world_slug_idx ON entities (world_id, slug)`,
  `CREATE INDEX IF NOT EXISTS entities_world_type_idx ON entities (world_id, type)`,
  `CREATE TABLE IF NOT EXISTS doc_bindings (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    google_doc_id TEXT NOT NULL,
    title TEXT NOT NULL,
    role TEXT NOT NULL,
    default_entity_types_json TEXT NOT NULL,
    hub_tab_id TEXT,
    hub_tab_title TEXT NOT NULL DEFAULT 'Registros do Hub',
    last_revision_id TEXT,
    last_modified_time TEXT,
    last_synced_hash TEXT,
    last_synced_text TEXT
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS doc_bindings_world_doc_idx ON doc_bindings (world_id, google_doc_id)`,
  `CREATE TABLE IF NOT EXISTS entity_sources (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    doc_binding_id TEXT NOT NULL REFERENCES doc_bindings(id) ON DELETE CASCADE,
    excerpt_md TEXT NOT NULL,
    canon_status TEXT NOT NULL,
    last_reconciled_hash TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS entity_sources_entity_doc_idx ON entity_sources (entity_id, doc_binding_id)`,
  `CREATE TABLE IF NOT EXISTS timeline_events (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    era_id TEXT NOT NULL REFERENCES eras(id) ON DELETE CASCADE,
    year INTEGER,
    month_index INTEGER,
    day INTEGER,
    sequence_order INTEGER NOT NULL DEFAULT 0,
    date_precision TEXT NOT NULL,
    date_display TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    canon_status TEXT NOT NULL,
    is_secret INTEGER NOT NULL DEFAULT 0,
    linked_entities_json TEXT NOT NULL,
    source_ref TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS entity_era_states (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    era_id TEXT NOT NULL REFERENCES eras(id) ON DELETE CASCADE,
    year_from INTEGER,
    year_to INTEGER,
    month_index INTEGER,
    day INTEGER,
    timeline_milestone_id TEXT REFERENCES timeline_events(id) ON DELETE SET NULL,
    sequence_order INTEGER NOT NULL DEFAULT 0,
    controlling_faction_id TEXT REFERENCES entities(id) ON DELETE SET NULL,
    alignment_color_key TEXT NOT NULL,
    status_label TEXT NOT NULL,
    notes TEXT,
    canon_status TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS entity_era_states_lookup_idx ON entity_era_states (world_id, entity_id, era_id, sequence_order)`,
  `CREATE TABLE IF NOT EXISTS entity_relations (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    from_entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    to_entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    relation_type TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    canon_status TEXT NOT NULL,
    is_secret INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS maps (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    parent_map_id TEXT REFERENCES maps(id) ON DELETE SET NULL,
    region_entity_id TEXT REFERENCES entities(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    asset_key TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    era_id TEXT REFERENCES eras(id) ON DELETE SET NULL,
    year_snapshot INTEGER,
    generated_by_ai INTEGER NOT NULL DEFAULT 0,
    prompt_snapshot TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS map_markers (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    map_id TEXT NOT NULL REFERENCES maps(id) ON DELETE CASCADE,
    entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    x_norm REAL,
    y_norm REAL,
    placement_status TEXT NOT NULL,
    icon_type TEXT NOT NULL DEFAULT 'city',
    override_color_key TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS map_regions (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    map_id TEXT NOT NULL REFERENCES maps(id) ON DELETE CASCADE,
    entity_id TEXT REFERENCES entities(id) ON DELETE SET NULL,
    geometry_type TEXT NOT NULL,
    points_json TEXT NOT NULL,
    color_key TEXT NOT NULL DEFAULT 'neutro',
    label TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS open_questions (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    code TEXT,
    category TEXT NOT NULL,
    priority TEXT NOT NULL,
    status TEXT NOT NULL,
    question TEXT NOT NULL,
    why_it_matters TEXT NOT NULL,
    answer_summary TEXT,
    linked_entities_json TEXT NOT NULL,
    source_doc_id TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sync_proposals (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    origin TEXT NOT NULL,
    raw_input TEXT NOT NULL,
    proposed_mutations_json TEXT NOT NULL,
    canon_conflicts_json TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    resolved_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sync_proposal_doc_writes (
    id TEXT PRIMARY KEY NOT NULL,
    proposal_id TEXT NOT NULL REFERENCES sync_proposals(id) ON DELETE CASCADE,
    target_doc_id TEXT NOT NULL,
    target_tab_title TEXT NOT NULL DEFAULT 'Registros do Hub',
    hub_entry_uuid TEXT NOT NULL,
    proposed_doc_append_md TEXT NOT NULL,
    apply_status TEXT NOT NULL,
    doc_revision_after TEXT,
    error_message TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sync_audit_log (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    proposal_id TEXT NOT NULL REFERENCES sync_proposals(id) ON DELETE CASCADE,
    applied_summary TEXT NOT NULL,
    results_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS oauth_tokens (
    id TEXT PRIMARY KEY NOT NULL,
    account_email TEXT NOT NULL UNIQUE,
    encrypted_tokens_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
];

export async function ensureSchema(
  target: Client | { $client: Client }
): Promise<void> {
  const client = '$client' in target ? target.$client : target;
  for (const statement of SCHEMA_DDL_STATEMENTS) {
    await client.execute(statement);
  }
}

const globalForDb = globalThis as unknown as {
  __alberonHubDb?: AppDatabase;
  __alberonHubDbUrl?: string;
};

export function getDb(): AppDatabase {
  const env = getEnv();
  if (!globalForDb.__alberonHubDb || globalForDb.__alberonHubDbUrl !== env.DATABASE_URL) {
    globalForDb.__alberonHubDb = createDb(
      env.DATABASE_URL,
      env.DATABASE_AUTH_TOKEN
    );
    globalForDb.__alberonHubDbUrl = env.DATABASE_URL;
  }
  return globalForDb.__alberonHubDb;
}
