# REST API Contracts: Alberon Hub (v1)

All `/api/worlds/*` routes validate session when `AUTH_MODE=google-oauth` (returning `401` if unauthenticated, `403` if email is not in `ALLOWED_EMAILS`) and scope every query by `world_id`. Validation errors return `400` `{ error, details }`.

---

## Health, Auth & Assets

| Method | Path | Request / Query | Response (`200` / `201`) | Errors |
|---|---|---|---|---|
| `GET` | `/api/health` | — | `{ ok: true, authMode, storageDriver, docsAdapter }` | — |
| `GET` | `/api/auth/google/login` | — | Redirects to Google OAuth consent (`documents`, `drive`, `userinfo.email`) | `500` if OAuth env missing |
| `GET` | `/api/auth/google/callback` | `?code=...&state=...` | Sets signed session cookie + stores encrypted token; redirects `/` | `401`, `403` |
| `GET` | `/api/auth/google/status` | — | `{ authenticated: boolean, email: string \| null, docsConnected: boolean, mode }` | — |
| `GET` | `/api/assets/[...key]` | Path segments | Streams image bytes (`Cache-Control: public, max-age=3600`) | `400` traversal, `404` |

---

## Worlds

| Method | Path | Request Body | Response | Errors |
|---|---|---|---|---|
| `GET` | `/api/worlds` | — | `{ worlds: WorldSummary[] }` | `401`, `403` |
| `POST` | `/api/worlds` | `{ name, slug, calendarName? }` | `201` `{ world }` | `400`, `409` duplicate slug |

---

## Hybrid Live Map (`/api/worlds/[slug]/...`)

### `GET /api/worlds/[slug]/atlas`
- **Query:** `?eraId=...&year=...&sequence=...` (optional checkpoint filter)
- **Response `200`:**
  ```json
  {
    "world": { "id", "slug", "name", "factionPalette" },
    "maps": [],
    "markers": [],
    "regions": [],
    "checkpoints": [{ "id", "eraId", "eraCode", "year", "sequenceOrder", "label" }],
    "activeCheckpoint": { "eraId", "year", "sequenceOrder", "label" }
  }
  ```

### `PATCH /api/worlds/[slug]/markers`
- **Body (Zod):** `{ markerId: string, xNorm: number | null, yNorm: number | null, placementStatus: "PLACED" | "UNPLACED" }`
- **Response `200`:** `{ marker }` (validates `0 <= xNorm, yNorm <= 1000` when `PLACED`).

### `POST /api/worlds/[slug]/regions`
- **Body (Zod):** `{ mapId: string, entityId?: string | null, geometryType: "polygon" | "route", points: Array<[number, number]>, colorKey: string, label: string }`
- **Response `201`:** `{ region }`.

### `PATCH /api/worlds/[slug]/regions/[id]` / `DELETE /api/worlds/[slug]/regions/[id]`
- **PATCH Body (Zod):** `{ points?: Array<[number, number]>, colorKey?: string, label?: string, entityId?: string | null }`
- **Response `200`:** `{ region }` or `{ deleted: true }`.

### `POST /api/worlds/[slug]/maps/generate`
- **Body (Zod):** `{ entityId: string, kind: "region" | "city_panorama", parentMapId?: string }`
- **Response `201`:** `{ map }` (stores image via `StorageAdapter`, grounded strictly in `CONFIRMADO`/`CAMPANHA` lore).
- **Errors:** `404` entity missing, `502` Gemini image API error.

---

## Encyclopedia, Timeline & Open Questions

### `GET /api/worlds/[slug]/entities`
- **Query:** `?type=...&q=...&canonStatus=...&secretOnly=true|false`
- **Response `200`:** `{ entities: EntityCard[] }`

### `GET /api/worlds/[slug]/entities/[id]`
- **Response `200`:** `{ entity, sources: EntitySource[], eraStates: EntityEraState[], relations: EntityRelationView[], markers: MapMarker[] }`

### `GET /api/worlds/[slug]/timeline`
- **Query:** `?eraId=...&format=FULL|CIVIL|NUMERIC|YEAR_ONLY`
- **Response `200`:** `{ eras, calendar, events: TimelineEventView[] }`

### `GET /api/worlds/[slug]/questions`
- **Query:** `?priority=ALTA|MÉDIA|BAIXA&status=EM_ABERTO|PARCIAL|RESPONDIDA`
- **Response `200`:** `{ questions: OpenQuestion[] }`

---

## Living Update Box, 1-Click Proposals & Google Docs Sync

### `POST /api/worlds/[slug]/updates/analyze`
- **Body (Zod):** `{ text: string, linkedQuestionId?: string }`
- **Response `201`:** `{ proposal: SyncProposalWithWrites }` (creates `PENDING` `sync_proposal` + `1:N` `sync_proposal_doc_writes`).
- **Errors:** `400` empty text, `502` Gemini failure.

### `GET /api/worlds/[slug]/proposals`
- **Query:** `?status=PENDING|APPROVED|REJECTED`
- **Response `200`:** `{ proposals: SyncProposalWithWrites[], auditLog: SyncAuditLog[] }`

### `POST /api/worlds/[slug]/proposals/[id]/apply`
- **Body (Zod, optional overrides edited on Preview Card):**
  `{ editedMutations?: ProposedMutations, editedDocWrites?: Array<{ id: string, proposedDocAppendMd: string }> }`
- **Response `200`:** `{ proposalStatus: "APPROVED" | "PARTIAL_FAILED", docResults: Array<{ writeId, targetDocId, applyStatus, docRevisionAfter?, errorMessage? }>, updatedAtlasNeeded: true }`
- **Errors:** `404` proposal missing, `409` already resolved cleanly, `502` if a Google Doc write failed (partially applied writes are preserved in `sync_proposal_doc_writes` for idempotent retry).

### `POST /api/worlds/[slug]/proposals/[id]/reject`
- **Response `200`:** `{ proposal: { id, status: "REJECTED" } }`.

### `POST /api/worlds/[slug]/sync/pull`
- **Body (Zod):** `{ docBindingIds?: string[] }` (defaults to all bound Docs for the world).
- **Response `200`:** `{ checkedDocs: number, changedDocs: number, createdProposals: SyncProposalWithWrites[] }`.
- **Errors:** `401` Google auth required, `502` Docs/Drive/Gemini error.
