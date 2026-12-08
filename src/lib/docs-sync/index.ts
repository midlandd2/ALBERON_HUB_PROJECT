import type { AppDatabase } from '@/db';
import { getAllowedEmails, type EnvConfig } from '@/lib/env';
import { GoogleOAuthSyncAdapter } from './google-oauth';
import { LocalCliSyncAdapter } from './local-cli';
import type { DocsSyncAdapter } from './types';

export {
  DEFAULT_HUB_TAB_TITLE,
  ProtectedProseTabError,
  assertNotFirstTab,
  extractTextFromDocsBody,
  flattenDocsTabs,
  type DocTabContent,
  type GoogleDocSnapshot,
  type DocsSyncAdapter,
  type DocsBodyLike,
  type DocsTabLike,
} from './types';

export {
  formatHubEntryBlock,
  parseHubEntries,
  stripKnownHubEntries,
  type HubEntryInput,
  type ParsedHubEntry,
} from './hub-entry';

export { computeAba1Diff, type Aba1DiffResult } from './diff';

export {
  CliBinaryNotFoundError,
  LocalCliSyncAdapter,
  defaultCliRunner,
  quoteCmdArg,
  resolveCliPath,
  type CliCommandResult,
  type CliRunner,
  type LocalCliSyncAdapterOptions,
  type ResolveCliPathOptions,
} from './local-cli';

export {
  GoogleOAuthSyncAdapter,
  encryptOAuthTokens,
  decryptOAuthTokens,
  type AddDocumentTabRequest,
  type AddDocumentTabResponse,
  type DocsBatchRequest,
  type DocsBatchResponse,
  type DocsBatchUpdateRequestBody,
  type DocsBatchUpdateResponseBody,
  type DocsApiClient,
  type DriveApiClient,
  type OAuth2ClientLike,
  type OAuthCredentialsPayload,
  type GoogleOAuthSyncAdapterOptions,
} from './google-oauth';

/**
 * Selects the appropriate DocsSyncAdapter based on environment configuration.
 * Uses GoogleOAuthSyncAdapter when OAuth credentials are configured (or AUTH_MODE=google-oauth),
 * and falls back to LocalCliSyncAdapter in AUTH_MODE=local when OAuth credentials are absent.
 */
export function getDocsSyncAdapter(
  env: EnvConfig,
  db?: AppDatabase,
  accountEmail?: string
): DocsSyncAdapter {
  const resolvedEmail =
    accountEmail ?? getAllowedEmails(env)[0] ?? 'midlandd2@gmail.com';
  const hasOAuthCreds = Boolean(
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
  );

  if (env.AUTH_MODE === 'google-oauth' && !hasOAuthCreds) {
    throw new Error(
      'AUTH_MODE=google-oauth requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET'
    );
  }

  if (hasOAuthCreds) {
    return new GoogleOAuthSyncAdapter({
      env,
      db,
      accountEmail: resolvedEmail,
    });
  }

  return new LocalCliSyncAdapter({
    accountEmail: resolvedEmail,
  });
}
