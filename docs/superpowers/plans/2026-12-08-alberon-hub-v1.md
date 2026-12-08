# Alberon Hub (v1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the **Alberon Hub (v1)** multi-world worldbuilding web application inside `C:\Users\Lenovo\Downloads\ALBERON_HUB`, featuring a Universal Living Update Box with 1-click Preview Cards, a Hybrid Live Map (`L.CRS.Simple` + polygons/routes + era/session time-slider + on-demand Gemini art), bidirectional `1+3` Google Docs sync across all 14 active-canon Alberon Docs + 3 PDF-promoted Docs + `Atlas de Alberon (Hub)`, a Connected Encyclopedia, a Garian Calendar Timeline, and an Open Questions Tracker.

**Architecture:** Next.js (App Router) + TypeScript full-stack app running locally on Node.js `v24.19.0` with Drizzle ORM over `@libsql/client` (local SQLite file now, Turso/libSQL in cloud), `StorageAdapter` (local filesystem now, S3/R2 in cloud), `DocsSyncAdapter` (`gdocs`/`gdrive` CLI adapter for frictionless local sync + native `googleapis` OAuth 2.0 for cloud), and `@google/genai` for structured JSON extraction and on-demand map/panorama generation. All domain data is scoped by `world_id`; `Tab 1` (`Aba 1`) prose in Google Docs is strictly read-only from the Hub.

**Tech Stack:** Next.js 15/16 (App Router), React 19, TypeScript 5, Tailwind CSS, Drizzle ORM, `@libsql/client`, Zod, Leaflet (`leaflet` + `react-leaflet`), `@google/genai`, `googleapis`, `@aws-sdk/client-s3`, `pdfjs-dist`, `@napi-rs/canvas`, `pdf-lib`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-alberon-hub-design.md` (and `specs/001-alberon-hub/spec.md`, `specs/001-alberon-hub/data-model.md`, `specs/001-alberon-hub/contracts/rest-api.md`, `specs/001-alberon-hub/contracts/ai-sync-schemas.md`)

## Global Constraints

- All project code, SQLite database (`C:\Users\Lenovo\Downloads\ALBERON_HUB\data\alberon-hub.db`), local image assets (`C:\Users\Lenovo\Downloads\ALBERON_HUB\data\assets`), and docs MUST reside under `C:\Users\Lenovo\Downloads\ALBERON_HUB`.
- Google Docs are the ultimate source of truth; in any conflict with `C:\Users\Lenovo\Downloads\Linha_do_Tempo_Provisoria_de_Alberon_v0.8.4.5.pdf`, Google Docs always win.
- NEVER modify, reformat, or overwrite `Tab 1` (`Aba 1`) of any existing Google Doc; Hub writes MUST go through 1-click user confirmation (`sync_proposals`) and append only to `Registros do Hub` (or `Atlas de Alberon (Hub)`) using `### [HUB-ENTRY:<uuid> | <iso> | <canon_status>] <title>`.
- NEVER auto-fill lore gaps silently; preserve exact `canon_status` (`CONFIRMADO`, `INFERIDO`, `TRADIÇÃO`, `INCERTO`, `CAMPANHA`) and `is_secret` flags.
- Target Google account for Alberon: `midlandd2@gmail.com`; Drive folder `ALBERON`: `1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5`; all 14 existing Docs listed in Spec §5.5 enter as `active_canon`.
- Moving map pins (`map_markers`) and drawing/editing boundary polygons & routes (`map_regions`) persist directly to Hub DB without requiring a Google Doc write.

## Review Focus

1. **Intra-year session transitions & open-ended ranges in `entity_era_states`** — `resolveMapCheckpointState` must order by `(era.sortOrder, year ?? 0, sequenceOrder)` and pick the latest state at or before the active checkpoint without leaking future `84 E.E.` sessions backward (pinned in Task 3).
2. **Partial failure & idempotent retry in `1:N` multi-Doc proposal application** — if Doc 1 succeeds and Doc 2 throws during `applyProposal`, Doc 1 stays `APPLIED` (`docRevisionAfter` saved) and retrying the proposal writes only to Doc 2 without duplicating Doc 1 (pinned in Task 5).
3. **Whitespace normalization & loop immunity in `HUB-ENTRY` parsing** — if Google Docs alters trailing whitespace/newlines around a previously applied `### [HUB-ENTRY:<uuid> ...]` block in `Registros do Hub`, `stripKnownHubEntries` must still strip it so Fluxo B emits zero duplicate proposals while still detecting `Aba 1` edits/deletions (pinned in Task 4 & Task 5).
4. **Asset path traversal & out-of-bounds marker coordinates** — `LocalFsStorage` and `/api/assets/[...key]` must reject `../`, backslash escapes, and null bytes (`400`/`403`), and `PATCH /api/worlds/[slug]/markers` must reject `PLACED` coordinates outside `[0, 1000]` (pinned in Task 3 & Task 6).
5. **Auth allowlist enforcement & `Aba 1` write guard** — `appendToTab` in both `LocalCliSyncAdapter` and `GoogleOAuthSyncAdapter` must throw if `tabId` equals `firstTabId` (`Aba 1`), and `requireWorldSession` under `AUTH_MODE=google-oauth` must return `401` without a session and `403` for non-allowlisted emails (pinned in Task 4 & Task 6).

---

## File Structure

- `package.json`, `tsconfig.json`, `next.config.ts`, `drizzle.config.ts`, `vitest.config.ts`, `.env.example`, `Dockerfile` — Project tooling, build, test, and Option B container config.
- `src/lib/env.ts` — Zod-validated environment configuration (`DATABASE_URL`, `STORAGE_DRIVER`, `AUTH_MODE`, `ALLOWED_EMAILS`, `GEMINI_*`, `GOOGLE_*`).
- `src/db/schema.ts`, `src/db/index.ts` — 17-table multi-world Drizzle SQLite/libSQL schema and client singleton.
- `src/lib/calendar/garian.ts` — Configurable calendar engine (Garian 12x30 months, 6-day civic week, Dias da Concordância, Metmor leap rule, 4 formats, undated sorting).
- `src/lib/canon/protocol.ts` — Canon status metadata, validation, and conflict helpers.
- `src/lib/storage/types.ts`, `src/lib/storage/local-fs.ts`, `src/lib/storage/s3-r2.ts`, `src/lib/storage/index.ts` — `StorageAdapter` implementations and factory.
- `src/lib/domain/checkpoints.ts` — Discrete era/year/session map checkpoint builder and state resolver.
- `src/lib/docs-sync/types.ts`, `src/lib/docs-sync/hub-entry.ts`, `src/lib/docs-sync/diff.ts`, `src/lib/docs-sync/local-cli.ts`, `src/lib/docs-sync/google-oauth.ts`, `src/lib/docs-sync/index.ts` — `HUB-ENTRY` grammar, `Aba 1` diffing, and dual `DocsSyncAdapter`.
- `src/lib/ai/schemas.ts`, `src/lib/ai/extractor.ts`, `src/lib/ai/image-generator.ts` — Gemini `@google/genai` Zod-validated extraction, entity resolution, canon alerts, and lore-grounded map/panorama generation.
- `src/lib/domain/proposal-applier.ts`, `src/lib/domain/sync-puller.ts` — `1:N` idempotent proposal applier and Fluxo B Doc puller.
- `src/lib/auth/session.ts` — Signed HTTP-only cookie session, `AUTH_MODE=local|google-oauth`, and `ALLOWED_EMAILS` guard.
- `src/app/api/**` — Next.js App Router REST endpoints defined in `specs/001-alberon-hub/contracts/rest-api.md`.
- `src/components/layout/HubShell.tsx`, `src/components/updates/LivingUpdateBar.tsx`, `src/components/updates/ProposalPreviewModal.tsx` — Top navigation, world switcher, universal update box, and 1-click Preview Card.
- `src/components/atlas/HybridMapCanvas.tsx`, `src/components/atlas/MapDrawControls.tsx`, `src/components/atlas/UnplacedTray.tsx`, `src/components/atlas/RegionSidePanel.tsx`, `src/components/atlas/TimeSliderBar.tsx` — Leaflet `L.CRS.Simple` map, draggable pins, polygon/route drawing & vertex editing, time-slider, and AI art trigger.
- `src/components/encyclopedia/*`, `src/components/timeline/*`, `src/components/questions/*` — Connected Encyclopedia, Garian Calendar + Timeline, Open Questions & Sync Center views.
- `src/app/page.tsx`, `src/app/worlds/[slug]/{atlas,encyclopedia,entities/[id],timeline,questions,sync}/page.tsx` — App Router pages.
- `scripts/extract-pdf-assets.ts`, `scripts/promote-pdf-docs.ts`, `scripts/seed-alberon.ts` — Bootstrap pipeline for PDF visual assets, 3 promoted Docs + `Atlas de Alberon (Hub)`, and 14-Doc active canon seed.
- `tests/**` — Unit, contract, and API integration tests (Vitest).

---

### Task 1: Project Scaffolding, Env Validation & 17-Table Drizzle Schema

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `drizzle.config.ts`, `vitest.config.ts`, `.env.example`
- Create: `src/lib/env.ts`
- Create: `src/db/schema.ts`, `src/db/index.ts`
- Test: `tests/db/schema.test.ts`

**Interfaces:**
- Consumes: `@libsql/client`, `drizzle-orm/sqlite-core`, `zod`
- Produces:
  - `getEnv(): EnvConfig` (`src/lib/env.ts`)
  - `createDb(url: string, authToken?: string): LibSQLDatabase<typeof schema>` & `getDb()` (`src/db/index.ts`)
  - All 17 Drizzle table exports in `src/db/schema.ts` matching `specs/001-alberon-hub/data-model.md`.

- [ ] **Step 1: Initialize Next.js + Drizzle + Vitest dependencies in `C:\Users\Lenovo\Downloads\ALBERON_HUB`**
  Create `package.json` (Next.js App Router, React 19, TypeScript, Tailwind CSS, `drizzle-orm`, `@libsql/client`, `zod`, `leaflet`, `react-leaflet`, `@types/leaflet`, `@google/genai`, `googleapis`, `@aws-sdk/client-s3`, `pdfjs-dist`, `@napi-rs/canvas`, `pdf-lib`, devDeps `vitest`, `@vitejs/plugin-react`, `drizzle-kit`, `tsx`), `tsconfig.json`, `next.config.ts`, `drizzle.config.ts`, `vitest.config.ts`, `.env.example`, and run `npm install`.

- [ ] **Step 2: Write the failing test `tests/db/schema.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { createDb } from '@/db';
import { worlds, entities, entitySources, entityEraStates, syncProposals, syncProposalDocWrites } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('multi-world schema isolation and cascades', () => {
  it('isolates entities by world_id and cascades sync_proposal_doc_writes', async () => {
    const db = createDb(':memory:');
    // run schema push / DDL helper, insert worlds w1 & w2, entities, proposal + 2 doc writes
    // assert querying w1 returns only w1 entities, and deleting proposal cascades writes
  });
});
```

- [ ] **Step 3: Run test to verify it fails**
  Run: `npx vitest run tests/db/schema.test.ts`
  Expected: FAIL with module not found (`@/db`).

- [ ] **Step 4: Implement `src/lib/env.ts`, `src/db/schema.ts`, and `src/db/index.ts`**
  Define all 17 tables (`worlds`, `calendarSystems`, `eras`, `entities`, `entitySources`, `entityEraStates`, `entityRelations`, `maps`, `mapMarkers`, `mapRegions`, `timelineEvents`, `openQuestions`, `docBindings`, `syncProposals`, `syncProposalDocWrites`, `syncAuditLog`, `oauthTokens`) with exact columns, FKs, and indexes from `specs/001-alberon-hub/data-model.md`, plus `ensureSchema(client)` helper for `:memory:` tests and `getEnv()` Zod validation.

- [ ] **Step 5: Run test to verify it passes**
  Run: `npx vitest run tests/db/schema.test.ts`
  Expected: PASS.

- [ ] **Step 6: Commit**
  ```powershell
  git add package.json tsconfig.json next.config.ts drizzle.config.ts vitest.config.ts .env.example src/lib/env.ts src/db/schema.ts src/db/index.ts tests/db/schema.test.ts
  git commit -m "chore: scaffold Next.js app, env config, and 17-table multi-world schema"
  ```

---

### Task 2: Configurable Calendar Engine (Garian) & Canon Protocol

**Files:**
- Create: `src/lib/calendar/garian.ts`, `src/lib/calendar/alberon-preset.ts`
- Create: `src/lib/canon/protocol.ts`
- Test: `tests/calendar/garian.test.ts`, `tests/canon/protocol.test.ts`

**Interfaces:**
- Consumes: `CalendarSystemConfig`, `CanonStatus`, `GarianDateFormat` from domain types
- Produces:
  - `ALBERON_GARIAN_CALENDAR: CalendarSystemConfig`
  - `isLongYear(year: number, rule: CalendarSystemConfig['leapRule']): boolean`
  - `daysInYear(year: number, config: CalendarSystemConfig): number`
  - `getWeekdayName(day: number, config: CalendarSystemConfig): string | null`
  - `formatWorldDate(input: { eraCode: string; year?: number | null; monthIndex?: number | null; day?: number | null; precision: DatePrecision }, format: GarianDateFormat, config: CalendarSystemConfig): string`
  - `compareTimelineEvents(a, b, eraOrderMap): number`
  - `CANON_STATUSES` & `isValidCanonStatus(s: string): s is CanonStatus`

- [ ] **Step 1: Write the failing tests `tests/calendar/garian.test.ts` and `tests/canon/protocol.test.ts`**
  Assert:
  - `isLongYear(84, ...)` is `true` (`daysInYear === 366`), `isLongYear(128, ...)` is `false` (`daysInYear === 365`), `isLongYear(256, ...)` is `false`, `isLongYear(23, ...)` is `false`.
  - `14/06/23 E.E.` renders `"Ofício, 14 de Ceifa de 23 E.E."` (`FULL`), `"14 de Ceifa, 23 E.E."` (`CIVIL`), `"14/06/23 E.E."` (`NUMERIC`), `"23 E.E."` (`YEAR_ONLY`).
  - Undated/era-only events sort cleanly before/within eras without fabricating days (`datePrecision === 'UNDATED'` -> `"Sem data"`).
  - `CANON_STATUSES` validates all 5 statuses (`CONFIRMADO`, `INFERIDO`, `TRADIÇÃO`, `INCERTO`, `CAMPANHA`) and rejects unknown strings.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/calendar/garian.test.ts tests/canon/protocol.test.ts`
  Expected: FAIL with module not found.

- [ ] **Step 3: Implement Garian Calendar engine, Alberon preset (12 months `Alvorada..Degelo`, 6 weekdays `Alvor..Convívio`, 5+1 Concordância), and Canon Protocol helper**

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/calendar/garian.test.ts tests/canon/protocol.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```powershell
  git add src/lib/calendar src/lib/canon tests/calendar tests/canon
  git commit -m "feat: add configurable Garian calendar engine and canon protocol"
  ```

---

### Task 3: `StorageAdapter` (Local + S3/R2) & Map Time-Slider Checkpoint Resolver

**Files:**
- Create: `src/lib/storage/types.ts`, `src/lib/storage/local-fs.ts`, `src/lib/storage/s3-r2.ts`, `src/lib/storage/index.ts`
- Create: `src/lib/domain/checkpoints.ts`
- Test: `tests/storage/local-fs.test.ts`, `tests/domain/checkpoints.test.ts`

**Interfaces:**
- Consumes: `StorageAdapter` contract (`specs/001-alberon-hub/contracts/ai-sync-schemas.md`)
- Produces:
  - `LocalFsStorage` (base dir clamped; rejects `..`, null bytes, absolute/backslash escapes)
  - `S3R2Storage` (wraps `@aws-sdk/client-s3`)
  - `getStorageAdapter(env: EnvConfig): StorageAdapter`
  - `buildTimeCheckpoints(eras, eraStates, milestones): MapCheckpoint[]`
  - `resolveEntityStateAtCheckpoint(states, erasMap, activeCheckpoint): EntityEraState | null`

- [ ] **Step 1: Write the failing tests (including Review Focus #1 and #4)**
  - `tests/storage/local-fs.test.ts`: writes/reads/deletes PNG buffer in temp dir, verifies `getPublicUrl('maps/alberon.png') === '/api/assets/maps/alberon.png'`, and asserts `put('../evil.png', ...)`, `get('../../etc/passwd')`, and `get('a\\..\\b')` throw `PathTraversalError`.
  - `tests/domain/checkpoints.test.ts`: seeds `Stonehaven` with `Antes de 84 E.E.` (`azul`, `sequenceOrder: 0`), `84 E.E. - Sessão 1` (`vermelho`, `sequenceOrder: 1`), and `Turnarus` (`azul` -> `vermelho` at `84 E.E. - Sessão 7`, `sequenceOrder: 7`). Asserts checkpoint at `Sessão 1` returns `Stonehaven = vermelho` and `Turnarus = azul` (no future Session 7 leakage!), while `Antes de 84 E.E.` returns `Stonehaven = azul`.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/storage/local-fs.test.ts tests/domain/checkpoints.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `StorageAdapter`s and `checkpoints.ts`**

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/storage/local-fs.test.ts tests/domain/checkpoints.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```powershell
  git add src/lib/storage src/lib/domain/checkpoints.ts tests/storage tests/domain/checkpoints.test.ts
  git commit -m "feat: add storage adapters with traversal guard and map time-slider resolver"
  ```

---

### Task 4: `HUB-ENTRY` Anti-Loop Parser/Differ & Dual `DocsSyncAdapter`

**Files:**
- Create: `src/lib/docs-sync/types.ts`, `src/lib/docs-sync/hub-entry.ts`, `src/lib/docs-sync/diff.ts`, `src/lib/docs-sync/local-cli.ts`, `src/lib/docs-sync/google-oauth.ts`, `src/lib/docs-sync/index.ts`
- Test: `tests/docs-sync/hub-entry.test.ts`, `tests/docs-sync/adapters.test.ts`

**Interfaces:**
- Consumes: `DocsSyncAdapter`, `GoogleDocSnapshot`, `CanonStatus`
- Produces:
  - `formatHubEntryBlock(input: { uuid: string; isoTimestamp: string; canonStatus: CanonStatus; title: string; bodyMarkdown: string }): string`
  - `stripKnownHubEntries(tabText: string, knownUuids: Set<string>): { cleanedText: string; ignoredUuids: string[] }`
  - `computeAba1Diff(previousText: string, currentText: string): { hasChanges: boolean; removedLines: string[]; addedLines: string[]; summaryPatch: string }`
  - `LocalCliSyncAdapter` & `GoogleOAuthSyncAdapter` (both enforcing `assertNotFirstTab(tabId, firstTabId)` before any append — Review Focus #5)
  - `getDocsSyncAdapter(env, db): DocsSyncAdapter`

- [ ] **Step 1: Write the failing tests (including Review Focus #3 and #5)**
  - `tests/docs-sync/hub-entry.test.ts`:
    - Formats and parses `### [HUB-ENTRY:<uuid> | 2026-12-08T12:00:00Z | CAMPANHA] Nova Cidade` even when trailing whitespace/CRLF or extra blank lines are normalized by Google Docs.
    - Strips blocks whose UUID is in `knownUuids`, leaving unknown blocks and `Aba 1` changes intact.
    - `computeAba1Diff` detects both additions and **deletions** in `Aba 1` (`removedLines` populated).
  - `tests/docs-sync/adapters.test.ts`:
    - Mocked CLI/OAuth snapshot with `Tab 1` (`t.0`) + `Registros do Hub` (`t.hub`): asserts `appendToTab(docId, 't.0', ...)` throws `ProtectedProseTabError` in both adapters, and `ensureHubTab` creates `Registros do Hub` if absent without touching `t.0`.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/docs-sync/hub-entry.test.ts tests/docs-sync/adapters.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `hub-entry.ts`, `diff.ts`, `local-cli.ts`, `google-oauth.ts`, and factory**

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/docs-sync/hub-entry.test.ts tests/docs-sync/adapters.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```powershell
  git add src/lib/docs-sync tests/docs-sync
  git commit -m "feat: add HUB-ENTRY anti-loop parser, Aba 1 differ, and dual DocsSyncAdapter"
  ```

---

### Task 5: Gemini Structured Extractor, `1:N` Idempotent Proposal Applier & Fluxo B Puller

**Files:**
- Create: `src/lib/ai/schemas.ts`, `src/lib/ai/extractor.ts`
- Create: `src/lib/domain/proposal-applier.ts`, `src/lib/domain/sync-puller.ts`
- Test: `tests/domain/proposal-applier.test.ts`, `tests/domain/sync-puller.test.ts`

**Interfaces:**
- Consumes: `db`, `DocsSyncAdapter`, `stripKnownHubEntries`, `computeAba1Diff`, `ALBERON_GARIAN_CALENDAR`, `@google/genai`
- Produces:
  - `ExtractionResultSchema` (Zod)
  - `analyzeFreeformUpdate(params: { db, worldId, text, linkedQuestionId?, aiClient? }): Promise<SyncProposalWithWrites>`
  - `applyProposal(params: { db, worldId, proposalId, docsAdapter, editedMutations?, editedDocWrites? }): Promise<ApplyProposalResult>`
  - `pullDocsForWorld(params: { db, worldId, docsAdapter, docBindingIds?, aiClient? }): Promise<PullDocsResult>`

- [ ] **Step 1: Write the failing tests (including Review Focus #2 and #3)**
  - `tests/domain/proposal-applier.test.ts`:
    - Applies a `1:N` proposal targeting 2 bound Docs (`ALBERON (SESSÕES)` + `Atlas de Alberon (Hub)`): verifies new settlement creates `UNPLACED` `map_markers`, `entity_era_states`, `entity_relations`, `hub_notes_md`, and appends `[HUB-ENTRY:...]` to both Docs.
    - **Partial failure retry test (Review Focus #2):** mocks Doc 1 succeeding (`rev-101`) and Doc 2 throwing; asserts `sync_proposal_doc_writes` stores Doc 1 `APPLIED` and Doc 2 `FAILED`, proposal stays retryable, and a second `applyProposal` call appends **only** to Doc 2 (`appendToTab` total calls for Doc 1 === 1, Doc 2 === 2) and marks proposal `APPROVED`.
  - `tests/domain/sync-puller.test.ts`:
    - **Anti-loop test (Review Focus #3):** Doc has a newly applied `[HUB-ENTRY:<uuid>]` with whitespace variations in `Registros do Hub` and unchanged `Aba 1`; running `pullDocsForWorld` produces `0` new `sync_proposals`.
    - **`Aba 1` edit/deletion test:** changing/removing a paragraph in `Aba 1` triggers mocked AI extractor with `entity_sources` context and creates a `PENDING` `GOOGLE_DOC_DIFF` proposal proposing an update/archive without deleting DB rows before approval.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/domain/proposal-applier.test.ts tests/domain/sync-puller.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `schemas.ts`, `extractor.ts`, `proposal-applier.ts`, and `sync-puller.ts`**

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/domain/proposal-applier.test.ts tests/domain/sync-puller.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```powershell
  git add src/lib/ai/schemas.ts src/lib/ai/extractor.ts src/lib/domain/proposal-applier.ts src/lib/domain/sync-puller.ts tests/domain/proposal-applier.test.ts tests/domain/sync-puller.test.ts
  git commit -m "feat: add Gemini extractor, 1:N idempotent proposal applier, and Fluxo B puller"
  ```

---

### Task 6: Auth Gate, On-Demand Image Generator & REST API Routes

**Files:**
- Create: `src/lib/auth/session.ts`, `src/lib/ai/image-generator.ts`
- Create: `src/app/api/health/route.ts`, `src/app/api/assets/[...key]/route.ts`, `src/app/api/auth/google/{login,callback,status}/route.ts`
- Create: `src/app/api/worlds/route.ts`, `src/app/api/worlds/[slug]/{atlas,markers,regions,regions/[id],maps/generate,entities,entities/[id],timeline,questions,updates/analyze,proposals,proposals/[id]/apply,proposals/[id]/reject,sync/pull}/route.ts`
- Test: `tests/api/routes.test.ts`

**Interfaces:**
- Consumes: `db`, `StorageAdapter`, `DocsSyncAdapter`, `analyzeFreeformUpdate`, `applyProposal`, `pullDocsForWorld`, `buildTimeCheckpoints`, `resolveEntityStateAtCheckpoint`
- Produces:
  - `requireWorldSession(req): Promise<{ email: string }>` (`AUTH_MODE=local` bypasses login gate; `AUTH_MODE=google-oauth` enforces `401` / `403` against `ALLOWED_EMAILS`)
  - `generateRegionOrCityVisual(params: { db, storage, worldId, entityId, kind, parentMapId?, aiClient? }): Promise<MapRecord>` (prompt strictly built from `CONFIRMADO`/`CAMPANHA` facts)
  - All HTTP routes specified in `specs/001-alberon-hub/contracts/rest-api.md`.

- [ ] **Step 1: Write the failing API contract tests `tests/api/routes.test.ts` (including Review Focus #4 and #5)**
  Test:
  - `GET /api/assets/../../secret` returns `400` or `403`.
  - `PATCH /api/worlds/alberon/markers` rejects `{ placementStatus: 'PLACED', xNorm: 1200, yNorm: 50 }` with `400`, and persists valid `{ placementStatus: 'PLACED', xNorm: 420, yNorm: 610 }`.
  - `POST /api/worlds/alberon/regions` creates a `polygon` (`>= 3` points) and `route` (`>= 2` points) and rejects `< 3` points on `polygon` (`400`).
  - `requireWorldSession` with `AUTH_MODE=google-oauth` returns `401` when unauthenticated and `403` when email `stranger@example.com` is not in `ALLOWED_EMAILS=midlandd2@gmail.com`.
  - `POST /api/worlds/alberon/maps/generate` with mocked image generator saves bytes to `StorageAdapter` and returns `201` child map.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/api/routes.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `session.ts`, `image-generator.ts`, and all App Router API routes**

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/api/routes.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```powershell
  git add src/lib/auth src/lib/ai/image-generator.ts src/app/api tests/api
  git commit -m "feat: add auth gate, AI visual generator, and REST API routes"
  ```

---

### Task 7: Hybrid Live Map UI (`L.CRS.Simple`, Polygons/Routes, Time-Slider & Region Panel)

**Files:**
- Create: `src/components/atlas/HybridMapCanvas.tsx`, `src/components/atlas/MapDrawControls.tsx`, `src/components/atlas/UnplacedTray.tsx`, `src/components/atlas/RegionSidePanel.tsx`, `src/components/atlas/TimeSliderBar.tsx`, `src/components/atlas/AtlasClient.tsx`
- Create: `src/app/worlds/[slug]/atlas/page.tsx`, `src/app/globals.css`
- Test: `tests/components/atlas-helpers.test.ts`

**Interfaces:**
- Consumes: `GET /api/worlds/[slug]/atlas`, `PATCH /api/worlds/[slug]/markers`, `POST/PATCH/DELETE /api/worlds/[slug]/regions`, `POST /api/worlds/[slug]/maps/generate`
- Produces:
  - Dynamic client-only (`ssr: false`) Leaflet `L.CRS.Simple` map canvas with normalized `0..1000` `[y, x]` <-> `[x, y]` coordinate conversion helpers (`normToLatLng`, `latLngToNorm`)
  - Draggable faction-colored pins, click-to-place from `UnplacedTray`, interactive polygon/route drawing & draggable vertex handles (`MapDrawControls`), discrete checkpoint `TimeSliderBar`, and `RegionSidePanel` with child map drill-down + **"Gerar Arte da Região / Panorama"** button.

- [ ] **Step 1: Write the failing coordinate & draw-state unit tests `tests/components/atlas-helpers.test.ts`**
  Verify `normToLatLng` / `latLngToNorm` roundtrip accuracy, clamping `[0, 1000]`, polygon vertex insertion/deletion minimum-point invariants, and faction color badge mapping.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/components/atlas-helpers.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement map coordinate helpers and all Atlas UI components + `/worlds/[slug]/atlas` page**

- [ ] **Step 4: Run tests and TypeScript typecheck**
  Run: `npx vitest run tests/components/atlas-helpers.test.ts; npx tsc --noEmit`
  Expected: PASS with zero type errors.

- [ ] **Step 5: Commit**
  ```powershell
  git add src/components/atlas src/app/worlds src/app/globals.css tests/components/atlas-helpers.test.ts
  git commit -m "feat: add hybrid live Leaflet map with polygon/route editor and time-slider"
  ```

---

### Task 8: App Shell, Universal Living Update Bar & 1-Click Proposal Preview Modal

**Files:**
- Create: `src/components/layout/HubShell.tsx`, `src/components/updates/LivingUpdateBar.tsx`, `src/components/updates/ProposalPreviewModal.tsx`
- Modify: `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/atlas/AtlasClient.tsx`
- Test: `tests/components/proposal-view-model.test.ts`

**Interfaces:**
- Consumes: `POST /api/worlds/[slug]/updates/analyze`, `POST /api/worlds/[slug]/proposals/[id]/apply`, `POST /api/worlds/[slug]/proposals/[id]/reject`, `POST /api/worlds/[slug]/sync/pull`
- Produces:
  - Persistent `HubShell` (world selector, nav tabs `[Atlas] [Enciclopédia] [Linha do Tempo] [Pendências] [Sync]`, docked `LivingUpdateBar` accepting `?questionId=` and `?suggestEntity=` pre-fills)
  - `ProposalPreviewModal` displaying side-by-side Hub mutations, Canon conflict banners, `1:N` editable `docWrites[]` previews targeting `Registros do Hub`, retry button on `PARTIAL_FAILED`, and router/state refresh so map & panels update immediately after approval.

- [ ] **Step 1: Write failing view-model tests `tests/components/proposal-view-model.test.ts`**
  Verify grouping of `docWrites[]`, highlighting of `CONFLICT`/`WARNING` alerts, and partial-failure retry state formatting.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/components/proposal-view-model.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `HubShell`, `LivingUpdateBar`, `ProposalPreviewModal`, root redirect `/` -> `/worlds/alberon/atlas`, and wire Atlas live refresh**

- [ ] **Step 4: Run test & typecheck**
  Run: `npx vitest run tests/components/proposal-view-model.test.ts; npx tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```powershell
  git add src/components/layout src/components/updates src/app/layout.tsx src/app/page.tsx src/components/atlas/AtlasClient.tsx tests/components/proposal-view-model.test.ts
  git commit -m "feat: add HubShell, universal Living Update Bar, and 1-click Preview Modal"
  ```

---

### Task 9: Encyclopedia, Timeline + Garian Calendar, Open Questions & Sync Center Pages

**Files:**
- Create: `src/components/encyclopedia/EncyclopediaDirectory.tsx`, `src/components/encyclopedia/EntityDetailView.tsx`
- Create: `src/components/timeline/TimelineView.tsx`, `src/components/timeline/GarianCalendarWidget.tsx`
- Create: `src/components/questions/OpenQuestionsPanel.tsx`, `src/components/sync/SyncCenterView.tsx`
- Create: `src/app/worlds/[slug]/{encyclopedia,entities/[id],timeline,questions,sync}/page.tsx`
- Test: `tests/components/views-smoke.test.ts`

**Interfaces:**
- Consumes: `/api/worlds/[slug]/{entities,entities/[id],timeline,questions,proposals,sync/pull}`, `formatWorldDate`, `CANON_STATUSES`
- Produces:
  - Searchable/filterable Encyclopedia with `CONFIRMADO`/`INFERIDO`/`TRADIÇÃO`/`INCERTO`/`CAMPANHA` badges, `Segredo de Campanha` toggle/badge, `entity_sources` per-Doc tabs/sections, `hub_notes_md`, typed `entity_relations` (including Cairus Pentacle links), and **"Sugerir edição"** button jumping to `LivingUpdateBar`
  - Timeline + interactive Garian Calendar converter/month grid (all 4 formats + `SEM DATA` / `Apenas era` section)
  - Open Questions tracker (`ALTA`/`MÉDIA`/`BAIXA`, `EM_ABERTO`/`PARCIAL`/`RESPONDIDA`) with **"Responder no Hub"** button
  - Sync Center showing all bound Docs (`role`, `hub_tab_id`, `last_modified_time`), pending `GOOGLE_DOC_DIFF` proposals, and `sync_audit_log`.

- [ ] **Step 1: Write failing view-helper/filter tests `tests/components/views-smoke.test.ts`**
  Verify entity filtering (`type`, `canonStatus`, `secretOnly`, search query), Garian month grid generation (30 days starting in `Alvor` ending in `Convívio` + Concordância), and question priority sorting.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/components/views-smoke.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement Encyclopedia, Timeline/Garian Calendar, Open Questions, and Sync Center components & pages**

- [ ] **Step 4: Run test & typecheck**
  Run: `npx vitest run tests/components/views-smoke.test.ts; npx tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```powershell
  git add src/components/encyclopedia src/components/timeline src/components/questions src/components/sync src/app/worlds tests/components/views-smoke.test.ts
  git commit -m "feat: add Encyclopedia, Garian Timeline, Open Questions, and Sync Center pages"
  ```

---

### Task 10: Alberon Bootstrap Scripts, Cloud Packaging & Full End-to-End Verification

**Files:**
- Create: `scripts/extract-pdf-assets.ts`, `scripts/promote-pdf-docs.ts`, `scripts/seed-alberon.ts`, `scripts/alberon-seed-data.ts`
- Create: `Dockerfile`, `.dockerignore`
- Test: `tests/scripts/bootstrap.test.ts`

**Interfaces:**
- Consumes: `C:\Users\Lenovo\Downloads\Linha_do_Tempo_Provisoria_de_Alberon_v0.8.4.5.pdf`, `DocsSyncAdapter`, `StorageAdapter`, `db`, `ALBERON_GARIAN_CALENDAR`
- Produces:
  - `extract-pdf-assets.ts`: extracts/renders `ALBERON 84 E.E.` map (PDF p. 20) and Cairus panorama (PDF p. 22) into `data/assets/alberon/` cleanly via `pdfjs-dist` + `@napi-rs/canvas` / `pdf-lib`.
  - `promote-pdf-docs.ts`: supports `--dry-run` (prints planned creations) and live creation via `DocsSyncAdapter.createDocInFolder('1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5', ...)` of the 3 PDF-promoted Docs (`Calendário Gariano e Protocolo de Cânone`, `Cairus e o Pentáculo`, `Questões em Aberto de Alberon`) + `Atlas de Alberon (Hub)`, saving their IDs to `data/promoted-docs.json` (idempotent if already present in Drive).
  - `seed-alberon.ts`: idempotently seeds World `alberon`, `calendar_systems` (Garian), 5 `eras` (`E.I.`, `E.A.`, `E.F.A.`, `E.P.`, `E.E.`), all 14 active-canon `doc_bindings` + promoted Docs + `Atlas de Alberon (Hub)`, pre-seeded draggable `map_markers` for the ~18 illustrated map locations + `UNPLACED` markers (`Arkha-Dum`, `Sino da Lua`, `Norgüm`, `Turnarus`, `Oatgrave`), `entity_era_states` for pre-`84 E.E.` / `84 E.E. - Sessão 1` / `84 E.E. - Sessão 7`, Section 10 `open_questions`, and imports live text snapshots from the 14 Docs via `DocsSyncAdapter` (with `--skip-live-docs` option for offline/CI runs).

- [ ] **Step 1: Write failing bootstrap idempotency test `tests/scripts/bootstrap.test.ts`**
  Verify `seedAlberonWorld(db, storage, { skipLiveDocs: true })` creates 1 world (`alberon`), 5 eras, 14+ `doc_bindings` (`active_canon`), 24 Section 10 `open_questions`, pre-placed + `UNPLACED` map markers, and is 100% idempotent when run twice.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/scripts/bootstrap.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `extract-pdf-assets.ts`, `promote-pdf-docs.ts`, `alberon-seed-data.ts`, `seed-alberon.ts`, `Dockerfile`, and `.dockerignore`**

- [ ] **Step 4: Run full test suite & production Next.js build**
  Run: `npx vitest run; npm run build`
  Expected: All unit/integration tests PASS and `next build` exits `0`.

- [ ] **Step 5: Run local bootstrap (`extract-pdf-assets.ts`, `promote-pdf-docs.ts --dry-run`, `seed-alberon.ts --skip-live-docs`) to verify `data/alberon-hub.db` and `data/assets/` locally without touching live Google Drive yet (user runs live Drive promotion/sync after reviewing), then commit**
  ```powershell
  git add scripts Dockerfile .dockerignore tests/scripts
  git commit -m "feat: add Alberon PDF/Docs bootstrap scripts and cloud Dockerfile"
  ```
