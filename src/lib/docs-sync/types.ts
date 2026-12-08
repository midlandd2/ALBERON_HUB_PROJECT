export const DEFAULT_HUB_TAB_TITLE = 'Registros do Hub';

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
  getDocMetadata(googleDocId: string): Promise<{
    revisionId: string | null;
    modifiedTime: string | null;
  }>;
  readDocWithTabs(googleDocId: string): Promise<GoogleDocSnapshot>;
  ensureHubTab(
    googleDocId: string,
    tabTitle?: string
  ): Promise<{ tabId: string; title: string }>;
  appendToTab(
    googleDocId: string,
    tabId: string,
    blockText: string
  ): Promise<{ revisionId: string | null }>;
  createDocInFolder(
    folderId: string,
    title: string,
    initialMarkdown: string
  ): Promise<{ googleDocId: string }>;
}

/**
 * Raised whenever any code attempts to mutate Tab 1 / Aba 1 (primary canonical prose tab).
 */
export class ProtectedProseTabError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProtectedProseTabError';
  }
}

const PROTECTED_FIRST_TAB_TITLES = new Set(['tab 1', 'aba 1']);

/**
 * Enforces the Aba 1 protection invariant: Hub writes must never target the primary prose tab.
 */
export function assertNotFirstTab(
  tabId: string,
  firstTabId: string | null | undefined,
  tabTitle?: string
): void {
  const normalizedTabId = tabId.trim();
  if (!normalizedTabId) {
    throw new ProtectedProseTabError(
      'Refusing write without an explicit non-primary tabId (defaulting to Tab 1 / Aba 1 is forbidden).'
    );
  }

  if (firstTabId && normalizedTabId === firstTabId) {
    throw new ProtectedProseTabError(
      `Refusing write to protected primary prose tab "${normalizedTabId}" (Tab 1 / Aba 1).`
    );
  }

  if (tabTitle && PROTECTED_FIRST_TAB_TITLES.has(tabTitle.trim().toLowerCase())) {
    throw new ProtectedProseTabError(
      `Refusing write to protected primary prose tab "${tabTitle.trim()}" (${normalizedTabId}).`
    );
  }
}

export interface DocsParagraphElementLike {
  textRun?: { content?: string | null } | null;
}

export interface DocsStructuralElementLike {
  paragraph?: { elements?: DocsParagraphElementLike[] | null } | null;
  table?: {
    tableRows?: Array<{
      tableCells?: Array<{
        content?: DocsStructuralElementLike[] | null;
      }> | null;
    }> | null;
  } | null;
  tableOfContents?: {
    content?: DocsStructuralElementLike[] | null;
  } | null;
}

export interface DocsBodyLike {
  content?: DocsStructuralElementLike[] | null;
}

export interface DocsTabLike {
  tabProperties?: {
    tabId?: string | null;
    title?: string | null;
  } | null;
  documentTab?: {
    body?: DocsBodyLike | null;
  } | null;
  childTabs?: DocsTabLike[] | null;
}

/**
 * Extracts plain text from a Google Docs API DocumentTab body structure.
 */
export function extractTextFromDocsBody(
  body: DocsBodyLike | null | undefined
): string {
  if (!body?.content || body.content.length === 0) {
    return '';
  }

  const chunks: string[] = [];

  const visitElements = (elements: DocsStructuralElementLike[] | null | undefined) => {
    if (!elements) {
      return;
    }
    for (const element of elements) {
      if (element.paragraph?.elements) {
        for (const pe of element.paragraph.elements) {
          if (pe.textRun?.content) {
            chunks.push(pe.textRun.content);
          }
        }
      }
      if (element.table?.tableRows) {
        for (const row of element.table.tableRows) {
          if (!row.tableCells) continue;
          const cellTexts: string[] = [];
          for (const cell of row.tableCells) {
            const cellStr = extractTextFromDocsBody({ content: cell.content }).trim();
            cellTexts.push(cellStr);
          }
          chunks.push(`${cellTexts.join(' | ')}\n`);
        }
      }
      if (element.tableOfContents?.content) {
        visitElements(element.tableOfContents.content);
      }
    }
  };

  visitElements(body.content);
  return chunks.join('');
}

/**
 * Flattens nested Google Docs API Tab trees into an ordered DocTabContent array.
 */
export function flattenDocsTabs(
  tabs: DocsTabLike[] | null | undefined
): DocTabContent[] {
  if (!tabs || tabs.length === 0) {
    return [];
  }

  const flattened: DocTabContent[] = [];
  const visit = (tabList: DocsTabLike[]) => {
    for (const tab of tabList) {
      const tabId = tab.tabProperties?.tabId?.trim() ?? '';
      const title = tab.tabProperties?.title?.trim() ?? 'Untitled';
      const text = extractTextFromDocsBody(tab.documentTab?.body);
      if (tabId) {
        flattened.push({ tabId, title, text });
      }
      if (tab.childTabs && tab.childTabs.length > 0) {
        visit(tab.childTabs);
      }
    }
  };

  visit(tabs);
  return flattened;
}
