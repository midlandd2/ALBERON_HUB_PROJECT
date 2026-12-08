import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDb, ensureSchema } from '@/db';
import { oauthTokens } from '@/db/schema';
import { getEnv } from '@/lib/env';
import {
  CliBinaryNotFoundError,
  ProtectedProseTabError,
  assertNotFirstTab,
  defaultCliRunner,
  LocalCliSyncAdapter,
  GoogleOAuthSyncAdapter,
  getDocsSyncAdapter,
  encryptOAuthTokens,
  decryptOAuthTokens,
  quoteCmdArg,
  resolveCliPath,
  type CliRunner,
  type DocsApiClient,
  type DriveApiClient,
  type OAuth2ClientLike,
} from '@/lib/docs-sync';

describe('assertNotFirstTab guard', () => {
  it('throws ProtectedProseTabError for firstTabId, Tab 1, Aba 1, or empty tabId', () => {
    expect(() => assertNotFirstTab('t.0', 't.0', 'Tab 1')).toThrow(
      ProtectedProseTabError
    );
    expect(() => assertNotFirstTab('t.other', 't.99', 'Aba 1')).toThrow(
      ProtectedProseTabError
    );
    expect(() => assertNotFirstTab('t.other', 't.99', '  tab 1  ')).toThrow(
      ProtectedProseTabError
    );
    expect(() => assertNotFirstTab('', 't.0', 'Registros do Hub')).toThrow(
      ProtectedProseTabError
    );

    expect(() =>
      assertNotFirstTab('t.hub', 't.0', 'Registros do Hub')
    ).not.toThrow();
  });
});

describe('LocalCliSyncAdapter', () => {
  it('reads tabs, refuses appendToTab on Tab 1 (t.0), ensures Registros do Hub, and appends to t.hub', async () => {
    const calls: Array<{
      command: string;
      args: string[];
      env?: Record<string, string | undefined>;
    }> = [];
    let hasHubTab = true;

    const seenTempFiles: string[] = [];
    let capturedBatchOpsJson = '';
    let capturedImportMd = '';

    const runner: CliRunner = vi.fn(async (command, args, env) => {
      for (const arg of args) {
        expect(arg).not.toMatch(/[\r\n]/);
      }
      calls.push({ command, args, env });

      if (
        command === 'gdrive' &&
        args[0] === 'readonly' &&
        args[1] === 'info'
      ) {
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify({
            id: args[2],
            name: 'ALBERON (SESSÕES)',
            modifiedTime: '2026-12-08T10:00:00Z',
            headRevisionId: 'rev-cli-42',
          }),
        };
      }

      if (
        command === 'gdocs' &&
        args[0] === 'readonly' &&
        args[1] === 'list-tabs'
      ) {
        const tabs = [
          { tabId: 't.0', title: 'Tab 1', index: 0, nestingLevel: 0 },
          ...(hasHubTab
            ? [
                {
                  tabId: 't.hub',
                  title: 'Registros do Hub',
                  index: 1,
                  nestingLevel: 0,
                },
              ]
            : []),
        ];
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify(tabs),
        };
      }

      if (command === 'gdocs' && args[0] === 'readonly' && args[1] === 'read') {
        const tabFlagIdx = args.indexOf('--tab');
        const tabId = tabFlagIdx !== -1 ? args[tabFlagIdx + 1] : null;
        if (tabId === 't.hub') {
          return {
            exitCode: 0,
            stderr: '',
            stdout: JSON.stringify({
              title: 'ALBERON (SESSÕES)',
              revisionId: 'rev-cli-42',
              body: {
                content: [
                  {
                    paragraph: {
                      elements: [{ textRun: { content: 'Hub log text\n' } }],
                    },
                  },
                ],
              },
            }),
          };
        }
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify({
            title: 'ALBERON (SESSÕES)',
            revisionId: 'rev-cli-42',
            tabs: [
              {
                tabProperties: { tabId: 't.0', title: 'Tab 1' },
                documentTab: {
                  body: {
                    content: [
                      {
                        paragraph: {
                          elements: [
                            { textRun: { content: 'Prosa canônica Aba 1\n' } },
                          ],
                        },
                      },
                    ],
                  },
                },
              },
              ...(hasHubTab
                ? [
                    {
                      tabProperties: {
                        tabId: 't.hub',
                        title: 'Registros do Hub',
                      },
                      documentTab: {
                        body: {
                          content: [
                            {
                              paragraph: {
                                elements: [
                                  { textRun: { content: 'Hub log text\n' } },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    },
                  ]
                : []),
            ],
          }),
        };
      }

      if (
        command === 'gdocs' &&
        args[0] === 'mutate' &&
        args[1] === 'create-tab'
      ) {
        hasHubTab = true;
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify({
            tabId: 't.hub',
            title: 'Registros do Hub',
          }),
        };
      }

      if (
        command === 'gdocs' &&
        args[0] === 'mutate' &&
        args[1] === 'batch'
      ) {
        const fileIdx = args.indexOf('-f');
        const opsPath = fileIdx !== -1 ? args[fileIdx + 1] : '';
        expect(opsPath).toBeTruthy();
        expect(existsSync(opsPath)).toBe(true);
        seenTempFiles.push(opsPath);
        capturedBatchOpsJson = readFileSync(opsPath, 'utf8');
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify({
            writeControl: { requiredRevisionId: 'rev-cli-43' },
          }),
        };
      }

      if (
        command === 'gdocs' &&
        args[0] === 'mutate' &&
        args[1] === 'import-md'
      ) {
        const mdPath = args[2];
        expect(mdPath).toBeTruthy();
        expect(existsSync(mdPath)).toBe(true);
        seenTempFiles.push(mdPath);
        capturedImportMd = readFileSync(mdPath, 'utf8');
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify({
            documentId: 'new-doc-123',
          }),
        };
      }

      if (
        command === 'gdocs' &&
        args[0] === 'mutate' &&
        args[1] === 'create'
      ) {
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify({
            documentId: 'new-empty-doc-456',
          }),
        };
      }

      throw new Error(`Unexpected CLI call: ${command} ${args.join(' ')}`);
    });

    const adapter = new LocalCliSyncAdapter({
      accountEmail: 'midlandd2@gmail.com',
      runner,
    });
    expect(adapter.mode).toBe('local-cli');

    const snapshot = await adapter.readDocWithTabs('doc-1');
    expect(snapshot.title).toBe('ALBERON (SESSÕES)');
    expect(snapshot.revisionId).toBe('rev-cli-42');
    expect(snapshot.modifiedTime).toBe('2026-12-08T10:00:00Z');
    expect(snapshot.tabs).toEqual([
      { tabId: 't.0', title: 'Tab 1', text: 'Prosa canônica Aba 1\n' },
      { tabId: 't.hub', title: 'Registros do Hub', text: 'Hub log text\n' },
    ]);

    // Refuses append on Tab 1 (t.0) without invoking any mutating batch/append command
    await expect(
      adapter.appendToTab('doc-1', 't.0', 'illegal write')
    ).rejects.toThrow(ProtectedProseTabError);
    expect(
      calls.some(
        (c) =>
          c.command === 'gdocs' &&
          c.args[0] === 'mutate' &&
          (c.args[1] === 'batch' || c.args[1] === 'append')
      )
    ).toBe(false);

    // Allows multi-line append on Registros do Hub (t.hub) via temp ops JSON file
    const multiLineEntry =
      '### [HUB-ENTRY:11111111-1111-4111-8111-111111111111 | 2026-12-08T12:00:00Z | CAMPANHA] Teste\nLinha 1\nLinha 2\n\n---';
    const appendRes = await adapter.appendToTab('doc-1', 't.hub', multiLineEntry);
    expect(appendRes.revisionId).toBe('rev-cli-43');
    const batchCall = calls.find(
      (c) =>
        c.command === 'gdocs' &&
        c.args[0] === 'mutate' &&
        c.args[1] === 'batch'
    );
    expect(batchCall).toBeDefined();
    expect(batchCall!.args).toContain('-f');
    expect(batchCall!.args).toContain('--tab');
    expect(batchCall!.args).toContain('t.hub');
    expect(batchCall!.env?.AGY_ACCOUNT).toBe('midlandd2@gmail.com');
    expect(JSON.parse(capturedBatchOpsJson)).toEqual([
      { op: 'append', text: `\n${multiLineEntry}\n` },
    ]);

    // ensureHubTab creates Registros do Hub if absent without touching t.0
    hasHubTab = false;
    const ensured = await adapter.ensureHubTab('doc-1');
    expect(ensured).toEqual({ tabId: 't.hub', title: 'Registros do Hub' });
    expect(
      calls.some(
        (c) =>
          c.command === 'gdocs' &&
          c.args[0] === 'mutate' &&
          c.args[1] === 'create-tab'
      )
    ).toBe(true);

    // createDocInFolder with multi-line markdown uses temp .md file + import-md
    const created = await adapter.createDocInFolder(
      'folder-alberon',
      'Atlas de Alberon (Hub)',
      '# Atlas\n\nDescrição multi-linha.'
    );
    expect(created).toEqual({ googleDocId: 'new-doc-123' });
    expect(capturedImportMd).toBe('# Atlas\n\nDescrição multi-linha.');

    // createDocInFolder with empty markdown uses mutate create
    const createdEmpty = await adapter.createDocInFolder(
      'folder-alberon',
      'Nota Vazia',
      '   '
    );
    expect(createdEmpty).toEqual({ googleDocId: 'new-empty-doc-456' });

    // All temporary files must have been cleaned up in finally blocks
    expect(seenTempFiles).toHaveLength(2);
    for (const tempFilePath of seenTempFiles) {
      expect(existsSync(tempFilePath)).toBe(false);
    }
  });

  it('fails closed with ProtectedProseTabError when list-tabs returns empty', async () => {
    const emptyTabsRunner: CliRunner = vi.fn(async () => ({
      exitCode: 0,
      stderr: '',
      stdout: '[]',
    }));
    const adapter = new LocalCliSyncAdapter({ runner: emptyTabsRunner });
    await expect(
      adapter.appendToTab('doc-empty', 't.hub', 'some text')
    ).rejects.toThrow(ProtectedProseTabError);
  });

  it('falls back to flattenDocsTabs(data.tabs) when per-tab JSON omits top-level text and body', async () => {
    const runner: CliRunner = vi.fn(async (command, args) => {
      if (command === 'gdrive' && args[1] === 'info') {
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify({
            id: 'doc-tabs-fallback',
            modifiedTime: '2026-12-08T10:00:00Z',
            headRevisionId: 'rev-fallback',
          }),
        };
      }
      if (command === 'gdocs' && args[1] === 'list-tabs') {
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify([
            { tabId: 't.0', title: 'Aba 1' },
            { tabId: 't.hub', title: 'Registros do Hub' },
          ]),
        };
      }
      if (command === 'gdocs' && args[1] === 'read') {
        const tabIdx = args.indexOf('--tab');
        if (tabIdx === -1) {
          // Initial read omits `tabs` so adapter falls back to list-tabs + per-tab read
          return {
            exitCode: 0,
            stderr: '',
            stdout: JSON.stringify({
              title: 'Doc Fallback',
              revisionId: 'rev-fallback',
            }),
          };
        }
        // Per-tab read returns nested `tabs[]` without top-level `text` or `body`
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify({
            title: 'Doc Fallback',
            tabs: [
              {
                tabProperties: { tabId: 't.0', title: 'Aba 1' },
                documentTab: {
                  body: {
                    content: [
                      {
                        paragraph: {
                          elements: [{ textRun: { content: 'Texto Aba 1\n' } }],
                        },
                      },
                    ],
                  },
                },
              },
              {
                tabProperties: { tabId: 't.hub', title: 'Registros do Hub' },
                documentTab: {
                  body: {
                    content: [
                      {
                        paragraph: {
                          elements: [{ textRun: { content: 'Texto Hub\n' } }],
                        },
                      },
                    ],
                  },
                },
              },
            ],
          }),
        };
      }
      throw new Error(`Unexpected call: ${command} ${args.join(' ')}`);
    });

    const adapter = new LocalCliSyncAdapter({ runner });
    const snapshot = await adapter.readDocWithTabs('doc-tabs-fallback');
    expect(snapshot.tabs).toEqual([
      { tabId: 't.0', title: 'Aba 1', text: 'Texto Aba 1\n' },
      { tabId: 't.hub', title: 'Registros do Hub', text: 'Texto Hub\n' },
    ]);
  });

  it('resolves gdocs/gdrive CLI paths in priority order and throws clear error when missing', async () => {
    const fakeHome = path.join('C:', 'Users', 'Tester');
    const binCmd = path.join(fakeHome, '.gemini', 'antigravity', 'bin', 'gdocs.cmd');
    const pluginCmd = path.join(
      fakeHome,
      '.gemini',
      'config',
      'plugins',
      'gdocs',
      'skills',
      'gdocs',
      'scripts',
      'gdocs.cmd'
    );
    const customOverride = path.join('C:', 'custom', 'gdocs.cmd');

    // 1) Env override takes priority
    await expect(
      resolveCliPath('gdocs', {
        env: { GDOCS_CLI_PATH: customOverride },
        platform: 'win32',
        homedir: fakeHome,
        fileExists: (p) => p === customOverride || p === binCmd,
        findOnPath: async () => 'C:\\path\\gdocs.cmd',
      })
    ).resolves.toBe(customOverride);

    // Invalid env override throws explicit error naming env var
    await expect(
      resolveCliPath('gdrive', {
        env: { GDRIVE_CLI_PATH: 'C:\\missing\\gdrive.cmd' },
        platform: 'win32',
        homedir: fakeHome,
        fileExists: () => false,
      })
    ).rejects.toThrow(/GDRIVE_CLI_PATH/);

    // 2) PATH resolution when no env override
    await expect(
      resolveCliPath('gdocs', {
        env: {},
        platform: 'win32',
        homedir: fakeHome,
        fileExists: (p) => p === binCmd,
        findOnPath: async () => 'C:\\tools\\gdocs.cmd',
      })
    ).resolves.toBe('C:\\tools\\gdocs.cmd');

    // 3) ~/.gemini/antigravity/bin/<cmd>.cmd fallback
    await expect(
      resolveCliPath('gdocs', {
        env: {},
        platform: 'win32',
        homedir: fakeHome,
        fileExists: (p) => p === binCmd || p === pluginCmd,
        findOnPath: async () => null,
      })
    ).resolves.toBe(binCmd);

    // 4) ~/.gemini/config/plugins/<cmd>/skills/<cmd>/scripts/<cmd>.cmd fallback
    await expect(
      resolveCliPath('gdocs', {
        env: {},
        platform: 'win32',
        homedir: fakeHome,
        fileExists: (p) => p === pluginCmd,
        findOnPath: async () => null,
      })
    ).resolves.toBe(pluginCmd);

    // 5) Missing everywhere -> CliBinaryNotFoundError naming binary, env var, and OAuth
    await expect(
      resolveCliPath('gdocs', {
        env: {},
        platform: 'win32',
        homedir: fakeHome,
        fileExists: () => false,
        findOnPath: async () => null,
      })
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof CliBinaryNotFoundError &&
        /gdocs/.test(err.message) &&
        /GDOCS_CLI_PATH/.test(err.message) &&
        /GOOGLE_CLIENT_ID/.test(err.message)
    );
  });

  it('quotes cmd.exe arguments safely without \\" toggle injection or % env expansion', async () => {
    expect(() => quoteCmdArg('bad\narg')).toThrow(/control characters/i);
    expect(() => quoteCmdArg('bad\0arg')).toThrow(/control characters/i);

    const quotedQuote = quoteCmdArg('x\\" & echo PWNED');
    expect(quotedQuote).not.toContain('\\"');
    expect(quotedQuote).toContain('^&');

    const quotedPct = quoteCmdArg('%USERNAME% 100%');
    expect(quotedPct).toContain('^%');

    if (process.platform === 'win32') {
      const tempDir = await mkdtemp(path.join(os.tmpdir(), 'alberon-cmd-safe-'));
      try {
        const jsPath = path.join(tempDir, 'echo-args.js');
        const cmdPath = path.join(tempDir, 'echo args.cmd');
        await writeFile(
          jsPath,
          'console.log(JSON.stringify(process.argv.slice(2)));',
          'utf8'
        );
        await writeFile(
          cmdPath,
          `@echo off\r\n"${process.execPath}" "${jsPath}" %*\r\n`,
          'utf8'
        );

        const res = await defaultCliRunner(
          'gdocs',
          ['hello world', '%USERNAME%', '100% done', 'x\\" & echo PWNED'],
          { GDOCS_CLI_PATH: cmdPath }
        );
        expect(res.exitCode).toBe(0);
        expect(JSON.parse(res.stdout.trim())).toEqual([
          'hello world',
          '%USERNAME%',
          '100% done',
          'x\\" & echo PWNED',
        ]);
      } finally {
        await rm(tempDir, { recursive: true, force: true });
      }
    }
  });
});

describe('GoogleOAuthSyncAdapter', () => {
  it('reads tabs with includeTabsContent=true, rejects Tab 1 (t.0) append, creates Registros do Hub when absent, and appends to t.hub', async () => {
    let tabsState = [
      {
        tabProperties: { tabId: 't.0', title: 'Tab 1' },
        documentTab: {
          body: {
            content: [
              {
                paragraph: {
                  elements: [{ textRun: { content: 'Prosa original\n' } }],
                },
              },
            ],
          },
        },
      },
    ];

    const batchUpdateCalls: unknown[] = [];

    const docsClient: DocsApiClient = {
      documents: {
        get: vi.fn(async (params) => {
          expect(params.includeTabsContent).toBe(true);
          return {
            data: {
              documentId: params.documentId,
              title: 'Doc OAuth',
              revisionId: 'rev-oauth-1',
              tabs: tabsState,
            },
          };
        }),
        batchUpdate: vi.fn(async (params) => {
          batchUpdateCalls.push(params.requestBody);
          const firstReq = params.requestBody.requests?.[0];
          if (firstReq?.addDocumentTab) {
            const newTitle =
              firstReq.addDocumentTab.tabProperties?.title ??
              'Registros do Hub';
            tabsState = [
              ...tabsState,
              {
                tabProperties: { tabId: 't.hub', title: newTitle },
                documentTab: { body: { content: [] } },
              },
            ];
            return {
              data: {
                documentId: params.documentId,
                replies: [
                  {
                    addDocumentTab: {
                      tabProperties: { tabId: 't.hub', title: newTitle },
                    },
                  },
                ],
                writeControl: { requiredRevisionId: 'rev-oauth-2' },
              },
            };
          }
          return {
            data: {
              documentId: params.documentId,
              replies: [{}],
              writeControl: { requiredRevisionId: 'rev-oauth-3' },
            },
          };
        }),
      },
    };

    const driveClient: DriveApiClient = {
      files: {
        get: vi.fn(async () => ({
          data: {
            id: 'doc-oauth-1',
            name: 'Doc OAuth',
            modifiedTime: '2026-12-08T11:00:00Z',
            headRevisionId: 'rev-oauth-1',
          },
        })),
        create: vi.fn(async () => ({
          data: {
            id: 'created-oauth-doc-99',
          },
        })),
      },
    };

    const adapter = new GoogleOAuthSyncAdapter({
      docsClient,
      driveClient,
    });
    expect(adapter.mode).toBe('google-oauth');

    // ensureHubTab creates Registros do Hub when absent without touching t.0
    const hubTab = await adapter.ensureHubTab('doc-oauth-1');
    expect(hubTab).toEqual({ tabId: 't.hub', title: 'Registros do Hub' });
    expect(batchUpdateCalls).toHaveLength(1);

    // Calling ensureHubTab again finds existing tab without another batchUpdate
    const hubTabAgain = await adapter.ensureHubTab('doc-oauth-1');
    expect(hubTabAgain).toEqual({ tabId: 't.hub', title: 'Registros do Hub' });
    expect(batchUpdateCalls).toHaveLength(1);

    // readDocWithTabs returns both tabs
    const snapshot = await adapter.readDocWithTabs('doc-oauth-1');
    expect(snapshot.tabs.map((t) => t.tabId)).toEqual(['t.0', 't.hub']);
    expect(snapshot.modifiedTime).toBe('2026-12-08T11:00:00Z');

    // appendToTab on t.0 throws ProtectedProseTabError without calling batchUpdate
    await expect(
      adapter.appendToTab('doc-oauth-1', 't.0', 'forbidden write')
    ).rejects.toThrow(ProtectedProseTabError);
    expect(batchUpdateCalls).toHaveLength(1);

    // appendToTab on t.hub succeeds with endOfSegmentLocation.tabId = 't.hub'
    const appendRes = await adapter.appendToTab(
      'doc-oauth-1',
      't.hub',
      '### [HUB-ENTRY:11111111-1111-4111-8111-111111111111 | 2026-12-08T12:00:00Z | CAMPANHA] Nova Cidade'
    );
    expect(appendRes.revisionId).toBe('rev-oauth-3');
    expect(batchUpdateCalls).toHaveLength(2);
    expect(batchUpdateCalls[1]).toMatchObject({
      requests: [
        {
          insertText: {
            endOfSegmentLocation: { tabId: 't.hub' },
          },
        },
      ],
    });

    // createDocInFolder creates Google Doc in folder
    const created = await adapter.createDocInFolder(
      '1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5',
      'Atlas de Alberon (Hub)',
      '# Atlas'
    );
    expect(created).toEqual({ googleDocId: 'created-oauth-doc-99' });
  });

  it('encrypts and decrypts OAuth tokens using SESSION_SECRET', () => {
    const secret = 'test-session-secret-32-chars-minimum';
    const tokens = {
      access_token: 'ya29.test-access',
      refresh_token: '1//test-refresh',
      expiry_date: 1796736000000,
    };
    const encrypted = encryptOAuthTokens(tokens, secret);
    expect(encrypted).not.toContain('ya29.test-access');
    expect(decryptOAuthTokens(encrypted, secret)).toEqual(tokens);
  });

  it('persists refreshed tokens into oauth_tokens when oauth2Client emits tokens events', async () => {
    const db = createDb(':memory:');
    await ensureSchema(db);

    const env = getEnv({
      NODE_ENV: 'test',
      AUTH_MODE: 'google-oauth',
      GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      SESSION_SECRET: 'test-session-secret-32-chars-minimum',
    });

    const initialTokens = {
      access_token: 'ya29.initial',
      refresh_token: '1//persistent-refresh',
      expiry_date: 1790000000000,
    };

    await db.insert(oauthTokens).values({
      id: 'tok-1',
      accountEmail: 'midlandd2@gmail.com',
      encryptedTokensJson: encryptOAuthTokens(initialTokens, env.SESSION_SECRET),
      updatedAt: '2026-12-08T00:00:00Z',
    });

    const emitter = new EventEmitter();
    const setCredentialsSpy = vi.fn();
    const mockOAuth2Client: OAuth2ClientLike = {
      setCredentials: setCredentialsSpy,
      on: (event, listener) => emitter.on(event, listener),
    };

    const docsClient: DocsApiClient = {
      documents: {
        get: vi.fn(async () => ({ data: { documentId: 'doc-1', tabs: [] } })),
        batchUpdate: vi.fn(async () => ({ data: {} })),
      },
    };
    const driveClient: DriveApiClient = {
      files: {
        get: vi.fn(async () => ({
          data: {
            id: 'doc-1',
            modifiedTime: '2026-12-08T12:00:00Z',
            headRevisionId: 'rev-1',
          },
        })),
        create: vi.fn(async () => ({ data: { id: 'doc-2' } })),
      },
    };

    const adapter = new GoogleOAuthSyncAdapter({
      env,
      db,
      accountEmail: 'midlandd2@gmail.com',
      oauth2Client: mockOAuth2Client,
      docsClient,
      driveClient,
    });

    await adapter.getDocMetadata('doc-1');
    expect(setCredentialsSpy).toHaveBeenCalledWith(initialTokens);

    emitter.emit('tokens', {
      access_token: 'ya29.refreshed-1',
      expiry_date: 1800000000000,
    });

    await vi.waitFor(async () => {
      const [row] = await db
        .select()
        .from(oauthTokens)
        .where(eq(oauthTokens.accountEmail, 'midlandd2@gmail.com'));
      const decoded = decryptOAuthTokens(
        row.encryptedTokensJson,
        env.SESSION_SECRET
      );
      expect(decoded.access_token).toBe('ya29.refreshed-1');
      expect(decoded.refresh_token).toBe('1//persistent-refresh');
      expect(decoded.expiry_date).toBe(1800000000000);
    });

    // Second refresh should preserve expiry_date from first refresh and keep refresh_token
    emitter.emit('tokens', {
      access_token: 'ya29.refreshed-2',
    });

    await vi.waitFor(async () => {
      const [row] = await db
        .select()
        .from(oauthTokens)
        .where(eq(oauthTokens.accountEmail, 'midlandd2@gmail.com'));
      const decoded = decryptOAuthTokens(
        row.encryptedTokensJson,
        env.SESSION_SECRET
      );
      expect(decoded.access_token).toBe('ya29.refreshed-2');
      expect(decoded.refresh_token).toBe('1//persistent-refresh');
      expect(decoded.expiry_date).toBe(1800000000000);
    });

    db.$client.close();
  });

  it('fails fast when AUTH_MODE=google-oauth uses dev default or short SESSION_SECRET', async () => {
    const weakEnv = getEnv({
      NODE_ENV: 'test',
      AUTH_MODE: 'google-oauth',
      GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'client-secret',
    });

    const docsClient: DocsApiClient = {
      documents: {
        get: vi.fn(async () => ({ data: { documentId: 'doc-1', tabs: [] } })),
        batchUpdate: vi.fn(async () => ({ data: {} })),
      },
    };
    const driveClient: DriveApiClient = {
      files: {
        get: vi.fn(async () => ({ data: { id: 'doc-1' } })),
        create: vi.fn(async () => ({ data: { id: 'doc-2' } })),
      },
    };

    const adapter = new GoogleOAuthSyncAdapter({
      env: weakEnv,
      oauth2Client: { setCredentials: vi.fn(), on: vi.fn() },
      docsClient,
      driveClient,
    });

    await expect(adapter.getDocMetadata('doc-1')).rejects.toMatchObject({
      status: 500,
    });
  });
});

describe('getDocsSyncAdapter factory', () => {
  it('returns LocalCliSyncAdapter when AUTH_MODE=local and OAuth credentials are absent', () => {
    const env = getEnv({
      NODE_ENV: 'test',
      AUTH_MODE: 'local',
      ALLOWED_EMAILS: 'midlandd2@gmail.com',
    });
    const adapter = getDocsSyncAdapter(env);
    expect(adapter).toBeInstanceOf(LocalCliSyncAdapter);
    expect(adapter.mode).toBe('local-cli');
  });

  it('returns GoogleOAuthSyncAdapter when OAuth credentials are present', () => {
    const envWithOAuthInLocal = getEnv({
      NODE_ENV: 'test',
      AUTH_MODE: 'local',
      GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'client-secret',
    });
    const adapter1 = getDocsSyncAdapter(envWithOAuthInLocal);
    expect(adapter1).toBeInstanceOf(GoogleOAuthSyncAdapter);
    expect(adapter1.mode).toBe('google-oauth');

    const envOAuthMode = getEnv({
      NODE_ENV: 'test',
      AUTH_MODE: 'google-oauth',
      GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'client-secret',
    });
    const adapter2 = getDocsSyncAdapter(envOAuthMode);
    expect(adapter2).toBeInstanceOf(GoogleOAuthSyncAdapter);
    expect(adapter2.mode).toBe('google-oauth');
  });

  it('throws if AUTH_MODE=google-oauth but OAuth credentials are missing', () => {
    const env = getEnv({
      NODE_ENV: 'test',
      AUTH_MODE: 'google-oauth',
    });
    expect(() => getDocsSyncAdapter(env)).toThrow(/GOOGLE_CLIENT_ID/);
  });
});
