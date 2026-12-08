# Phase 0 Research: Alberon Hub (v1)

## 1. Full-Stack Framework
- **Decision:** **Next.js (App Router) + React + TypeScript + Tailwind CSS** running on Node.js (`v24.19.0`).
- **Rationale:** Consolidates SSR/RSC pages, Leaflet client components, Gemini AI calls, and Google Docs/Drive server routes inside a single TypeScript repository under `C:\Users\Lenovo\Downloads\ALBERON_HUB`, avoiding Edge runtime incompatibilities with `googleapis`, local SQLite files, and local CLI spawning.
- **Alternatives Considered:** Separate Vite SPA + Express/Fastify backend (doubles build/deploy surface for Option A + B); Cloudflare Workers Edge runtime (incompatible with local SQLite file + `LocalCliSyncAdapter` subprocesses).

## 2. Database & ORM
- **Decision:** **Drizzle ORM** over **`@libsql/client`**.
- **Rationale:** Uses a single SQLite file (`file:C:/Users/Lenovo/Downloads/ALBERON_HUB/data/alberon-hub.db`) locally with zero external services, and switches to **Turso / libSQL** in the cloud via `DATABASE_URL` + `DATABASE_AUTH_TOKEN` without changing schemas or queries.
- **Alternatives Considered:** `better-sqlite3` (native C++ addon, cannot target Turso HTTP/libSQL directly); PostgreSQL + Prisma (requires running Postgres locally during Option A testing).

## 3. Map Canvas & Interactive Polygon/Polyline Editing
- **Decision:** **Leaflet (`leaflet` + `react-leaflet`)** with `L.CRS.Simple` (normalized `0..1000` coordinate space) + a custom React/Leaflet **draw & vertex-editing controller**.
- **Rationale:** `L.CRS.Simple` handles large fantasy map illustrations natively with smooth pan/zoom, while normalized `0..1000` coordinates decouple pin and polygon positions from raw image pixel resolution. Implementing polygon/polyline drawing and draggable vertex handles directly via Leaflet `L.polygon` / `L.polyline` + `L.marker` vertex handles avoids SSR/bundling breaks common in third-party plugins (`leaflet-draw`, `@geoman-io/leaflet-geoman-free`) under React 19 / Next.js App Router.
- **Alternatives Considered:** `@geoman-io/leaflet-geoman-free` (heavier plugin wrapper with frequent React strict-mode lifecycle issues); MapLibre GL (overkill for non-geographic fantasy image overlays).

## 4. Dual Google Docs Sync (`DocsSyncAdapter`)
- **Decision:** Narrow `DocsSyncAdapter` interface with two implementations:
  1. **`GoogleOAuthSyncAdapter` (`googleapis`):** Google Docs API v1 (`includeTabsContent=true`, `addDocumentTab`, `insertText` targeting `hub_tab_id`) + Drive API v3 (`modifiedTime`, `headRevisionId`). Required for cloud (`Option B`) and active locally when `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` are present.
  2. **`LocalCliSyncAdapter`:** Wraps the pre-authenticated `gdocs` / `gdrive` CLIs (`AGY_ACCOUNT=midlandd2@gmail.com`) in `AUTH_MODE=local` when OAuth credentials are not yet configured, supporting `create`, `create-tab`, `append`, `read --json`, `list-tabs`, and `info --json`.
- **Rationale:** Unblocks full local v1 validation in `C:\Users\Lenovo\Downloads\ALBERON_HUB` immediately without stalling on Google Cloud Console OAuth setup, while preserving a 1-env-var switch to native OAuth for cloud/mobile access.
- **Alternatives Considered:** Requiring OAuth setup before local testing (blocks local momentum); CLI-only forever (impossible to deploy to cloud).

## 5. Anti-Loop & `1:N` Multi-Doc Sync Protocol
- **Decision:** Every Hub-originated append to `Registros do Hub` begins with a deterministic marker:
  `### [HUB-ENTRY:<entry_uuid> | <iso_timestamp> | <canon_status>] <title>`
  paired with a `sync_proposal_doc_writes` child table tracking per-Doc apply status (`PENDING | APPLIED | FAILED`).
- **Rationale:** On Fluxo B pulls, the parser strips or marks blocks whose `<entry_uuid>` already exists in `sync_audit_log`, guaranteeing zero infinite loops. Tracking per-Doc write results allows idempotent retries if one Doc succeeds and another fails in a `1:N` update.
- **Alternatives Considered:** Matching by text hash alone (fragile if Google Docs normalizes whitespace); storing single `target_doc_id` on `sync_proposals` (cannot fan out a session update to both `ALBERON (SESSÕES)` and `Questões em Aberto de Alberon`).

## 6. Gemini AI Extraction & On-Demand Image Generation
- **Decision:** Official **`@google/genai`** SDK:
  - Structured extraction (`GEMINI_TEXT_MODEL`, default `gemini-2.5-flash`) using `responseMimeType: "application/json"` + `responseSchema` validated post-parse with Zod.
  - On-demand image generation (`GEMINI_IMAGE_MODEL`, default `gemini-2.5-flash-image` / configurable via env) prompted strictly from `CONFIRMADO` and `CAMPANHA` entity facts.
- **Rationale:** Guarantees typed, deterministic extraction contracts and keeps model names configurable via environment variables as Gemini models evolve.
- **Alternatives Considered:** Unstructured markdown parsing of LLM replies (brittle entity resolution and canon checks).

## 7. Asset Storage & Auth Portability
- **Decision:**
  - `StorageAdapter` (`LocalFsStorage` under `C:\Users\Lenovo\Downloads\ALBERON_HUB\data\assets\` served via `/api/assets/[...key]` with strict path-traversal rejection; `S3R2Storage` via `@aws-sdk/client-s3` for Cloudflare R2/S3).
  - `AUTH_MODE=local | google-oauth` with signed HTTP-only session cookie and `ALLOWED_EMAILS` allowlist (`midlandd2@gmail.com`).
- **Rationale:** Keeps local and cloud storage/auth contracts identical across Option A and Option B.

## 8. Bootstrap PDF Visual Extraction
- **Decision:** Pure Node TypeScript extractor using **`pdf-lib`** (to inspect/extract embedded raster streams where direct) + **`pdfjs-dist` + `@napi-rs/canvas`** (to render exact full-page high-DPI PNGs of PDF pages 20 and 22, optionally cropped to the map/panorama region) inside `scripts/extract-pdf-assets.ts`.
- **Rationale:** Runs deterministically on Windows Node.js `v24.19.0` without requiring native Poppler (`pdftoppm`) or Python `pymupdf` system installs.
- **Alternatives Considered:** Shelling out to `pdftoppm` (not installed on Windows by default).
