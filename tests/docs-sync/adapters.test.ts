import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDb, ensureSchema } from '@/db';
import { oauthTokens } from '@/db/schema';
import { getEnv } from '@/lib/env';
import {
  ProtectedProseTabError,
  assertNotFirstTab,
  LocalCliSyncAdapter,
  GoogleOAuthSyncAdapter,
  getDocsSyncAdapter,
  encryptOAuthTokens,
  decryptOAuthTokens,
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
