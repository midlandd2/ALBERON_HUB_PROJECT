export class PathTraversalError extends Error {
  constructor(key: string, reason?: string) {
    super(
      reason
        ? `Invalid storage key "${key}": ${reason}`
        : `Invalid storage key "${key}": path traversal detected`
    );
    this.name = 'PathTraversalError';
  }
}

export interface StorageObject {
  data: Buffer;
  contentType: string;
}

export interface StorageAdapter {
  put(key: string, data: Buffer, contentType: string): Promise<string>;
  get(key: string): Promise<StorageObject | null>;
  delete(key: string): Promise<void>;
  getPublicUrl(key: string): string;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.pdf': 'application/pdf',
};

/**
 * Validates and normalizes a storage object key, rejecting any path traversal,
 * backslashes, null bytes, leading slashes, or Windows drive prefixes.
 */
export function normalizeAndValidateKey(key: string): string {
  if (typeof key !== 'string' || key.trim() === '') {
    throw new PathTraversalError(String(key), 'key must be a non-empty string');
  }
  if (key.includes('\0')) {
    throw new PathTraversalError(key, 'null byte is not allowed');
  }
  if (key.includes('\\')) {
    throw new PathTraversalError(key, 'backslash is not allowed');
  }
  if (key.startsWith('/')) {
    throw new PathTraversalError(key, 'leading slash is not allowed');
  }
  if (/^[A-Za-z]:/.test(key)) {
    throw new PathTraversalError(key, 'Windows drive prefix is not allowed');
  }

  const segments = key.split('/');
  for (const segment of segments) {
    if (segment === '' || segment === '.' || segment === '..') {
      throw new PathTraversalError(
        key,
        `invalid path segment "${segment}"`
      );
    }
  }

  return segments.join('/');
}

/**
 * Infers a best-effort MIME content type from a key's file extension.
 */
export function inferMimeType(key: string): string {
  const lower = key.toLowerCase();
  const dotIndex = lower.lastIndexOf('.');
  if (dotIndex === -1) {
    return 'application/octet-stream';
  }
  const ext = lower.slice(dotIndex);
  return MIME_BY_EXTENSION[ext] ?? 'application/octet-stream';
}
