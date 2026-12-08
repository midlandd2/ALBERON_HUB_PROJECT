import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, readFile, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  LocalFsStorage,
  PathTraversalError,
  S3R2Storage,
  getStorageAdapter,
} from '@/lib/storage';
import { getEnv } from '@/lib/env';

describe('LocalFsStorage', () => {
  let tempDir: string;
  let storage: LocalFsStorage;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'alberon-storage-'));
    storage = new LocalFsStorage(tempDir);
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('writes, reads, and deletes a PNG buffer with content-type sidecar and public URL', async () => {
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);

    const storedKey = await storage.put(
      'maps/alberon.png',
      pngHeader,
      'image/png'
    );
    expect(storedKey).toBe('maps/alberon.png');
    expect(storage.getPublicUrl('maps/alberon.png')).toBe(
      '/api/assets/maps/alberon.png'
    );

    const fetched = await storage.get('maps/alberon.png');
    expect(fetched).not.toBeNull();
    expect(fetched!.contentType).toBe('image/png');
    expect(fetched!.data.equals(pngHeader)).toBe(true);

    const sidecarRaw = await readFile(
      path.join(tempDir, 'maps', 'alberon.png.meta.json'),
      'utf8'
    );
    expect(JSON.parse(sidecarRaw)).toEqual({ contentType: 'image/png' });

    await storage.delete('maps/alberon.png');
    expect(await storage.get('maps/alberon.png')).toBeNull();
  });

  it('returns null when key does not exist and infers mime type if sidecar is missing', async () => {
    expect(await storage.get('maps/missing.png')).toBeNull();

    const buf = Buffer.from('fake-webp-bytes');
    await storage.put('panoramas/cairus.webp', buf, 'image/webp');
    await unlink(path.join(tempDir, 'panoramas', 'cairus.webp.meta.json'));

    const fetched = await storage.get('panoramas/cairus.webp');
    expect(fetched).not.toBeNull();
    expect(fetched!.contentType).toBe('image/webp');
    expect(fetched!.data.equals(buf)).toBe(true);
  });

  it('rejects path traversal, backslashes, null bytes, leading slashes, and drive letters with PathTraversalError', async () => {
    const payload = Buffer.from('evil');

    await expect(
      storage.put('../evil.png', payload, 'image/png')
    ).rejects.toThrow(PathTraversalError);

    await expect(storage.get('../../etc/passwd')).rejects.toThrow(
      PathTraversalError
    );

    await expect(storage.get('a\\..\\b')).rejects.toThrow(PathTraversalError);

    await expect(storage.get('maps/test\0.png')).rejects.toThrow(
      PathTraversalError
    );

    await expect(storage.get('/abs/path.png')).rejects.toThrow(
      PathTraversalError
    );

    await expect(storage.get('C:secret.png')).rejects.toThrow(
      PathTraversalError
    );

    await expect(storage.delete('maps/../secret.png')).rejects.toThrow(
      PathTraversalError
    );

    expect(() => storage.getPublicUrl('../evil.png')).toThrow(
      PathTraversalError
    );
  });

  it('selects LocalFsStorage or S3R2Storage via getStorageAdapter(env)', () => {
    const localEnv = getEnv({
      NODE_ENV: 'test',
      STORAGE_DRIVER: 'local',
      LOCAL_ASSETS_DIR: tempDir,
    });
    expect(getStorageAdapter(localEnv)).toBeInstanceOf(LocalFsStorage);

    const s3Env = getEnv({
      NODE_ENV: 'test',
      STORAGE_DRIVER: 's3',
      S3_BUCKET: 'alberon-assets',
      S3_ENDPOINT: 'https://r2.example.cloudflarestorage.com',
      S3_ACCESS_KEY_ID: 'test-key',
      S3_SECRET_ACCESS_KEY: 'test-secret',
    });
    const s3Adapter = getStorageAdapter(s3Env);
    expect(s3Adapter).toBeInstanceOf(S3R2Storage);
    expect(s3Adapter.getPublicUrl('maps/alberon.png')).toBe(
      '/api/assets/maps/alberon.png'
    );
    expect(() => s3Adapter.getPublicUrl('../evil.png')).toThrow(
      PathTraversalError
    );
  });
});
