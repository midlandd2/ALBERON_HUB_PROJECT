import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { google, type docs_v1, type drive_v3 } from 'googleapis';
import type { AppDatabase } from '@/db';
import { oauthTokens } from '@/db/schema';
import { assertValidSessionSecretForOAuth } from '@/lib/auth/session';
import type { EnvConfig } from '@/lib/env';
import {
  DEFAULT_HUB_TAB_TITLE,
  ProtectedProseTabError,
  assertNotFirstTab,
  extractTextFromDocsBody,
  flattenDocsTabs,
  type DocsSyncAdapter,
  type DocsTabLike,
  type DocTabContent,
  type GoogleDocSnapshot,
} from './types';

export interface AddDocumentTabRequest {
  tabProperties?: docs_v1.Schema$TabProperties;
}

export interface AddDocumentTabResponse {
  tabProperties?: docs_v1.Schema$TabProperties;
}

export interface DocsBatchRequest extends docs_v1.Schema$Request {
  addDocumentTab?: AddDocumentTabRequest;
}

export interface DocsBatchResponse extends docs_v1.Schema$Response {
  addDocumentTab?: AddDocumentTabResponse;
}

export interface DocsBatchUpdateRequestBody
  extends Omit<docs_v1.Schema$BatchUpdateDocumentRequest, 'requests'> {
  requests?: DocsBatchRequest[];
}

export interface DocsBatchUpdateResponseBody
  extends Omit<docs_v1.Schema$BatchUpdateDocumentResponse, 'replies'> {
  replies?: DocsBatchResponse[];
}

export interface DocsApiClient {
  documents: {
    get(params: {
      documentId: string;
      includeTabsContent?: boolean;
    }): Promise<{ data: docs_v1.Schema$Document }>;
    batchUpdate(params: {
      documentId: string;
      requestBody: DocsBatchUpdateRequestBody;
    }): Promise<{ data: DocsBatchUpdateResponseBody }>;
  };
}

export interface DriveApiClient {
  files: {
    get(params: {
      fileId: string;
      fields?: string;
    }): Promise<{ data: drive_v3.Schema$File }>;
    create(params: {
      requestBody: drive_v3.Schema$File;
      media?: { mimeType: string; body: string | NodeJS.ReadableStream };
      fields?: string;
    }): Promise<{ data: drive_v3.Schema$File }>;
  };
}

export interface OAuthCredentialsPayload {
  access_token?: string | null;
  refresh_token?: string | null;
  scope?: string;
  token_type?: string | null;
  expiry_date?: number | null;
}

export interface OAuth2ClientLike {
  setCredentials(credentials: OAuthCredentialsPayload): void;
  on(
    event: 'tokens',
    listener: (tokens: OAuthCredentialsPayload) => void
  ): unknown;
}

export interface GoogleOAuthSyncAdapterOptions {
  env?: EnvConfig;
  db?: AppDatabase;
  accountEmail?: string;
  oauth2Client?: OAuth2ClientLike;
  docsClient?: DocsApiClient;
  driveClient?: DriveApiClient;
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

/**
 * Encrypts OAuth tokens using AES-256-GCM keyed from SESSION_SECRET.
 */
export function encryptOAuthTokens(
  tokens: OAuthCredentialsPayload,
  secret: string
): string {
  const key = deriveAesKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(tokens);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts OAuth tokens produced by `encryptOAuthTokens`.
 */
export function decryptOAuthTokens(
  payload: string,
  secret: string
): OAuthCredentialsPayload {
  if (!payload.startsWith('v1:')) {
    return JSON.parse(payload) as OAuthCredentialsPayload;
  }
  const parts = payload.split(':');
  if (parts.length !== 4) {
    throw new Error('Malformed encrypted OAuth token payload');
  }
  const [, ivHex, tagHex, cipherHex] = parts;
  const key = deriveAesKey(secret);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, 'hex')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8')) as OAuthCredentialsPayload;
}

/**
 * Native Google Docs v1 + Drive v3 sync adapter using OAuth 2.0 via `googleapis`.
 */
export class GoogleOAuthSyncAdapter implements DocsSyncAdapter {
  readonly mode = 'google-oauth' as const;
  private readonly env?: EnvConfig;
  private readonly db?: AppDatabase;
  private readonly accountEmail: string;
  private readonly oauth2Client?: OAuth2ClientLike;
  private docsClient?: DocsApiClient;
  private driveClient?: DriveApiClient;
  private initPromise?: Promise<void>;

  constructor(options: GoogleOAuthSyncAdapterOptions) {
    this.env = options.env;
    this.db = options.db;
    this.accountEmail = options.accountEmail ?? 'midlandd2@gmail.com';
    this.oauth2Client = options.oauth2Client;
    this.docsClient = options.docsClient;
    this.driveClient = options.driveClient;
  }

  private async ensureClients(): Promise<{
    docs: DocsApiClient;
    drive: DriveApiClient;
  }> {
    if (this.docsClient && this.driveClient && !this.oauth2Client) {
      return { docs: this.docsClient, drive: this.driveClient };
    }

    if (!this.initPromise) {
      this.initPromise = this.initializeOAuthClients();
    }
    await this.initPromise;

    if (!this.docsClient || !this.driveClient) {
      throw new Error('Google OAuth API clients could not be initialized.');
    }

    return { docs: this.docsClient, drive: this.driveClient };
  }

  private async initializeOAuthClients(): Promise<void> {
    if (!this.env?.GOOGLE_CLIENT_ID || !this.env?.GOOGLE_CLIENT_SECRET) {
      throw new Error(
        'GoogleOAuthSyncAdapter requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET when clients are not injected.'
      );
    }

    if (this.env.AUTH_MODE === 'google-oauth') {
      assertValidSessionSecretForOAuth(this.env.SESSION_SECRET);
    }

    const oauth2Client: OAuth2ClientLike =
      this.oauth2Client ??
      new google.auth.OAuth2(
        this.env.GOOGLE_CLIENT_ID,
        this.env.GOOGLE_CLIENT_SECRET,
        this.env.GOOGLE_REDIRECT_URI
      );

    if (this.db) {
      const rows = await this.db
        .select()
        .from(oauthTokens)
        .where(eq(oauthTokens.accountEmail, this.accountEmail))
        .limit(1);

      const record = rows[0];
      if (!record) {
        throw new Error(
          `No stored OAuth tokens found for account "${this.accountEmail}". Complete /api/auth/google/login first.`
        );
      }

      let latestTokens = decryptOAuthTokens(
        record.encryptedTokensJson,
        this.env.SESSION_SECRET
      );
      oauth2Client.setCredentials(latestTokens);

      const dbRef = this.db;
      const secret = this.env.SESSION_SECRET;
      const email = this.accountEmail;

      oauth2Client.on('tokens', (newTokens) => {
        latestTokens = {
          ...latestTokens,
          ...newTokens,
          refresh_token: newTokens.refresh_token ?? latestTokens.refresh_token,
        };
        const encrypted = encryptOAuthTokens(latestTokens, secret);
        void dbRef
          .update(oauthTokens)
          .set({
            encryptedTokensJson: encrypted,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(oauthTokens.accountEmail, email))
          .execute()
          .catch((err) => {
            console.error(
              `Failed to persist refreshed OAuth tokens for ${email}:`,
              err
            );
          });
      });
    }

    this.docsClient =
      this.docsClient ??
      (google.docs({
        version: 'v1',
        auth: oauth2Client as InstanceType<typeof google.auth.OAuth2>,
      }) as unknown as DocsApiClient);
    this.driveClient =
      this.driveClient ??
      (google.drive({
        version: 'v3',
        auth: oauth2Client as InstanceType<typeof google.auth.OAuth2>,
      }) as unknown as DriveApiClient);
  }

  private extractTabsFromDocument(doc: docs_v1.Schema$Document): DocTabContent[] {
    if (doc.tabs && doc.tabs.length > 0) {
      return flattenDocsTabs(doc.tabs as DocsTabLike[]);
    }
    if (doc.body) {
      return [
        {
          tabId: 't.0',
          title: 'Tab 1',
          text: extractTextFromDocsBody(doc.body),
        },
      ];
    }
    return [];
  }

  async getDocMetadata(googleDocId: string): Promise<{
    revisionId: string | null;
    modifiedTime: string | null;
  }> {
    const { drive } = await this.ensureClients();
    const res = await drive.files.get({
      fileId: googleDocId,
      fields: 'id,name,modifiedTime,headRevisionId',
    });

    return {
      revisionId: res.data.headRevisionId ?? null,
      modifiedTime: res.data.modifiedTime ?? null,
    };
  }

  async readDocWithTabs(googleDocId: string): Promise<GoogleDocSnapshot> {
    const { docs } = await this.ensureClients();
    const [docRes, meta] = await Promise.all([
      docs.documents.get({
        documentId: googleDocId,
        includeTabsContent: true,
      }),
      this.getDocMetadata(googleDocId),
    ]);

    const doc = docRes.data;
    const tabs = this.extractTabsFromDocument(doc);

    return {
      googleDocId,
      title: doc.title ?? '',
      revisionId: doc.revisionId ?? meta.revisionId ?? null,
      modifiedTime: meta.modifiedTime,
      tabs,
    };
  }

  async ensureHubTab(
    googleDocId: string,
    tabTitle = DEFAULT_HUB_TAB_TITLE
  ): Promise<{ tabId: string; title: string }> {
    const { docs } = await this.ensureClients();
    const docRes = await docs.documents.get({
      documentId: googleDocId,
      includeTabsContent: true,
    });

    const existingTabs = this.extractTabsFromDocument(docRes.data);
    const normalizedTarget = tabTitle.trim().toLowerCase();
    const existing = existingTabs.find(
      (tab) => tab.title.trim().toLowerCase() === normalizedTarget
    );

    if (existing) {
      return { tabId: existing.tabId, title: existing.title };
    }

    const batchRes = await docs.documents.batchUpdate({
      documentId: googleDocId,
      requestBody: {
        requests: [
          {
            addDocumentTab: {
              tabProperties: {
                title: tabTitle,
              },
            },
          },
        ],
      },
    });

    let createdTabId =
      batchRes.data.replies?.[0]?.addDocumentTab?.tabProperties?.tabId ?? null;

    if (!createdTabId) {
      const refreshed = await docs.documents.get({
        documentId: googleDocId,
        includeTabsContent: true,
      });
      const refreshedTabs = this.extractTabsFromDocument(refreshed.data);
      createdTabId =
        refreshedTabs.find(
          (tab) => tab.title.trim().toLowerCase() === normalizedTarget
        )?.tabId ?? null;
    }

    if (!createdTabId) {
      throw new Error(
        `Failed to resolve created tabId for "${tabTitle}" in doc "${googleDocId}"`
      );
    }

    return { tabId: createdTabId, title: tabTitle };
  }

  async appendToTab(
    googleDocId: string,
    tabId: string,
    blockText: string
  ): Promise<{ revisionId: string | null }> {
    const { docs } = await this.ensureClients();
    const docRes = await docs.documents.get({
      documentId: googleDocId,
      includeTabsContent: true,
    });

    const tabs = this.extractTabsFromDocument(docRes.data);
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

    const res = await docs.documents.batchUpdate({
      documentId: googleDocId,
      requestBody: {
        requests: [
          {
            insertText: {
              endOfSegmentLocation: {
                tabId,
              },
              text: normalizedPayload,
            },
          },
        ],
      },
    });

    return {
      revisionId: res.data.writeControl?.requiredRevisionId ?? null,
    };
  }

  async createDocInFolder(
    folderId: string,
    title: string,
    initialMarkdown: string
  ): Promise<{ googleDocId: string }> {
    const { drive } = await this.ensureClients();
    const res = await drive.files.create({
      requestBody: {
        name: title,
        mimeType: 'application/vnd.google-apps.document',
        parents: folderId.trim() ? [folderId.trim()] : undefined,
      },
      media:
        initialMarkdown.trim().length > 0
          ? {
              mimeType: 'text/markdown',
              body: initialMarkdown,
            }
          : undefined,
      fields: 'id',
    });

    const googleDocId = res.data.id;
    if (!googleDocId) {
      throw new Error(`Drive files.create did not return an id for "${title}"`);
    }

    return { googleDocId };
  }
}
