# Alberon Hub Constitution

## Core Principles

### I. Google Docs Source-of-Truth & Prose Protection (`Aba 1` Sacred)
Google Docs are the authoritative living source for Alberon. Whenever any divergence exists between external material (including PDF snapshots) and Google Docs, Google Docs prevail. The Hub MUST NEVER edit, reformat, or overwrite the author's prose in `Tab 1` (`Aba 1`) of any bound Google Doc. Every Hub-originated lore, entity, timeline, or question write MUST pass through explicit 1-click user approval (`sync_proposals`) and append strictly to the dedicated `Registros do Hub` tab (or `Atlas de Alberon (Hub)` when cross-cutting) using deterministic `[HUB-ENTRY:<uuid> | <iso> | <canon_status>]` headers to prevent infinite sync loops.

### II. Strict Canon Protocol
No lore gap may ever be filled automatically by AI or background jobs. Every entity, temporal state, relation, and timeline event MUST carry an explicit `canon_status` (`CONFIRMADO`, `INFERIDO`, `TRADIÇÃO`, `INCERTO`, `CAMPANHA`) and an `is_secret` boolean flag (`Segredo de Campanha`). Any detected contradiction against `CONFIRMADO` facts MUST surface as an explicit warning on the 1-click Preview Card for author resolution—never silently overwritten.

### III. Multi-World Isolation by Default
Every domain table, query, asset key, and API route MUST be scoped by `world_id`. World-specific rules—including calendars, eras, faction alignment palettes, and canon status definitions—MUST be persisted as configurable per-world data rather than hardcoded application enums, allowing Alberon to serve as World #1 in a hub ready for additional worlds and future collaborators.

### IV. Local-First + Cloud-Portable (Option A + B)
External boundaries MUST sit behind narrow TypeScript interfaces (`@libsql/client` + Drizzle ORM for SQLite local and Turso cloud; `StorageAdapter` for local filesystem and S3/R2; `DocsSyncAdapter` for local `gdocs`/`gdrive` CLIs and Google OAuth 2.0; `AUTH_MODE=local|google-oauth` with `ALLOWED_EMAILS`) so local development and cloud deployment share 100% of domain and UI code.

### V. Test-First Domain Integrity
Core domain behavior—Garian Calendar math and leap rules, `HUB-ENTRY` anti-loop parsing/diffing, intra-year map time-slider checkpoint resolution, `1:N` multi-Doc proposal application, storage path safety, and API contracts—MUST be developed with Vitest tests written before or alongside implementation and kept passing on every change.

## Technical & Operational Constraints

- **Single Project Root:** All application source code, Drizzle schemas, local SQLite database (`data/alberon-hub.db`), local image assets (`data/assets/`), specs, and deployment files MUST reside inside `C:\Users\Lenovo\Downloads\ALBERON_HUB`.
- **Target Account & Active Canon Scope:** All 14 bound Google Docs in `midlandd2@gmail.com` (`ALBERON (SESSÕES)`, `RAÇAS DE ALBERON`, `PANTEÃO DE ALBERON`, `O IMPÉRIO TALOSIANO`, `A História Draconiana`, `As Eras Futuras`, `Os Anões`, `Os Lizardfolk`, `Facções e Políticas de Alberon`, `ONESHOT`, `RESUMO DA ONESHOT`, `RESUMO DA AVENTURA`, `A Inquisição Vermelha`, `A Guerra Dos Sete Círculos`) plus the 3 PDF-promoted Docs and `Atlas de Alberon (Hub)` participate as active canon.
- **Visual Map Geometry Freedom:** Repositioning map pins (`map_markers`) and drawing/editing region polygons or routes (`map_regions`) save directly to the Hub database without requiring a Google Docs write, whereas lore, canon, and relation changes always pass through the Living Update Box and 1-click Preview Card.

## Development Workflow & Quality Gates

- All architectural specs live in `docs/superpowers/specs/` and Spec Kit deliverables in `specs/001-alberon-hub/`.
- Implementation proceeds task-by-task following `docs/superpowers/plans/2026-12-08-alberon-hub-v1.md`, verifying `npm test` and `npm run build` cleanly before completing milestones.
- Destructive Google Docs operations (`mutate delete`, `mutate delete-doc`) are strictly prohibited in automated Hub sync paths.

## Governance

This Constitution supersedes ad-hoc implementation shortcuts. Any change violating Principles I–V requires an explicit documented exception in `plan.md` Complexity Tracking and user approval.

**Version**: 1.0.0 | **Ratified**: 2026-12-08 | **Last Amended**: 2026-12-08
