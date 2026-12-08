import type { CanonStatus } from '@/lib/canon/protocol';

export interface HubEntryInput {
  uuid: string;
  isoTimestamp: string;
  canonStatus: CanonStatus;
  title: string;
  bodyMarkdown: string;
}

export interface ParsedHubEntry {
  uuid: string;
  isoTimestamp: string;
  canonStatus: string;
  title: string;
  bodyMarkdown: string;
  rawBlock: string;
}

interface HubEntrySpan {
  entry: ParsedHubEntry;
  startLine: number;
  endLine: number;
}

// Matches `### [HUB-ENTRY:<uuid> | <iso_timestamp> | <canon_status>] <title>`
// tolerating leading/trailing horizontal spaces normalized by Google Docs.
const HUB_ENTRY_HEADER_REGEX =
  /^[ \t]*###[ \t]+\[HUB-ENTRY:([^\s|\]]+)\s*\|\s*([^|\]]+?)\s*\|\s*([^\]]+?)\]\s*(.+?)[ \t]*$/;

const BLOCK_SEPARATOR_REGEX = /^[ \t]*---[ \t]*$/;

function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

function isBlockTerminatorSeparator(lines: string[], sepIndex: number): boolean {
  let sawLaterSeparatorBeforeBoundary = false;
  for (let k = sepIndex + 1; k < lines.length; k += 1) {
    if (HUB_ENTRY_HEADER_REGEX.test(lines[k])) {
      // If another `---` appeared before the next HUB-ENTRY header, `sepIndex` was internal.
      return !sawLaterSeparatorBeforeBoundary;
    }
    if (BLOCK_SEPARATOR_REGEX.test(lines[k])) {
      sawLaterSeparatorBeforeBoundary = true;
    }
  }
  return !sawLaterSeparatorBeforeBoundary;
}

function scanHubEntrySpans(normalizedText: string): {
  lines: string[];
  spans: HubEntrySpan[];
} {
  const lines = normalizedText.split('\n');
  const spans: HubEntrySpan[] = [];

  let i = 0;
  while (i < lines.length) {
    const headerMatch = HUB_ENTRY_HEADER_REGEX.exec(lines[i]);
    if (!headerMatch) {
      i += 1;
      continue;
    }

    const startLine = i;
    let bodyEndLine = lines.length;
    let endLine = lines.length;

    for (let j = i + 1; j < lines.length; j += 1) {
      if (HUB_ENTRY_HEADER_REGEX.test(lines[j])) {
        bodyEndLine = j;
        endLine = j;
        break;
      }
      if (
        BLOCK_SEPARATOR_REGEX.test(lines[j]) &&
        isBlockTerminatorSeparator(lines, j)
      ) {
        bodyEndLine = j;
        endLine = j + 1;
        break;
      }
    }

    const bodyLines = lines
      .slice(startLine + 1, bodyEndLine)
      .map((line) => line.replace(/[ \t]+$/g, ''));

    const bodyMarkdown = bodyLines.join('\n').trim();
    const rawBlock = lines.slice(startLine, endLine).join('\n');

    spans.push({
      startLine,
      endLine,
      entry: {
        uuid: headerMatch[1].trim(),
        isoTimestamp: headerMatch[2].trim(),
        canonStatus: headerMatch[3].trim(),
        title: headerMatch[4].trim(),
        bodyMarkdown,
        rawBlock,
      },
    });

    i = endLine;
  }

  return { lines, spans };
}

/**
 * Formats a deterministic HUB-ENTRY block for appending to a bound Doc's
 * `Registros do Hub` tab.
 */
export function formatHubEntryBlock(input: HubEntryInput): string {
  const cleanTitle = input.title.replace(/\r\n?/g, ' ').replace(/\n/g, ' ').trim();
  const cleanBody = normalizeLineEndings(input.bodyMarkdown)
    .replace(/^[ \t]*---[ \t]*$/gm, '***')
    .trim();
  const header = `### [HUB-ENTRY:${input.uuid.trim()} | ${input.isoTimestamp.trim()} | ${input.canonStatus}] ${cleanTitle}`;

  if (!cleanBody) {
    return `${header}\n\n---\n`;
  }

  return `${header}\n${cleanBody}\n\n---\n`;
}

/**
 * Parses all HUB-ENTRY blocks in a tab's text, tolerating CRLF and whitespace
 * normalizations introduced by Google Docs.
 */
export function parseHubEntries(tabText: string): ParsedHubEntry[] {
  if (!tabText) {
    return [];
  }
  const normalized = normalizeLineEndings(tabText);
  return scanHubEntrySpans(normalized).spans.map((span) => span.entry);
}

/**
 * Strips any HUB-ENTRY block whose UUID is in `knownUuids`, returning the
 * remaining normalized text and the list of ignored UUIDs.
 */
export function stripKnownHubEntries(
  tabText: string,
  knownUuids: Set<string>
): { cleanedText: string; ignoredUuids: string[] } {
  if (!tabText) {
    return { cleanedText: '', ignoredUuids: [] };
  }

  const normalized = normalizeLineEndings(tabText);
  const { lines, spans } = scanHubEntrySpans(normalized);

  if (spans.length === 0) {
    const cleaned = lines
      .map((line) => line.replace(/[ \t]+$/g, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { cleanedText: cleaned, ignoredUuids: [] };
  }

  const ignoredUuids: string[] = [];
  const keptLines: string[] = [];
  let cursor = 0;

  for (const span of spans) {
    while (cursor < span.startLine) {
      keptLines.push(lines[cursor]);
      cursor += 1;
    }

    if (knownUuids.has(span.entry.uuid)) {
      ignoredUuids.push(span.entry.uuid);
    } else {
      for (let k = span.startLine; k < span.endLine; k += 1) {
        keptLines.push(lines[k]);
      }
    }

    cursor = span.endLine;
  }

  while (cursor < lines.length) {
    keptLines.push(lines[cursor]);
    cursor += 1;
  }

  const cleanedText = keptLines
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanedText, ignoredUuids };
}
