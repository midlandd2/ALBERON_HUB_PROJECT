# AI, Calendar & Sync Contracts: Alberon Hub (v1)

## 1. Adapter Interfaces

```ts
export interface StorageAdapter {
  put(key: string, data: Buffer, contentType: string): Promise<string>;
  get(key: string): Promise<{ data: Buffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
  getPublicUrl(key: string): string; // e.g. "/api/assets/<safeKey>"
}

export interface DocTabContent {
  tabId: string;
  title: string;
  text: string;
}

export interface GoogleDocSnapshot {
  googleDocId: string;
  title: string;
  revisionId: string | null;
  modifiedTime: string | null;
  tabs: DocTabContent[];
}

export interface DocsSyncAdapter {
  readonly mode: 'local-cli' | 'google-oauth';
  getDocMetadata(googleDocId: string): Promise<{ revisionId: string | null; modifiedTime: string | null }>;
  readDocWithTabs(googleDocId: string): Promise<GoogleDocSnapshot>;
  ensureHubTab(googleDocId: string, tabTitle?: string): Promise<{ tabId: string; title: string }>;
  appendToTab(googleDocId: string, tabId: string, blockText: string): Promise<{ revisionId: string | null }>;
  createDocInFolder(folderId: string, title: string, initialMarkdown: string): Promise<{ googleDocId: string }>;
}
```

---

## 2. Garian Calendar Configuration & Formats

```ts
export type CanonStatus = 'CONFIRMADO' | 'INFERIDO' | 'TRADIÇÃO' | 'INCERTO' | 'CAMPANHA';
export type GarianDateFormat = 'FULL' | 'CIVIL' | 'NUMERIC' | 'YEAR_ONLY';

export interface CalendarSystemConfig {
  name: string;
  months: Array<{ index: number; name: string; season: string; days: number }>; // 12 x 30
  weekdays: string[]; // ["Alvor", "Ofício", "Mercado", "Conselho", "Vigília", "Convívio"]
  intercalaryDays: Array<{ order: number; name: string; theme: string; leapOnly?: boolean }>;
  leapRule: { divisibleBy: number; exceptDivisibleBy: number }; // 4, 128
}
```

- **Civic Week Invariant:** Because `30 % 6 === 0` and Dias da Concordância sit outside the 6-day week, `weekdayIndex = (day - 1) % 6` for every month `1..12`.
- **Example:** `14/06/23 E.E.` -> `(14 - 1) % 6 = 1` (`Ofício`), month `6` (`Ceifa`) -> `"Ofício, 14 de Ceifa de 23 E.E."` (`FULL`), `"14 de Ceifa, 23 E.E."` (`CIVIL`), `"14/06/23 E.E."` (`NUMERIC`), `"23 E.E."` (`YEAR_ONLY`).

---

## 3. Gemini Structured Extraction Schema (`ExtractionResult`)

```ts
export interface ExtractionResult {
  summary: string;
  entitiesToUpsert: Array<{
    existingEntityId?: string | null;
    type: 'region' | 'settlement' | 'faction' | 'character' | 'race' | 'religion' | 'session' | 'artifact' | 'lore_topic';
    name: string;
    aliases?: string[];
    summary: string;
    hubNoteMd: string;
    canonStatus: CanonStatus;
    isSecret: boolean;
    archiveReason?: string | null; // only in GOOGLE_DOC_DIFF when Aba 1 removes/retracts lore
  }>;
  eraStates: Array<{
    entityName: string;
    eraCode: string;
    yearFrom?: number | null;
    yearTo?: number | null;
    monthIndex?: number | null;
    day?: number | null;
    sequenceOrder: number;
    milestoneTitle?: string | null;
    controllingFactionName?: string | null;
    alignmentColorKey: 'vermelho' | 'azul' | 'amarelo' | 'verde' | 'neutro';
    statusLabel: string;
    notes?: string | null;
    canonStatus: CanonStatus;
  }>;
  relations: Array<{
    fromName: string;
    toName: string;
    relationType: string;
    canonStatus: CanonStatus;
    isSecret: boolean;
  }>;
  timelineEvents: Array<{
    eraCode: string;
    year?: number | null;
    monthIndex?: number | null;
    day?: number | null;
    sequenceOrder: number;
    datePrecision: 'FULL' | 'CIVIL' | 'YEAR_ONLY' | 'ERA_ONLY' | 'UNDATED';
    title: string;
    description: string;
    canonStatus: CanonStatus;
    isSecret: boolean;
    linkedEntityNames: string[];
  }>;
  questionUpdates: Array<{
    questionId?: string | null;
    codeOrHint: string;
    newStatus: 'EM_ABERTO' | 'PARCIAL' | 'RESPONDIDA';
    answerSummary: string;
  }>;
  canonConflicts: Array<{
    severity: 'WARNING' | 'CONFLICT';
    entityName: string;
    existingCanonStatus: CanonStatus;
    message: string;
  }>;
  docWrites: Array<{
    targetDocBindingId: string;
    entryTitle: string;
    canonStatus: CanonStatus;
    bodyMarkdown: string;
  }>;
}
```

---

## 4. `HUB-ENTRY` Anti-Loop Block Grammar

Every block appended to a bound Doc's `Registros do Hub` tab uses:

```text
### [HUB-ENTRY:<uuid> | <iso_timestamp> | <canon_status>] <entryTitle>
<bodyMarkdown>

---
```

- **Regex for detection:** `/^### \[HUB-ENTRY:([0-9a-f-]{36})\s*\|\s*([^|\]]+)\s*\|\s*([^\]]+)\]\s*(.+)$/gm`
- **Anti-loop rule:** During `Fluxo B`, any `HUB-ENTRY` block whose `<uuid>` exists in `sync_audit_log` (or `sync_proposal_doc_writes` with `apply_status = 'APPLIED'`) is stripped before computing diffs against `last_synced_text`.
- **Aba 1 protection invariant:** `DocsSyncAdapter.appendToTab` MUST verify `tabId !== firstTabId` (refusing writes if `tabTitle === 'Tab 1'` / `Aba 1` or matches the primary prose tab ID).
