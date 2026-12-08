import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  DEFAULT_HUB_TAB_TITLE,
  ProtectedProseTabError,
  assertNotFirstTab,
  extractTextFromDocsBody,
  flattenDocsTabs,
  type DocsBodyLike,
  type DocsSyncAdapter,
  type DocsTabLike,
  type DocTabContent,
  type GoogleDocSnapshot,
} from './types';

const execFileAsync = promisify(execFile);

export interface CliCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export type CliRunner = (
  command: 'gdocs' | 'gdrive',
  args: string[],
  env?: Record<string, string | undefined>
) => Promise<CliCommandResult>;

export interface LocalCliSyncAdapterOptions {
  accountEmail?: string;
  runner?: CliRunner;
}

function quoteCmdArg(arg: string): string {
  if (/^[A-Za-z0-9_./:=+-]+$/.test(arg)) {
    return arg;
  }
  return `"${arg.replace(/"/g, '\\"')}"`;
}

export const defaultCliRunner: CliRunner = async (command, args, env) => {
  const mergedEnv: NodeJS.ProcessEnv = {
    ...process.env,
    ...env,
  };

  try {
    if (process.platform === 'win32') {
      const cmdLine = [command, ...args.map(quoteCmdArg)].join(' ');
      const { stdout, stderr } = await execFileAsync(
        'cmd.exe',
        ['/d', '/s', '/c', cmdLine],
        {
          env: mergedEnv,
          windowsVerbatimArguments: true,
          maxBuffer: 20 * 1024 * 1024,
        }
      );
      return { stdout, stderr, exitCode: 0 };
    }

    const { stdout, stderr } = await execFileAsync(command, args, {
      env: mergedEnv,
      maxBuffer: 20 * 1024 * 1024,
    });
    return { stdout, stderr, exitCode: 0 };
  } catch (err: unknown) {
    const execErr = err as {
      stdout?: string;
      stderr?: string;
      code?: number | string;
      message?: string;
    };
    return {
      stdout: execErr.stdout ?? '',
      stderr: execErr.stderr ?? execErr.message ?? 'CLI execution failed',
      exitCode: typeof execErr.code === 'number' ? execErr.code : 1,
    };
  }
};

async function withTempFile<T>(
  filename: string,
  content: string,
  fn: (filePath: string) => Promise<T>
): Promise<T> {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'alberon-gdocs-'));
  const filePath = path.join(tempDir, filename);
  try {
    await writeFile(filePath, content, 'utf8');
    return await fn(filePath);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

function tryParseJson<T>(raw: string): T | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Handle optional warning/status lines before JSON payload
    const firstBrace = trimmed.search(/[{[]/);
    if (firstBrace > 0) {
      try {
        return JSON.parse(trimmed.slice(firstBrace)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

interface RawListTabEntry {
  tabId?: string;
  id?: string;
  title?: string;
  tabProperties?: {
    tabId?: string;
    title?: string;
  };
  childTabs?: RawListTabEntry[];
}

function parseListTabsOutput(raw: string): Array<{ tabId: string; title: string }> {
  const parsed = tryParseJson<RawListTabEntry[] | { tabs?: RawListTabEntry[] }>(
    raw
  );

  if (parsed) {
    const rawList = Array.isArray(parsed) ? parsed : parsed.tabs ?? [];
    const results: Array<{ tabId: string; title: string }> = [];
    const visit = (items: RawListTabEntry[]) => {
      for (const item of items) {
        const tabId = (
          item.tabId ??
          item.id ??
          item.tabProperties?.tabId ??
          ''
        ).trim();
        const title = (
          item.title ??
          item.tabProperties?.title ??
          'Untitled'
        ).trim();
        if (tabId) {
          results.push({ tabId, title });
        }
        if (item.childTabs && item.childTabs.length > 0) {
          visit(item.childTabs);
        }
      }
    };
    visit(rawList);
    if (results.length > 0) {
      return results;
    }
  }

  // Fallback for tabular text output from `gdocs readonly list-tabs`
  const results: Array<{ tabId: string; title: string }> = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('Tab ID') || trimmed.startsWith('---')) {
      continue;
    }
    const match = /^(t\.[A-Za-z0-9_-]+)\s+(.+?)(?:\s+\d+\s+\d+)?$/.exec(trimmed);
    if (match) {
      results.push({ tabId: match[1].trim(), title: match[2].trim() });
    }
  }
  return results;
}

interface RawReadDocJson {
  title?: string;
  revisionId?: string;
  text?: string;
  body?: DocsBodyLike;
  tabs?: DocsTabLike[];
}

function extractTextFromReadJson(data: RawReadDocJson | null, rawStdout: string): string {
  if (!data) {
    return rawStdout;
  }
  if (typeof data.text === 'string') {
    return data.text;
  }
  if (data.body) {
    return extractTextFromDocsBody(data.body);
  }
  return '';
}

/**
 * Local Google Docs/Drive sync adapter backed by `gdocs` and `gdrive` CLIs
 * with `AGY_ACCOUNT` set (defaulting to `midlandd2@gmail.com`).
 */
export class LocalCliSyncAdapter implements DocsSyncAdapter {
  readonly mode = 'local-cli' as const;
  private readonly accountEmail: string;
  private readonly runner: CliRunner;

  constructor(options: LocalCliSyncAdapterOptions = {}) {
    this.accountEmail = options.accountEmail ?? 'midlandd2@gmail.com';
    this.runner = options.runner ?? defaultCliRunner;
  }

  private async runCli(
    command: 'gdocs' | 'gdrive',
    args: string[]
  ): Promise<string> {
    const res = await this.runner(command, args, {
      AGY_ACCOUNT: this.accountEmail,
    });
    if (res.exitCode !== 0) {
      throw new Error(
        `${command} ${args.join(' ')} failed (exit ${res.exitCode}): ${
          res.stderr || res.stdout
        }`.trim()
      );
    }
    return res.stdout;
  }

  async getDocMetadata(googleDocId: string): Promise<{
    revisionId: string | null;
    modifiedTime: string | null;
  }> {
    const stdout = await this.runCli('gdrive', [
      'readonly',
      'info',
      googleDocId,
      '--json',
    ]);
    const parsed = tryParseJson<{
      headRevisionId?: string | null;
      revisionId?: string | null;
      version?: string | number | null;
      modifiedTime?: string | null;
    }>(stdout);

    if (!parsed) {
      return { revisionId: null, modifiedTime: null };
    }

    const revRaw =
      parsed.headRevisionId ??
      parsed.revisionId ??
      (parsed.version !== undefined && parsed.version !== null
        ? String(parsed.version)
        : null);

    return {
      revisionId: revRaw ? String(revRaw) : null,
      modifiedTime: parsed.modifiedTime ?? null,
    };
  }

  private async listTabs(
    googleDocId: string
  ): Promise<Array<{ tabId: string; title: string }>> {
    const stdout = await this.runCli('gdocs', [
      'readonly',
      'list-tabs',
      googleDocId,
      '--json',
    ]);
    return parseListTabsOutput(stdout);
  }

  async readDocWithTabs(googleDocId: string): Promise<GoogleDocSnapshot> {
    const [readStdout, metadata] = await Promise.all([
      this.runCli('gdocs', [
        'readonly',
        'read',
        googleDocId,
        '--comments=false',
        '--json',
      ]),
      this.getDocMetadata(googleDocId),
    ]);

    const readJson = tryParseJson<RawReadDocJson>(readStdout);
    let tabs: DocTabContent[] = [];

    if (readJson?.tabs && readJson.tabs.length > 0) {
      tabs = flattenDocsTabs(readJson.tabs);
    }

    if (tabs.length === 0) {
      const discoveredTabs = await this.listTabs(googleDocId);
      if (discoveredTabs.length <= 1) {
        const firstTab = discoveredTabs[0] ?? {
          tabId: 't.0',
          title: 'Tab 1',
        };
        tabs = [
          {
            tabId: firstTab.tabId,
            title: firstTab.title,
            text: extractTextFromReadJson(readJson, readStdout),
          },
        ];
      } else {
        const perTabReads = await Promise.all(
          discoveredTabs.map(async (tab) => {
            const tabStdout = await this.runCli('gdocs', [
              'readonly',
              'read',
              googleDocId,
              '--tab',
              tab.tabId,
              '--comments=false',
              '--json',
            ]);
            const tabJson = tryParseJson<RawReadDocJson>(tabStdout);
            return {
              tabId: tab.tabId,
              title: tab.title,
              text: extractTextFromReadJson(tabJson, tabStdout),
            };
          })
        );
        tabs = perTabReads;
      }
    }

    return {
      googleDocId,
      title: readJson?.title ?? '',
      revisionId: readJson?.revisionId ?? metadata.revisionId ?? null,
      modifiedTime: metadata.modifiedTime,
      tabs,
    };
  }

  async ensureHubTab(
    googleDocId: string,
    tabTitle = DEFAULT_HUB_TAB_TITLE
  ): Promise<{ tabId: string; title: string }> {
    const existingTabs = await this.listTabs(googleDocId);
    const normalizedTarget = tabTitle.trim().toLowerCase();
    const existing = existingTabs.find(
      (tab) => tab.title.trim().toLowerCase() === normalizedTarget
    );

    if (existing) {
      return { tabId: existing.tabId, title: existing.title };
    }

    const createStdout = await this.runCli('gdocs', [
      'mutate',
      'create-tab',
      googleDocId,
      '--title',
      tabTitle,
      '--json',
    ]);

    const parsed = tryParseJson<{
      tabId?: string;
      id?: string;
      title?: string;
      tabProperties?: { tabId?: string; title?: string };
      replies?: Array<{
        addDocumentTab?: {
          tabProperties?: { tabId?: string; title?: string };
        };
      }>;
    }>(createStdout);

    let createdTabId =
      parsed?.tabId ??
      parsed?.id ??
      parsed?.tabProperties?.tabId ??
      parsed?.replies?.[0]?.addDocumentTab?.tabProperties?.tabId;

    if (!createdTabId) {
      const refreshedTabs = await this.listTabs(googleDocId);
      const found = refreshedTabs.find(
        (tab) => tab.title.trim().toLowerCase() === normalizedTarget
      );
      createdTabId = found?.tabId;
    }

    if (!createdTabId) {
      throw new Error(
        `Failed to resolve tabId after creating tab "${tabTitle}" in doc "${googleDocId}"`
      );
    }

    return { tabId: createdTabId, title: tabTitle };
  }

  async appendToTab(
    googleDocId: string,
    tabId: string,
    blockText: string
  ): Promise<{ revisionId: string | null }> {
    const tabs = await this.listTabs(googleDocId);
    const firstTabId = tabs[0]?.tabId ?? null;
    if (!firstTabId) {
      throw new ProtectedProseTabError(
        `Cannot verify primary Tab 1 (Aba 1) for doc "${googleDocId}"; refusing append to "${tabId}".`
      );
    }
    const targetTab = tabs.find((tab) => tab.tabId === tabId);

    assertNotFirstTab(tabId, firstTabId, targetTab?.title);

    const payload = blockText.endsWith('\n') ? blockText : `${blockText}\n`;
    const normalizedPayload = payload.startsWith('\n')
      ? payload
      : `\n${payload}`;

    // Write batch ops to a temporary JSON file so multi-line blockText never
    // crosses Windows cmd.exe command-line boundaries.
    const opsJson = JSON.stringify([
      {
        op: 'append',
        text: normalizedPayload,
      },
    ]);

    const stdout = await withTempFile('ops.json', opsJson, (opsFilePath) =>
      this.runCli('gdocs', [
        'mutate',
        'batch',
        googleDocId,
        '-f',
        opsFilePath,
        '--tab',
        tabId,
        '--json',
      ])
    );

    const parsed = tryParseJson<{
      revisionId?: string | null;
      writeControl?: { requiredRevisionId?: string | null };
    }>(stdout);

    return {
      revisionId:
        parsed?.revisionId ?? parsed?.writeControl?.requiredRevisionId ?? null,
    };
  }

  async createDocInFolder(
    folderId: string,
    title: string,
    initialMarkdown: string
  ): Promise<{ googleDocId: string }> {
    const cleanTitle = title.replace(/\r?\n/g, ' ').trim();
    const trimmedFolder = folderId.trim();

    let stdout: string;
    if (initialMarkdown.trim().length > 0) {
      stdout = await withTempFile('initial.md', initialMarkdown, (mdPath) => {
        const args = ['mutate', 'import-md', mdPath, '--title', cleanTitle];
        if (trimmedFolder) {
          args.push('--folder', trimmedFolder);
        }
        args.push('--json');
        return this.runCli('gdocs', args);
      });
    } else {
      const args = ['mutate', 'create', '--title', cleanTitle];
      if (trimmedFolder) {
        args.push('--folder', trimmedFolder);
      }
      args.push('--json');
      stdout = await this.runCli('gdocs', args);
    }

    const parsed = tryParseJson<{
      documentId?: string;
      id?: string;
      docId?: string;
      googleDocId?: string;
    }>(stdout);

    let googleDocId =
      parsed?.documentId ?? parsed?.id ?? parsed?.docId ?? parsed?.googleDocId;

    if (!googleDocId) {
      const urlMatch = /\/document\/d\/([A-Za-z0-9_-]+)/.exec(stdout);
      googleDocId = urlMatch?.[1];
    }

    if (!googleDocId) {
      throw new Error(
        `Failed to parse created Google Doc ID from CLI output: ${stdout}`
      );
    }

    return { googleDocId };
  }
}
