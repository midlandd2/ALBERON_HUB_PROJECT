# Data Model: Alberon Hub (v1)

All domain tables live in `src/db/schema.ts` using Drizzle ORM (`sqliteTable` over `@libsql/client`). Every domain table includes `world_id` referencing `worlds.id` (`ON DELETE CASCADE`).

---

## Core Configuration Tables

### 1. `worlds`
- `id` (`text`, PK, UUID)
- `slug` (`text`, unique, not null — e.g. `"alberon"`)
- `name` (`text`, not null — e.g. `"Alberon"`)
- `owner_email` (`text`, not null)
- `canon_protocol_json` (`text`, JSON — array of `{ key, label, description, badgeColor }`)
- `faction_palette_json` (`text`, JSON — map of alignment keys e.g. `vermelho`, `azul`, `amarelo`, `verde`, `neutro` to `{ label, hex }`)
- `drive_folder_id` (`text`, nullable)
- `created_at` (`text`, ISO-8601, not null)

### 2. `calendar_systems`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`, unique)
- `name` (`text`, not null — e.g. `"Calendário Gariano"`)
- `months_json` (`text`, JSON — 12 months `{ index, name, season, days: 30 }`)
- `weekdays_json` (`text`, JSON — 6 weekdays `["Alvor", "Ofício", "Mercado", "Conselho", "Vigília", "Convívio"]`)
- `intercalary_days_json` (`text`, JSON — 5 base Dias da Concordância + leap day `"Estrelas"`)
- `leap_rule_json` (`text`, JSON — `{ divisibleBy: 4, exceptDivisibleBy: 128 }`)

### 3. `eras`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `code` (`text`, not null — e.g. `"E.I."`, `"E.A."`, `"E.F.A."`, `"E.P."`, `"E.E."`)
- `name` (`text`, not null)
- `sort_order` (`integer`, not null)
- `start_note` (`text`, nullable)
- `end_note` (`text`, nullable)
- **Index:** `unique(world_id, code)`, `index(world_id, sort_order)`

---

## Encyclopedia & Temporal State Tables

### 4. `entities`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `type` (`text`, enum: `'region' | 'settlement' | 'faction' | 'character' | 'race' | 'religion' | 'session' | 'artifact' | 'lore_topic'`, not null)
- `slug` (`text`, not null)
- `name` (`text`, not null)
- `aliases_json` (`text`, JSON `string[]`, default `'[]'`)
- `summary` (`text`, not null, default `''`)
- `hub_notes_md` (`text`, not null, default `''` — consolidated Hub-approved notes from `Registros do Hub`)
- `canon_status` (`text`, enum: `'CONFIRMADO' | 'INFERIDO' | 'TRADIÇÃO' | 'INCERTO' | 'CAMPANHA'`, not null)
- `is_secret` (`integer` boolean, not null, default `0`)
- `updated_at` (`text`, ISO-8601, not null)
- **Index:** `unique(world_id, slug)`, `index(world_id, type)`

### 5. `entity_sources`
Tracks per-Google-Doc excerpts so entities spanning multiple Docs never overwrite one another's source provenance.
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `entity_id` (`text`, FK -> `entities.id`, `ON DELETE CASCADE`)
- `doc_binding_id` (`text`, FK -> `doc_bindings.id`, `ON DELETE CASCADE`)
- `excerpt_md` (`text`, not null)
- `canon_status` (`text`, not null)
- `last_reconciled_hash` (`text`, not null)
- **Index:** `unique(entity_id, doc_binding_id)`

### 6. `entity_era_states`
Powers the Hybrid Live Map Time-Slider across eras, years, and intra-year session milestones.
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `entity_id` (`text`, FK -> `entities.id`, `ON DELETE CASCADE`)
- `era_id` (`text`, FK -> `eras.id`)
- `year_from` (`integer`, nullable — null = era-wide)
- `year_to` (`integer`, nullable — null = ongoing from `year_from`)
- `month_index` (`integer`, nullable)
- `day` (`integer`, nullable)
- `timeline_milestone_id` (`text`, nullable, FK -> `timeline_events.id`, `ON DELETE SET NULL`)
- `sequence_order` (`integer`, not null, default `0` — monotonic checkpoint order within `(era_id, year_from)`)
- `controlling_faction_id` (`text`, nullable, FK -> `entities.id`, `ON DELETE SET NULL`)
- `alignment_color_key` (`text`, not null — `'vermelho' | 'azul' | 'amarelo' | 'verde' | 'neutro'`)
- `status_label` (`text`, not null — e.g. `"Ocupação imperial"`, `"Independente"`)
- `notes` (`text`, nullable)
- `canon_status` (`text`, not null)
- **Index:** `index(world_id, entity_id, era_id, sequence_order)`

### 7. `entity_relations`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `from_entity_id` (`text`, FK -> `entities.id`, `ON DELETE CASCADE`)
- `to_entity_id` (`text`, FK -> `entities.id`, `ON DELETE CASCADE`)
- `relation_type` (`text`, not null — e.g. `'located_in'`, `'controlled_by'`, `'parent_of'`, `'married_to'`, `'member_of'`, `'ally_of'`, `'rival_of'`)
- `metadata_json` (`text`, JSON, default `'{}'`)
- `canon_status` (`text`, not null)
- `is_secret` (`integer` boolean, not null, default `0`)

---

## Hybrid Live Map Tables

### 8. `maps`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `parent_map_id` (`text`, nullable self-FK)
- `region_entity_id` (`text`, nullable, FK -> `entities.id`, `ON DELETE SET NULL`)
- `kind` (`text`, enum: `'continent' | 'region' | 'city_panorama'`, not null)
- `title` (`text`, not null)
- `asset_key` (`text`, not null)
- `width` (`integer`, not null)
- `height` (`integer`, not null)
- `era_id` (`text`, nullable, FK -> `eras.id`)
- `year_snapshot` (`integer`, nullable)
- `generated_by_ai` (`integer` boolean, not null, default `0`)
- `prompt_snapshot` (`text`, nullable)

### 9. `map_markers`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `map_id` (`text`, FK -> `maps.id`, `ON DELETE CASCADE`)
- `entity_id` (`text`, FK -> `entities.id`, `ON DELETE CASCADE`)
- `x_norm` (`real`, nullable — `0..1000` when `PLACED`)
- `y_norm` (`real`, nullable — `0..1000` when `PLACED`)
- `placement_status` (`text`, enum: `'PLACED' | 'UNPLACED'`, not null)
- `icon_type` (`text`, not null, default `'city'`)
- `override_color_key` (`text`, nullable)
- **Validation Rule:** If `placement_status === 'PLACED'`, `x_norm` and `y_norm` MUST be finite numbers in `[0, 1000]`.
- **State Transition:** `UNPLACED` ↔ `PLACED` (via drag/click placement or resetting to tray).

### 10. `map_regions`
Stores interactive boundary polygons and road/sea route polylines drawn on `L.CRS.Simple`.
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `map_id` (`text`, FK -> `maps.id`, `ON DELETE CASCADE`)
- `entity_id` (`text`, nullable, FK -> `entities.id`, `ON DELETE SET NULL`)
- `geometry_type` (`text`, enum: `'polygon' | 'route'`, not null)
- `points_json` (`text`, JSON `Array<[number, number]>` in `0..1000` `[x, y]` normalized space, min 3 pts for `polygon`, min 2 pts for `route`)
- `color_key` (`text`, not null, default `'neutro'`)
- `label` (`text`, not null, default `''`)

---

## Timeline & Open Questions Tables

### 11. `timeline_events`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `era_id` (`text`, FK -> `eras.id`)
- `year` (`integer`, nullable)
- `month_index` (`integer`, nullable — `1..12` or `13` for Concordância)
- `day` (`integer`, nullable)
- `sequence_order` (`integer`, not null, default `0`)
- `date_precision` (`text`, enum: `'FULL' | 'CIVIL' | 'YEAR_ONLY' | 'ERA_ONLY' | 'UNDATED'`, not null)
- `date_display` (`text`, not null)
- `title` (`text`, not null)
- `description` (`text`, not null)
- `canon_status` (`text`, not null)
- `is_secret` (`integer` boolean, not null, default `0`)
- `linked_entities_json` (`text`, JSON `string[]`)
- `source_ref` (`text`, nullable)

### 12. `open_questions`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `code` (`text`, nullable — e.g. `"02"`, `"04"`, `"10"`)
- `category` (`text`, not null)
- `priority` (`text`, enum: `'ALTA' | 'MÉDIA' | 'BAIXA'`, not null)
- `status` (`text`, enum: `'EM_ABERTO' | 'PARCIAL' | 'RESPONDIDA'`, not null)
- `question` (`text`, not null)
- `why_it_matters` (`text`, not null)
- `answer_summary` (`text`, nullable)
- `linked_entities_json` (`text`, JSON `string[]`)
- `source_doc_id` (`text`, nullable)
- **State Transition:** `EM_ABERTO` → `PARCIAL` → `RESPONDIDA` (reopenable if needed via proposal).

---

## Bidirectional Google Docs Sync & Auth Tables

### 13. `doc_bindings`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `google_doc_id` (`text`, not null)
- `title` (`text`, not null)
- `role` (`text`, enum: `'active_canon' | 'promoted_pdf' | 'hub_atlas'`, not null)
- `default_entity_types_json` (`text`, JSON `string[]`)
- `hub_tab_id` (`text`, nullable)
- `hub_tab_title` (`text`, not null, default `'Registros do Hub'`)
- `last_revision_id` (`text`, nullable)
- `last_modified_time` (`text`, nullable)
- `last_synced_hash` (`text`, nullable)
- `last_synced_text` (`text`, nullable)
- **Index:** `unique(world_id, google_doc_id)`

### 14. `sync_proposals`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `origin` (`text`, enum: `'HUB_INPUT' | 'GOOGLE_DOC_DIFF' | 'QUESTION_RESOLUTION'`, not null)
- `raw_input` (`text`, not null)
- `proposed_mutations_json` (`text`, JSON — validated `ProposedMutations`)
- `canon_conflicts_json` (`text`, JSON — `CanonConflict[]`)
- `status` (`text`, enum: `'PENDING' | 'APPROVED' | 'REJECTED'`, not null)
- `created_at` (`text`, ISO-8601, not null)
- `resolved_at` (`text`, nullable)
- **State Transition:** `PENDING` → `APPROVED` | `REJECTED`.

### 15. `sync_proposal_doc_writes`
Supports `1:N` multi-Doc fan-out and idempotent partial-failure recovery per Google Doc.
- `id` (`text`, PK)
- `proposal_id` (`text`, FK -> `sync_proposals.id`, `ON DELETE CASCADE`)
- `target_doc_id` (`text`, not null — Google Doc ID)
- `target_tab_title` (`text`, not null, default `'Registros do Hub'`)
- `hub_entry_uuid` (`text`, not null)
- `proposed_doc_append_md` (`text`, not null)
- `apply_status` (`text`, enum: `'PENDING' | 'APPLIED' | 'FAILED'`, not null)
- `doc_revision_after` (`text`, nullable)
- `error_message` (`text`, nullable)

### 16. `sync_audit_log`
- `id` (`text`, PK)
- `world_id` (`text`, FK -> `worlds.id`)
- `proposal_id` (`text`, FK -> `sync_proposals.id`)
- `applied_summary` (`text`, not null)
- `results_json` (`text`, JSON — applied `hub_entry_uuid`s, entity IDs, revisions)
- `created_at` (`text`, ISO-8601, not null)

### 17. `oauth_tokens`
- `id` (`text`, PK)
- `account_email` (`text`, unique, not null)
- `encrypted_tokens_json` (`text`, not null)
- `updated_at` (`text`, ISO-8601, not null)
