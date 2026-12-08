import { describe, it, expect, vi } from 'vitest';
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

    const runner: CliRunner = vi.fn(async (command, args, env) => {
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
        args[1] === 'append'
      ) {
        return {
          exitCode: 0,
          stderr: '',
          stdout: JSON.stringify({
            revisionId: 'rev-cli-43',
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
            documentId: 'new-doc-123',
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

    // Refuses append on Tab 1 (t.0) without invoking mutate append
    await expect(
      adapter.appendToTab('doc-1', 't.0', 'illegal write')
    ).rejects.toThrow(ProtectedProseTabError);
    expect(
      calls.some(
        (c) =>
          c.command === 'gdocs' &&
          c.args[0] === 'mutate' &&
          c.args[1] === 'append'
      )
    ).toBe(false);

    // Allows append on Registros do Hub (t.hub)
    const appendRes = await adapter.appendToTab(
      'doc-1',
      't.hub',
      '### [HUB-ENTRY:11111111-1111-4111-8111-111111111111 | 2026-12-08T12:00:00Z | CAMPANHA] Teste'
    );
    expect(appendRes.revisionId).toBe('rev-cli-43');
    const appendCall = calls.find(
      (c) =>
        c.command === 'gdocs' &&
        c.args[0] === 'mutate' &&
        c.args[1] === 'append'
    );
    expect(appendCall).toBeDefined();
    expect(appendCall!.args).toContain('--tab');
    expect(appendCall!.args).toContain('t.hub');
    expect(appendCall!.env?.AGY_ACCOUNT).toBe('midlandd2@gmail.com');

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

    // createDocInFolder
    const created = await adapter.createDocInFolder(
      'folder-alberon',
      'Atlas de Alberon (Hub)',
      '# Atlas'
    );
    expect(created).toEqual({ googleDocId: 'new-doc-123' });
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
