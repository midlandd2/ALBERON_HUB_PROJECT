import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  PathTraversalError,
  inferMimeType,
  normalizeAndValidateKey,
  type StorageAdapter,
  type StorageObject,
} from './types';

interface SidecarMetadata {
  contentType?: string;
}

/**
 * Local filesystem implementation of StorageAdapter storing asset bytes and
 * `.meta.json` content-type sidecars inside a confined base directory.
 */
export class LocalFsStorage implements StorageAdapter {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(key: string): {
    normalizedKey: string;
    filePath: string;
    metaPath: string;
  } {
    const normalizedKey = normalizeAndValidateKey(key);
    const filePath = path.resolve(this.baseDir, normalizedKey);
    const relative = path.relative(this.baseDir, filePath);

    if (
      !relative ||
      relative.startsWith('..') ||
      path.isAbsolute(relative)
    ) {
      throw new PathTraversalError(
        key,
        'resolved path escapes base directory'
      );
    }

    return {
      normalizedKey,
      filePath,
      metaPath: `${filePath}.meta.json`,
    };
  }

  async put(key: string, data: Buffer, contentType: string): Promise<string> {
    const { normalizedKey, filePath, metaPath } = this.resolveSafePath(key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, data);
    await writeFile(metaPath, JSON.stringify({ contentType }), 'utf8');
    return normalizedKey;
  }

  async get(key: string): Promise<StorageObject | null> {
    const { normalizedKey, filePath, metaPath } = this.resolveSafePath(key);

    let data: Buffer;
    try {
      data = await readFile(filePath);
    } catch (error) {
      if (isNotFoundError(error)) {
        return null;
      }
      throw error;
    }

    let contentType = inferMimeType(normalizedKey);
    try {
      const rawMeta = await readFile(metaPath, 'utf8');
      const parsed = JSON.parse(rawMeta) as SidecarMetadata;
      if (typeof parsed.contentType === 'string' && parsed.contentType.trim()) {
        contentType = parsed.contentType;
      }
    } catch {
      // Sidecar missing or unreadable: fall back to extension-inferred MIME type.
    }

    return { data, contentType };
  }

  async delete(key: string): Promise<void> {
    const { filePath, metaPath } = this.resolveSafePath(key);
    await rm(filePath, { force: true });
    await rm(metaPath, { force: true });
  }

  getPublicUrl(key: string): string {
    const normalizedKey = normalizeAndValidateKey(key);
    return `/api/assets/${normalizedKey}`;
  }
}

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'ENOENT'
  );
}
