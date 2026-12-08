import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

// 1. worlds
export const worlds = sqliteTable('worlds', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  ownerEmail: text('owner_email').notNull(),
  canonProtocolJson: text('canon_protocol_json').notNull(),
  factionPaletteJson: text('faction_palette_json').notNull(),
  driveFolderId: text('drive_folder_id'),
  createdAt: text('created_at').notNull(),
});

// 2. calendar_systems
export const calendarSystems = sqliteTable('calendar_systems', {
  id: text('id').primaryKey(),
  worldId: text('world_id')
    .notNull()
    .unique()
    .references(() => worlds.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  monthsJson: text('months_json').notNull(),
  weekdaysJson: text('weekdays_json').notNull(),
  intercalaryDaysJson: text('intercalary_days_json').notNull(),
  leapRuleJson: text('leap_rule_json').notNull(),
});

// 3. eras
export const eras = sqliteTable(
  'eras',
  {
    id: text('id').primaryKey(),
    worldId: text('world_id')
      .notNull()
      .references(() => worlds.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull(),
    startNote: text('start_note'),
    endNote: text('end_note'),
  },
  (table) => [
    uniqueIndex('eras_world_code_idx').on(table.worldId, table.code),
    index('eras_world_sort_idx').on(table.worldId, table.sortOrder),
  ]
);

// 4. entities
export const entities = sqliteTable(
  'entities',
  {
    id: text('id').primaryKey(),
    worldId: text('world_id')
      .notNull()
      .references(() => worlds.id, { onDelete: 'cascade' }),
    type: text('type', {
      enum: [
        'region',
        'settlement',
        'faction',
        'character',
        'race',
        'religion',
        'session',
        'artifact',
        'lore_topic',
      ],
    }).notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    aliasesJson: text('aliases_json').notNull().default('[]'),
    summary: text('summary').notNull().default(''),
    hubNotesMd: text('hub_notes_md').notNull().default(''),
    canonStatus: text('canon_status', {
      enum: ['CONFIRMADO', 'INFERIDO', 'TRADIÇÃO', 'INCERTO', 'CAMPANHA'],
    }).notNull(),
    isSecret: integer('is_secret').notNull().default(0),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('entities_world_slug_idx').on(table.worldId, table.slug),
    index('entities_world_type_idx').on(table.worldId, table.type),
  ]
);

// 13. doc_bindings (declared before entitySources for direct reference clarity)
export const docBindings = sqliteTable(
  'doc_bindings',
  {
    id: text('id').primaryKey(),
    worldId: text('world_id')
      .notNull()
      .references(() => worlds.id, { onDelete: 'cascade' }),
    googleDocId: text('google_doc_id').notNull(),
    title: text('title').notNull(),
    role: text('role', {
      enum: ['active_canon', 'promoted_pdf', 'hub_atlas'],
    }).notNull(),
    defaultEntityTypesJson: text('default_entity_types_json').notNull(),
    hubTabId: text('hub_tab_id'),
    hubTabTitle: text('hub_tab_title').notNull().default('Registros do Hub'),
    lastRevisionId: text('last_revision_id'),
    lastModifiedTime: text('last_modified_time'),
    lastSyncedHash: text('last_synced_hash'),
    lastSyncedText: text('last_synced_text'),
  },
  (table) => [
    uniqueIndex('doc_bindings_world_doc_idx').on(
      table.worldId,
      table.googleDocId
    ),
  ]
);

// 5. entity_sources
export const entitySources = sqliteTable(
  'entity_sources',
  {
    id: text('id').primaryKey(),
    worldId: text('world_id')
      .notNull()
      .references(() => worlds.id, { onDelete: 'cascade' }),
    entityId: text('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    docBindingId: text('doc_binding_id')
      .notNull()
      .references(() => docBindings.id, { onDelete: 'cascade' }),
    excerptMd: text('excerpt_md').notNull(),
    canonStatus: text('canon_status').notNull(),
    lastReconciledHash: text('last_reconciled_hash').notNull(),
  },
  (table) => [
    uniqueIndex('entity_sources_entity_doc_idx').on(
      table.entityId,
      table.docBindingId
    ),
  ]
);

// 11. timeline_events (declared before entityEraStates for FK reference)
export const timelineEvents = sqliteTable('timeline_events', {
  id: text('id').primaryKey(),
  worldId: text('world_id')
    .notNull()
    .references(() => worlds.id, { onDelete: 'cascade' }),
  eraId: text('era_id')
    .notNull()
    .references(() => eras.id, { onDelete: 'cascade' }),
  year: integer('year'),
  monthIndex: integer('month_index'),
  day: integer('day'),
  sequenceOrder: integer('sequence_order').notNull().default(0),
  datePrecision: text('date_precision', {
    enum: ['FULL', 'CIVIL', 'YEAR_ONLY', 'ERA_ONLY', 'UNDATED'],
  }).notNull(),
  dateDisplay: text('date_display').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  canonStatus: text('canon_status').notNull(),
  isSecret: integer('is_secret').notNull().default(0),
  linkedEntitiesJson: text('linked_entities_json').notNull(),
  sourceRef: text('source_ref'),
});

// 6. entity_era_states
export const entityEraStates = sqliteTable(
  'entity_era_states',
  {
    id: text('id').primaryKey(),
    worldId: text('world_id')
      .notNull()
      .references(() => worlds.id, { onDelete: 'cascade' }),
    entityId: text('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    eraId: text('era_id')
      .notNull()
      .references(() => eras.id, { onDelete: 'cascade' }),
    yearFrom: integer('year_from'),
    yearTo: integer('year_to'),
    monthIndex: integer('month_index'),
    day: integer('day'),
    timelineMilestoneId: text('timeline_milestone_id').references(
      () => timelineEvents.id,
      { onDelete: 'set null' }
    ),
    sequenceOrder: integer('sequence_order').notNull().default(0),
    controllingFactionId: text('controlling_faction_id').references(
      () => entities.id,
      { onDelete: 'set null' }
    ),
    alignmentColorKey: text('alignment_color_key', {
      enum: ['vermelho', 'azul', 'amarelo', 'verde', 'neutro'],
    }).notNull(),
    statusLabel: text('status_label').notNull(),
    notes: text('notes'),
    canonStatus: text('canon_status').notNull(),
  },
  (table) => [
    index('entity_era_states_lookup_idx').on(
      table.worldId,
      table.entityId,
      table.eraId,
      table.sequenceOrder
    ),
  ]
);

// 7. entity_relations
export const entityRelations = sqliteTable('entity_relations', {
  id: text('id').primaryKey(),
  worldId: text('world_id')
    .notNull()
    .references(() => worlds.id, { onDelete: 'cascade' }),
  fromEntityId: text('from_entity_id')
    .notNull()
    .references(() => entities.id, { onDelete: 'cascade' }),
  toEntityId: text('to_entity_id')
    .notNull()
    .references(() => entities.id, { onDelete: 'cascade' }),
  relationType: text('relation_type').notNull(),
  metadataJson: text('metadata_json').notNull().default('{}'),
  canonStatus: text('canon_status').notNull(),
  isSecret: integer('is_secret').notNull().default(0),
});

// 8. maps
export const maps = sqliteTable('maps', {
  id: text('id').primaryKey(),
  worldId: text('world_id')
    .notNull()
    .references(() => worlds.id, { onDelete: 'cascade' }),
  parentMapId: text('parent_map_id').references(
    (): AnySQLiteColumn => maps.id,
    { onDelete: 'set null' }
  ),
  regionEntityId: text('region_entity_id').references(() => entities.id, {
    onDelete: 'set null',
  }),
  kind: text('kind', {
    enum: ['continent', 'region', 'city_panorama'],
  }).notNull(),
  title: text('title').notNull(),
  assetKey: text('asset_key').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  eraId: text('era_id').references(() => eras.id, { onDelete: 'set null' }),
  yearSnapshot: integer('year_snapshot'),
  generatedByAi: integer('generated_by_ai').notNull().default(0),
  promptSnapshot: text('prompt_snapshot'),
});

// 9. map_markers
export const mapMarkers = sqliteTable('map_markers', {
  id: text('id').primaryKey(),
  worldId: text('world_id')
    .notNull()
    .references(() => worlds.id, { onDelete: 'cascade' }),
  mapId: text('map_id')
    .notNull()
    .references(() => maps.id, { onDelete: 'cascade' }),
  entityId: text('entity_id')
    .notNull()
    .references(() => entities.id, { onDelete: 'cascade' }),
  xNorm: real('x_norm'),
  yNorm: real('y_norm'),
  placementStatus: text('placement_status', {
    enum: ['PLACED', 'UNPLACED'],
  }).notNull(),
  iconType: text('icon_type').notNull().default('city'),
  overrideColorKey: text('override_color_key'),
});

// 10. map_regions
export const mapRegions = sqliteTable('map_regions', {
  id: text('id').primaryKey(),
  worldId: text('world_id')
    .notNull()
    .references(() => worlds.id, { onDelete: 'cascade' }),
  mapId: text('map_id')
    .notNull()
    .references(() => maps.id, { onDelete: 'cascade' }),
  entityId: text('entity_id').references(() => entities.id, {
    onDelete: 'set null',
  }),
  geometryType: text('geometry_type', {
    enum: ['polygon', 'route'],
  }).notNull(),
  pointsJson: text('points_json').notNull(),
  colorKey: text('color_key').notNull().default('neutro'),
  label: text('label').notNull().default(''),
});

// 12. open_questions
export const openQuestions = sqliteTable('open_questions', {
  id: text('id').primaryKey(),
  worldId: text('world_id')
    .notNull()
    .references(() => worlds.id, { onDelete: 'cascade' }),
  code: text('code'),
  category: text('category').notNull(),
  priority: text('priority', {
    enum: ['ALTA', 'MÉDIA', 'BAIXA'],
  }).notNull(),
  status: text('status', {
    enum: ['EM_ABERTO', 'PARCIAL', 'RESPONDIDA'],
  }).notNull(),
  question: text('question').notNull(),
  whyItMatters: text('why_it_matters').notNull(),
  answerSummary: text('answer_summary'),
  linkedEntitiesJson: text('linked_entities_json').notNull(),
  sourceDocId: text('source_doc_id'),
});

// 14. sync_proposals
export const syncProposals = sqliteTable('sync_proposals', {
  id: text('id').primaryKey(),
  worldId: text('world_id')
    .notNull()
    .references(() => worlds.id, { onDelete: 'cascade' }),
  origin: text('origin', {
    enum: ['HUB_INPUT', 'GOOGLE_DOC_DIFF', 'QUESTION_RESOLUTION'],
  }).notNull(),
  rawInput: text('raw_input').notNull(),
  proposedMutationsJson: text('proposed_mutations_json').notNull(),
  canonConflictsJson: text('canon_conflicts_json').notNull(),
  status: text('status', {
    enum: ['PENDING', 'APPROVED', 'REJECTED'],
  }).notNull(),
  createdAt: text('created_at').notNull(),
  resolvedAt: text('resolved_at'),
});

// 15. sync_proposal_doc_writes
export const syncProposalDocWrites = sqliteTable('sync_proposal_doc_writes', {
  id: text('id').primaryKey(),
  proposalId: text('proposal_id')
    .notNull()
    .references(() => syncProposals.id, { onDelete: 'cascade' }),
  targetDocId: text('target_doc_id').notNull(),
  targetTabTitle: text('target_tab_title').notNull().default('Registros do Hub'),
  hubEntryUuid: text('hub_entry_uuid').notNull(),
  proposedDocAppendMd: text('proposed_doc_append_md').notNull(),
  applyStatus: text('apply_status', {
    enum: ['PENDING', 'APPLIED', 'FAILED'],
  }).notNull(),
  docRevisionAfter: text('doc_revision_after'),
  errorMessage: text('error_message'),
});

// 16. sync_audit_log
export const syncAuditLog = sqliteTable('sync_audit_log', {
  id: text('id').primaryKey(),
  worldId: text('world_id')
    .notNull()
    .references(() => worlds.id, { onDelete: 'cascade' }),
  proposalId: text('proposal_id')
    .notNull()
    .references(() => syncProposals.id, { onDelete: 'cascade' }),
  appliedSummary: text('applied_summary').notNull(),
  resultsJson: text('results_json').notNull(),
  createdAt: text('created_at').notNull(),
});

// 17. oauth_tokens
export const oauthTokens = sqliteTable('oauth_tokens', {
  id: text('id').primaryKey(),
  accountEmail: text('account_email').notNull().unique(),
  encryptedTokensJson: text('encrypted_tokens_json').notNull(),
  updatedAt: text('updated_at').notNull(),
});
