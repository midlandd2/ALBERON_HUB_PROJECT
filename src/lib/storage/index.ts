import type { EnvConfig } from '@/lib/env';
import { LocalFsStorage } from './local-fs';
import { S3R2Storage } from './s3-r2';
import type { StorageAdapter } from './types';

export {
  PathTraversalError,
  inferMimeType,
  normalizeAndValidateKey,
  type StorageAdapter,
  type StorageObject,
} from './types';
export { LocalFsStorage } from './local-fs';
export { S3R2Storage, type S3R2StorageConfig } from './s3-r2';

/**
 * Instantiates the configured StorageAdapter for local filesystem or S3/R2 storage.
 */
export function getStorageAdapter(env: EnvConfig): StorageAdapter {
  if (env.STORAGE_DRIVER === 's3') {
    if (
      !env.S3_BUCKET ||
      !env.S3_ACCESS_KEY_ID ||
      !env.S3_SECRET_ACCESS_KEY
    ) {
      throw new Error(
        'STORAGE_DRIVER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY'
      );
    }

    return new S3R2Storage({
      bucket: env.S3_BUCKET,
      endpoint: env.S3_ENDPOINT,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    });
  }

  return new LocalFsStorage(env.LOCAL_ASSETS_DIR);
}
