import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  inferMimeType,
  normalizeAndValidateKey,
  type StorageAdapter,
  type StorageObject,
} from './types';

export interface S3R2StorageConfig {
  bucket: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  publicBaseUrl?: string;
}

/**
 * S3 / Cloudflare R2 implementation of StorageAdapter backed by @aws-sdk/client-s3.
 */
export class S3R2Storage implements StorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBaseUrl?: string;

  constructor(config: S3R2StorageConfig) {
    this.bucket = config.bucket;
    this.publicBaseUrl = config.publicBaseUrl?.replace(/\/+$/, '');
    this.client = new S3Client({
      region: config.region ?? 'auto',
      endpoint: config.endpoint,
      forcePathStyle: Boolean(config.endpoint),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async put(key: string, data: Buffer, contentType: string): Promise<string> {
    const normalizedKey = normalizeAndValidateKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: normalizedKey,
        Body: data,
        ContentType: contentType,
      })
    );
    return normalizedKey;
  }

  async get(key: string): Promise<StorageObject | null> {
    const normalizedKey = normalizeAndValidateKey(key);
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: normalizedKey,
        })
      );
      if (!response.Body) {
        return null;
      }
      const bytes = await response.Body.transformToByteArray();
      return {
        data: Buffer.from(bytes),
        contentType: response.ContentType || inferMimeType(normalizedKey),
      };
    } catch (error) {
      if (isMissingObjectError(error)) {
        return null;
      }
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    const normalizedKey = normalizeAndValidateKey(key);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: normalizedKey,
      })
    );
  }

  getPublicUrl(key: string): string {
    const normalizedKey = normalizeAndValidateKey(key);
    if (this.publicBaseUrl) {
      return `${this.publicBaseUrl}/${normalizedKey}`;
    }
    return `/api/assets/${normalizedKey}`;
  }
}

function isMissingObjectError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const err = error as {
    name?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404;
}
