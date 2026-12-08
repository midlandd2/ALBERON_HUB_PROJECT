# Feature Specification: Alberon Hub (v1)

**Feature Branch**: `001-alberon-hub`  
**Created**: 2026-12-08  
**Status**: Approved Design  
**Input**: User design approved in `docs/superpowers/specs/2026-12-07-alberon-hub-design.md`

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Living Update Box & 1-Click Sync to Hub + Google Docs (Priority: P1)

As the author/GM of Alberon, I want to type a freeform natural-language update (e.g., adding a new city to a region with lore details, or pasting a post-session summary) into a single universal input bar, inspect an AI-generated 1-click preview card showing Hub/map changes, canon warnings, and the exact Google Docs writes across 1 or more bound Docs, and confirm once so both the Hub and Google Docs update atomically without touching my prose in `Aba 1`.

**Why this priority**: Easy, low-friction updating that fans out to the right places and updates the world immediately is the primary reason for building a custom hub instead of editing scattered files manually.

**Independent Test**: Submit a freeform update naming an existing region and a new settlement in `POST /api/worlds/alberon/updates/analyze`, review the generated `sync_proposal` with `doc_writes[]`, approve via `POST /api/worlds/alberon/proposals/[id]/apply`, and verify the new entity, relation, era state, unplaced map marker, and `[HUB-ENTRY:...]` append in the target Doc's `Registros do Hub` tab.

**Acceptance Scenarios**:

1. **Given** an existing region (e.g., `Blackwood`) and a bound `Atlas de Alberon (Hub)` Doc, **When** the user submits *"Adicionar cidade portuária Porto Branco na costa oeste de Blackwood, sob domínio da Hoste de Zothar em 84 E.E."*, **Then** the system proposes a new `settlement` (`Porto Branco`), a `located_in` relation to `Blackwood`, an `entity_era_state` with `azul` alignment for `84 E.E.`, an `UNPLACED` map marker, and a `[HUB-ENTRY:...]` block targeting `Atlas de Alberon (Hub)`.
2. **Given** a multi-topic update (e.g., a Session 8 recap that also answers Open Question #02), **When** the AI extracts the proposal, **Then** the single Preview Card displays `1:N` per-Doc writes (e.g., `ALBERON (SESSÕES)` + `Questões em Aberto de Alberon`) that the user can edit inline before approving.
3. **Given** an update contradicting a `CONFIRMADO` fact (e.g., claiming a deceased character appears alive without resurrection), **When** the Preview Card renders, **Then** a canon conflict warning is surfaced prominently and no gap is silently rewritten.

---

### User Story 2 - Hybrid Live Map with Polygons, Routes, Time-Slider & On-Demand Art (Priority: P1)

As the GM opening the Hub before or after a session, I want an interactive map over the `ALBERON 84 E.E.` illustration where known cities start positioned and draggable, unlocated cities sit in a "Posicionar no Mapa" tray, I can draw and edit region boundary polygons and roads/maritime routes directly on the map, scrub a discrete era/session time-slider to watch political control change in real time, and trigger on-demand AI generation of regional sub-maps or city panoramas grounded in confirmed lore.

**Why this priority**: Visual, tactile feedback—seeing regions, alliances, cities, and borders change immediately as lore grows—is the core visual experience of the hub.

**Independent Test**: Open `/worlds/alberon/atlas`, drag a pin to new `(x_norm, y_norm)` coordinates, draw a boundary polygon and maritime route, scrub the time-slider from pre-`84 E.E.` to `84 E.E. - Sessão 1` and `84 E.E. - Sessão 7`, and trigger `POST /api/worlds/alberon/maps/generate` (with mocked or live Gemini image client) to verify the child map appears linked to its region.

**Acceptance Scenarios**:

1. **Given** the base `ALBERON 84 E.E.` map (`L.CRS.Simple`), **When** the user opens the Atlas view, **Then** the ~15–20 locations illustrated on the map render as draggable faction-colored pins, while unlocated places (*Arkha-Dum*, *Sino da Lua*, *Norgüm*, *Turnarus*, *Oatgrave*, or newly added cities) appear in the **"Posicionar no Mapa"** tray until clicked/dragged onto the canvas.
2. **Given** the map edit toolbar, **When** the user draws a new polygon (region/faction zone) or polyline (road/sea route) and drags vertices, **Then** `map_regions` persists directly to the Hub database without creating an unnecessary Google Doc write.
3. **Given** `entity_era_states` spanning `Antes de 84 E.E.`, `84 E.E. - Sessão 1`, and `84 E.E. - Sessão 7`, **When** the user moves the time-slider across those discrete checkpoints, **Then** `Stonehaven` transitions from `azul` (Hoste de Zothar) to `vermelho` (Império Talosiano) at Session 1, and `Turnarus`/`Oatgrave` reflect imperial occupation by Session 7.
4. **Given** a region or settlement card with confirmed/campaign facts, **When** the user clicks **"Gerar/Atualizar Arte da Região"**, **Then** the server builds a lore-grounded prompt, saves the generated image via `StorageAdapter`, and registers a drill-down child map in `maps`.

---

### User Story 3 - Bidirectional Google Docs Sync Across All 14 Active Canon Docs (Priority: P2)

As the author who frequently edits directly inside Google Docs, I want all 14 existing Alberon Google Docs, the 3 PDF-promoted Docs (`Calendário Gariano e Protocolo de Cânone`, `Cairus e o Pentáculo`, `Questões em Aberto de Alberon`), and `Atlas de Alberon (Hub)` linked so clicking "Sincronizar Docs" detects additions, edits, and deletions in `Aba 1` and proposes Hub updates via the 1-click Preview Card while ignoring already-applied `[HUB-ENTRY:...]` blocks.

**Why this priority**: Google Docs are the ultimate source of truth; without reliable pull reconciliation and anti-loop markers, the Hub would quickly drift stale or duplicate entries.

**Independent Test**: Modify `last_synced_text` vs. simulated `Aba 1` content (including a `[HUB-ENTRY:<known-uuid>]` block in `Registros do Hub` and a real lore edit/removal in `Aba 1`), run `POST /api/worlds/alberon/sync/pull`, and verify only the `Aba 1` diff produces a `PENDING` `GOOGLE_DOC_DIFF` proposal without looping or deleting DB rows before approval.

**Acceptance Scenarios**:

1. **Given** a Google Doc whose `Registros do Hub` tab contains a `[HUB-ENTRY:<uuid>]` already recorded in `sync_audit_log`, **When** Fluxo B runs, **Then** that entry is ignored and generates zero duplicate proposals.
2. **Given** an edit or deletion made directly in `Aba 1` of one of the 14 active canon Docs, **When** Fluxo B runs, **Then** it generates a `GOOGLE_DOC_DIFF` Preview Card proposing updates or archival of affected `entity_sources` / `entities` without silently deleting records prior to confirmation.

---

### User Story 4 - Connected Encyclopedia with Multi-Source Provenance & Canon Badges (Priority: P2)

As a GM preparing a session, I want to browse and search Regions, Settlements, Factions, Characters, Races, Religions, Sessions, and Lore Topics, seeing consolidated excerpts per source Google Doc, typed relationships (including Cairus Pentacle lineages), `Protocolo de Cânone` badges, `Segredo de Campanha` indicators, era history, and a "Sugerir edição" button that pre-fills the Living Update Box.

**Why this priority**: Fast, trustworthy lookup at the start of a session depends on structured cross-linked records with clear canon certainty and secret flags.

**Independent Test**: Search `/worlds/alberon/encyclopedia` for `Lisolett` or `Cairus`, open the entity detail page, verify `entity_sources` provenance, `entity_relations` links, `CAMPANHA` / `CONFIRMADO` badges, `is_secret` tag, and click "Sugerir edição" to confirm navigation/pre-fill into the Living Update Box.

**Acceptance Scenarios**:

1. **Given** an entity referenced across multiple Docs (e.g., `Stonehaven` in `ALBERON (SESSÕES)` and `ONESHOT`), **When** viewing its Encyclopedia page, **Then** each Doc's excerpt appears distinctly under `entity_sources` alongside `hub_notes_md` from `Registros do Hub`.
2. **Given** a secret lore item (`is_secret = true`, e.g., Folha de Prata + Culto de Plaxus alliance), **When** viewing its card or timeline entry, **Then** it displays an explicit **Segredo de Campanha** badge.

---

### User Story 5 - Garian Calendar Timeline & Open Questions Tracker (Priority: P3)

As the author fleshing out world history between sessions, I want a chronological timeline supporting the Garian Calendar (12x30 months, 6-day civic week, 5/6 Dias da Concordância, Regra de Metmor leap rule, 4 display formats, plus undated/era-only events) alongside an Open Questions panel (Section 10) where clicking "Responder no Hub" opens the Living Update Box linked to that question.

**Why this priority**: Preserving chronological order (including deliberately undated eras) and systematically closing open lore gaps turns worldbuilding notes into playable continuity.

**Independent Test**: Run unit calculations on `14/06/23 E.E.` -> `Ofício, 14 de Ceifa de 23 E.E.` and leap rule on `84 E.E.` (`366` days) vs `128 E.E.` (`365` days); filter Open Questions by `ALTA` priority and click "Responder no Hub" to pre-link `question_updates` in a proposal.

**Acceptance Scenarios**:

1. **Given** a numeric Garian date `14/06/23 E.E.`, **When** formatted by the calendar engine, **Then** it computes `Ofício` (day 2 of the 6-day civic week), month `Ceifa`, and renders `Completa`, `Civil`, `Numérica`, and `Apenas o ano` formats accurately.
2. **Given** an open question (`code: "02"`, `priority: "ALTA"`, `status: "EM_ABERTO"`), **When** answered via the Living Update Box and approved, **Then** `open_questions.status` updates to `RESPONDIDA` (or `PARCIAL`) and `Questões em Aberto de Alberon` receives a `[HUB-ENTRY:...]` record.

---

### User Story 6 - Multi-World Isolation & Local-to-Cloud Portability (Priority: P3)

As the creator testing Alberon locally today and planning to access the Hub from mobile or invite friends later, I want every record scoped by `world_id` and external integrations abstracted behind environment-configured adapters (`libSQL`, `StorageAdapter`, `DocsSyncAdapter`, `AUTH_MODE=local|google-oauth`) so deploying to the cloud requires zero domain or UI rewrites.

**Why this priority**: Prevents throwing away the v1 prototype when moving to cloud/mobile access (Option A + B).

**Independent Test**: Create a second test world via `POST /api/worlds`, verify Alberon queries return zero records from the second world, and verify `LocalFsStorage` rejects path traversal (`../`) while `S3R2Storage` and `GoogleOAuthSyncAdapter` instantiate cleanly from env configuration.

**Acceptance Scenarios**:

1. **Given** two worlds (`alberon` and `test-world`) in the database, **When** querying `/api/worlds/alberon/entities`, **Then** only `alberon` records are returned.
2. **Given** `AUTH_MODE=google-oauth` and `ALLOWED_EMAILS=midlandd2@gmail.com`, **When** an unauthenticated user or non-allowlisted email hits a protected route, **Then** the server returns `401` or `403`.

---

### Edge Cases

- **Partial failure in `1:N` multi-Doc writes:** If a proposal writes to 2 Google Docs and Doc #2 fails due to network/rate limit, `sync_proposal_doc_writes` marks Doc #1 `APPLIED` (storing its `doc_revision_after` and `HUB-ENTRY` UUID) and Doc #2 `FAILED`, allowing safe idempotent retry of only Doc #2 without duplicating Doc #1.
- **Unplaced or ambiguous coordinates:** A new settlement created without explicit coordinates enters with `placement_status = UNPLACED` rather than guessing random coordinates.
- **Invalid or missing `HUB-ENTRY` tab:** If a bound Google Doc lacks a `Registros do Hub` tab, `DocsSyncAdapter` creates that secondary tab via Docs API/CLI before appending—never touching `Tab 1`.
- **Undated or era-only historical events:** Events in `Era dos Dragões` or `Eras Intermediárias` without years/months sort deterministically by `(era.sort_order, year NULLS FIRST, sequence_order)` and display `SEM DATA` / `Apenas era` without fabricating dates.
- **Storage path traversal:** Requests to `/api/assets/[...key]` containing `..` or absolute segments outside the asset root MUST return `400`/`403`.
- **Local CLI vs. OAuth unavailability:** In `AUTH_MODE=local`, if `GOOGLE_CLIENT_ID` is unset, `DocsSyncAdapter` falls back to `LocalCliSyncAdapter` (`gdocs`/`gdrive`); if neither OAuth tokens nor CLI auth exist, Sync routes return an actionable `502`/`401` status rather than crashing the app.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST store all domain entities, maps, timeline events, relations, open questions, and doc bindings scoped by `world_id` with per-world configurable calendars, eras, canon statuses, and faction alignment palettes.
- **FR-002**: System MUST provide a universal Living Update Box that sends freeform text plus the world's entity index and canon protocol to Gemini (`@google/genai` with strict JSON schema) to extract entities, relations, era states, timeline events, question updates, canon alerts, and `1:N` `doc_writes`.
- **FR-003**: System MUST persist every extracted Hub update or pulled Google Doc diff as a `PENDING` `sync_proposal` rendered in a 1-click Preview Card where the user can inspect, edit, approve, or reject changes before any database mutation or Google Doc write occurs.
- **FR-004**: System MUST NEVER modify, reformat, or overwrite `Tab 1` (`Aba 1`) of any bound Google Doc; all Hub writes MUST target a dedicated `Registros do Hub` tab (or `Atlas de Alberon (Hub)`) using deterministic `### [HUB-ENTRY:<uuid> | <iso> | <canon_status>] <title>` headers.
- **FR-005**: System MUST support `1:N` multi-Doc atomic-style application via `sync_proposal_doc_writes` and `sync_audit_log`, enabling idempotent retries of failed Doc writes without duplicating succeeded ones.
- **FR-006**: System MUST support Fluxo B (`POST /api/worlds/[slug]/sync/pull`) checking `modifiedTime`/`headRevisionId`, ignoring known `[HUB-ENTRY:<uuid>]` blocks recorded in `sync_audit_log`, diffing `Aba 1` against `last_synced_text`, and proposing additions, updates, or archival via the 1-click Preview Card.
- **FR-007**: System MUST render an interactive Leaflet `L.CRS.Simple` map using normalized `0..1000` coordinates over the `ALBERON 84 E.E.` base map image (extracted from PDF p. 20) and regional/panoramic child maps.
- **FR-008**: System MUST pre-seed draggable initial coordinates for locations explicitly illustrated on `ALBERON 84 E.E.` while placing unlocated canon places and newly created coordinate-less settlements into a **"Posicionar no Mapa"** staging tray.
- **FR-009**: System MUST allow users to draw new region boundary polygons and road/sea route polylines, drag/edit vertices, assign colors/entities, and save pin/polygon/route geometry directly to `map_markers` / `map_regions` without requiring a Google Doc write.
- **FR-010**: System MUST provide a discrete Map Time-Slider stepping across ordered `(era.sort_order, year, sequence_order)` checkpoints (including intra-year session milestones in `84 E.E.`) that updates pin and zone colors from `entity_era_states`.
- **FR-011**: System MUST provide an on-demand AI visual generation action for regions and settlements grounded solely in confirmed/campaign facts of that entity, storing output via `StorageAdapter` and registering a child map in `maps`.
- **FR-012**: System MUST maintain a connected Encyclopedia preserving per-Doc excerpts in `entity_sources`, Hub additions in `hub_notes_md`, typed `entity_relations`, `canon_status` badges (`CONFIRMADO`, `INFERIDO`, `TRADIÇÃO`, `INCERTO`, `CAMPANHA`), `is_secret` flags, and a "Sugerir edição" flow routed through the Living Update Box.
- **FR-013**: System MUST implement the configurable Garian Calendar engine (12x30 months, 6-day civic week `Alvor..Convívio`, 5 Dias da Concordância + `Dia das Estrelas` via Metmor rule `year % 4 === 0 && year % 128 !== 0`, 4 date formats, and undated/era-only sorting).
- **FR-014**: System MUST provide an Open Questions Tracker (`ALTA`/`MÉDIA`/`BAIXA`, `EM_ABERTO`/`PARCIAL`/`RESPONDIDA`) with a "Responder no Hub" action linking the question to the Living Update Box.
- **FR-015**: System MUST ingest all 14 existing Google Docs in `midlandd2@gmail.com` as `active_canon`, promote the 3 non-conflicting PDF extras (`Calendário Gariano e Protocolo de Cânone`, `Cairus e o Pentáculo`, `Questões em Aberto de Alberon`) plus `Atlas de Alberon (Hub)` into Google Docs in folder `1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5`, and resolve all PDF-vs-Docs conflicts in favor of Google Docs.
- **FR-016**: System MUST abstract database (`@libsql/client` + Drizzle), asset storage (`LocalFsStorage` + `S3R2Storage`), Google Docs sync (`LocalCliSyncAdapter` + `GoogleOAuthSyncAdapter`), and auth (`AUTH_MODE=local|google-oauth` + `ALLOWED_EMAILS`) behind environment configuration for seamless local-to-cloud portability.

### Key Entities

- **World / CalendarSystem / Era**: Multi-world configuration root, calendar rules, and ordered historical eras.
- **Entity / EntitySource / EntityEraState / EntityRelation**: Core encyclopedia record, per-Doc provenance, era/session political control snapshots, and typed relationships.
- **Map / MapMarker / MapRegion**: Hierarchical visual maps, normalized pins (`PLACED`/`UNPLACED`), and drawn boundary polygons / routes.
- **TimelineEvent / OpenQuestion**: Chronological entries (dated or undated) and Section 10 canon backlog items.
- **DocBinding / SyncProposal / SyncProposalDocWrite / SyncAuditLog**: Bidirectional Google Docs metadata, 1-click approval queue, `1:N` Doc write targets, and anti-loop audit history.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Submitting a freeform update in the Living Update Box produces a validated Preview Card and, upon 1-click confirmation, persists to SQLite, updates the `Registros do Hub` tab in the target Google Doc(s), and reflects immediately on the Atlas/region panel without manual page reload.
- **SC-002**: Scrubbing the Map Time-Slider across `Antes de 84 E.E.`, `84 E.E. - Sessão 1`, and `84 E.E. - Sessão 7` visibly updates political faction colors for `Stonehaven`, `Turnarus`, and `Oatgrave` in under 100ms client-side.
- **SC-003**: Drawing/editing a polygon or route and dragging a map pin persists across page reloads via `GET /api/worlds/alberon/atlas` without touching Google Docs.
- **SC-004**: Running Fluxo B sync twice in a row after a Fluxo A write produces **zero** duplicate `sync_proposals` (100% `[HUB-ENTRY:<uuid>]` anti-loop accuracy).
- **SC-005**: Garian Calendar unit tests achieve 100% pass rate on day-of-week math (`14/06/23 E.E.` -> `Ofício`), Metmor leap years (`84 E.E.` = 366, `128 E.E.` = 365), and all 4 date format outputs.
- **SC-006**: All 14 existing active-canon Google Docs, 3 PDF-promoted Docs, `Atlas de Alberon (Hub)`, and extracted PDF visual assets (p. 20 map + p. 22 Cairus panorama) are cleanly seeded and browsable locally inside `C:\Users\Lenovo\Downloads\ALBERON_HUB`, and `npm run build` + `npm test` pass cleanly.

## Assumptions

- Local testing runs on Windows with Node.js `v24.19.0`, `npm`, and `gdocs`/`gdrive` CLIs authenticated to `midlandd2@gmail.com`.
- Users provide `GEMINI_API_KEY` in `.env.local` for live AI extraction and image generation; all unit/integration tests run deterministically with mocked Gemini and Google Docs adapters.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` may be absent during initial local validation (`LocalCliSyncAdapter` bridges local sync) and provided when testing OAuth locally or deploying to cloud (`Option B`).
