# Implementation Plan: Alberon Hub (v1)

**Branch**: `001-alberon-hub` | **Date**: 2026-12-08 | **Spec**: [specs/001-alberon-hub/spec.md](./spec.md)  
**Input**: Feature specification from `/specs/001-alberon-hub/spec.md` and approved design `docs/superpowers/specs/2026-12-07-alberon-hub-design.md`

## Summary

Build **Alberon Hub (v1)** as a local-first, cloud-portable Next.js App Router + TypeScript application inside `C:\Users\Lenovo\Downloads\ALBERON_HUB` using Drizzle ORM over `@libsql/client` (SQLite locally, Turso in cloud), `StorageAdapter` (local filesystem / S3-R2), dual `DocsSyncAdapter` (`gdocs`/`gdrive` CLI fallback locally + `googleapis` OAuth 2.0 for cloud), `@google/genai` for structured extraction & on-demand region/city art, and Leaflet `L.CRS.Simple` for the Hybrid Live Map with draggable pins, interactive polygon/route drawing, and era/session time-slider. All 14 existing Alberon Google Docs enter as active canon alongside 3 PDF-promoted Docs and `Atlas de Alberon (Hub)`, with `Aba 1` prose strictly read-only and all Hub writes gated by 1-click Preview Cards (`Registros do Hub` tab + `HUB-ENTRY` anti-loop headers).

## Technical Context

**Language/Version**: TypeScript 5.x on Node.js `v24.19.0` (React 19, Next.js App Router)  
**Primary Dependencies**: `next`, `react`, `react-dom`, `tailwindcss`, `drizzle-orm`, `@libsql/client`, `zod`, `leaflet`, `react-leaflet`, `@google/genai`, `googleapis`, `@aws-sdk/client-s3`, `pdfjs-dist`, `@napi-rs/canvas`, `pdf-lib`  
**Storage**: `@libsql/client` (SQLite `file:C:/Users/Lenovo/Downloads/ALBERON_HUB/data/alberon-hub.db` locally; Turso `libsql://` in cloud) + `StorageAdapter` (`data/assets/` locally; Cloudflare R2 / AWS S3 in cloud)  
**Testing**: Vitest (`vitest`, `@vitejs/plugin-react`) for domain, adapter, API contract, and bootstrap idempotency tests + `tsc --noEmit` + `next build`  
**Target Platform**: Windows local Node.js dev server (`http://localhost:3000`) & Linux Node.js Docker container for cloud deployment (Option A + B)  
**Project Type**: Full-stack web application (Next.js App Router SSR + API routes + Leaflet client canvas + bootstrap CLI scripts)  
**Performance Goals**: Map time-slider checkpoint transitions under `100ms` client-side; encyclopedia/atlas queries under `50ms` locally; preview extraction turnaround bounded by single Gemini structured call  
**Constraints**: All files & local data inside `C:\Users\Lenovo\Downloads\ALBERON_HUB`; `Aba 1` prose strictly read-only; zero silent gap-filling; `world_id` isolation across all tables; zero silent deletions on Google Docs diffs  
**Scale/Scope**: 1 primary world (`Alberon`) with 14 active-canon Docs + 3 promoted Docs + `Atlas de Alberon (Hub)`, ~20–200 initial entities, 17 database tables, 14 API endpoints, 5 primary UI views, extensible to multiple worlds and friends in v2

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-evaluated after Phase 1 design (`data-model.md`, `contracts/*`).*

| Principle | Pre-Design Status | Post-Design Status | How Enforced in Design & Contracts |
|---|---|---|---|
| **I. Google Docs Source-of-Truth & Prose Protection (`Aba 1` Sacred)** | PASS | PASS | `DocsSyncAdapter.appendToTab` rejects `firstTabId`; all Hub writes target `Registros do Hub` via `sync_proposals` 1-click confirmation and `### [HUB-ENTRY:<uuid> ...]` anti-loop headers; Fluxo B diffs `Aba 1` into `GOOGLE_DOC_DIFF` proposals. |
| **II. Strict Canon Protocol** | PASS | PASS | `canon_status` (`CONFIRMADO`, `INFERIDO`, `TRADIÇÃO`, `INCERTO`, `CAMPANHA`) and `is_secret` enforced in `entities`, `entity_sources`, `entity_era_states`, `entity_relations`, `timeline_events`; `ExtractionResult.canonConflicts` surfaces contradictions without overwriting. |
| **III. Multi-World Isolation by Default** | PASS | PASS | Every domain table carries `world_id` FK; calendars (`calendar_systems`), eras (`eras`), and palettes (`worlds.faction_palette_json`) are per-world records; all routes sit under `/api/worlds/[slug]/...`. |
| **IV. Local-First + Cloud-Portable (Option A + B)** | PASS | PASS | `@libsql/client`, `StorageAdapter` (`LocalFsStorage` / `S3R2Storage`), `DocsSyncAdapter` (`LocalCliSyncAdapter` / `GoogleOAuthSyncAdapter`), and `AUTH_MODE=local|google-oauth` cleanly swap via env vars. |
| **V. Test-First Domain Integrity** | PASS | PASS | Detailed TDD plan (`docs/superpowers/plans/2026-12-08-alberon-hub-v1.md`) pins unit/contract tests to Tasks 1–10 before implementation. |

## Project Structure

### Documentation (this feature)

```text
specs/001-alberon-hub/
├── spec.md                       # Feature specification (P1-P3 stories, FR-001..FR-016, SC-001..SC-006)
├── plan.md                       # This file (/speckit-plan output)
├── research.md                   # Phase 0 architectural decisions & trade-offs
├── data-model.md                 # Phase 1 17-table Drizzle/libSQL schema & state transitions
├── quickstart.md                 # Phase 1 end-to-end validation guide
└── contracts/
    ├── rest-api.md               # Phase 1 Next.js REST API endpoints & Zod contracts
    └── ai-sync-schemas.md        # Phase 1 adapter interfaces, Garian types, Gemini JSON schema, HUB-ENTRY grammar
```

### Source Code (repository root: `C:\Users\Lenovo\Downloads\ALBERON_HUB`)

```text
src/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── globals.css
│   ├── api/
│   │   ├── health/route.ts
│   │   ├── assets/[...key]/route.ts
│   │   ├── auth/google/{login,callback,status}/route.ts
│   │   └── worlds/
│   │       ├── route.ts
│   │       └── [slug]/
│   │           ├── atlas/route.ts
│   │           ├── markers/route.ts
│   │           ├── regions/{route.ts,[id]/route.ts}
│   │           ├── maps/generate/route.ts
│   │           ├── entities/{route.ts,[id]/route.ts}
│   │           ├── timeline/route.ts
│   │           ├── questions/route.ts
│   │           ├── updates/analyze/route.ts
│   │           ├── proposals/{route.ts,[id]/apply/route.ts,[id]/reject/route.ts}
│   │           └── sync/pull/route.ts
│   └── worlds/[slug]/
│       ├── atlas/page.tsx
│       ├── encyclopedia/page.tsx
│       ├── entities/[id]/page.tsx
│       ├── timeline/page.tsx
│       ├── questions/page.tsx
│       └── sync/page.tsx
├── components/
│   ├── layout/HubShell.tsx
│   ├── updates/{LivingUpdateBar,ProposalPreviewModal}.tsx
│   ├── atlas/{AtlasClient,HybridMapCanvas,MapDrawControls,UnplacedTray,RegionSidePanel,TimeSliderBar}.tsx
│   ├── encyclopedia/{EncyclopediaDirectory,EntityDetailView}.tsx
│   ├── timeline/{TimelineView,GarianCalendarWidget}.tsx
│   ├── questions/OpenQuestionsPanel.tsx
│   └── sync/SyncCenterView.tsx
├── db/
│   ├── index.ts
│   └── schema.ts
└── lib/
    ├── env.ts
    ├── auth/session.ts
    ├── calendar/{garian,alberon-preset}.ts
    ├── canon/protocol.ts
    ├── storage/{types,local-fs,s3-r2,index}.ts
    ├── docs-sync/{types,hub-entry,diff,local-cli,google-oauth,index}.ts
    ├── ai/{schemas,extractor,image-generator}.ts
    └── domain/{checkpoints,proposal-applier,sync-puller}.ts

scripts/
├── extract-pdf-assets.ts
├── promote-pdf-docs.ts
├── alberon-seed-data.ts
└── seed-alberon.ts

tests/
├── db/schema.test.ts
├── calendar/garian.test.ts
├── canon/protocol.test.ts
├── storage/local-fs.test.ts
├── docs-sync/{hub-entry,adapters}.test.ts
├── domain/{checkpoints,proposal-applier,sync-puller}.test.ts
├── api/routes.test.ts
├── components/{atlas-helpers,proposal-view-model,views-smoke}.test.ts
└── scripts/bootstrap.test.ts
```

**Structure Decision**: Single Next.js App Router full-stack project at `C:\Users\Lenovo\Downloads\ALBERON_HUB` combining SSR pages, API routes, client Leaflet map components, and pure TypeScript domain/adapter modules so Option A (local SQLite + CLI/FS) and Option B (Turso + OAuth + S3/R2) run identical business logic.

## Complexity Tracking

No Constitution violations. All narrow adapters (`StorageAdapter`, `DocsSyncAdapter`) and the `sync_proposal_doc_writes` child table are required directly by Option A + B portability and `1:N` idempotent multi-Doc synchronization.
