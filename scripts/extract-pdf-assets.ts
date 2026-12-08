import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { getEnv } from '@/lib/env';
import { getStorageAdapter, type StorageAdapter } from '@/lib/storage';

export const DEFAULT_ALBERON_PDF_PATH =
  'C:\\Users\\Lenovo\\Downloads\\Linha_do_Tempo_Provisoria_de_Alberon_v0.8.4.5.pdf';

export const ALBERON_MAP_ASSET_KEY = 'alberon/alberon-84ee.png';
export const CAIRUS_PANORAMA_ASSET_KEY = 'alberon/cairus-panorama.png';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface ExtractedAssetInfo {
  key: string;
  width: number;
  height: number;
  bytes: number;
}

export interface ExtractPdfAssetsResult {
  pdfPath: string;
  alberonMap: ExtractedAssetInfo;
  cairusPanorama: ExtractedAssetInfo;
}

/**
 * Validates that a Buffer is non-empty and begins with the standard 8-byte PNG signature.
 */
export function assertValidPngBuffer(buf: Buffer, label: string): void {
  if (!Buffer.isBuffer(buf) || buf.length < 24) {
    throw new Error(`${label}: PNG buffer is empty or truncated (${buf?.length ?? 0} bytes)`);
  }
  if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`${label}: invalid PNG signature`);
  }
}

/**
 * Reads width and height from a PNG IHDR chunk.
 */
export function readPngDimensions(buf: Buffer): { width: number; height: number } {
  assertValidPngBuffer(buf, 'readPngDimensions');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function pdfNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value && typeof (value as { asNumber?: () => number }).asNumber === 'function') {
    return (value as { asNumber: () => number }).asNumber();
  }
  const parsed = Number(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

function tryExtractLargestRgbImageFromPage(
  pdfDoc: PDFDocument,
  pageIndexZeroBased: number
): { png: Buffer; width: number; height: number } | null {
  const page = pdfDoc.getPage(pageIndexZeroBased);
  const resources = page.node.Resources();
  const xObjects = resources?.lookup(PDFName.of('XObject'));
  if (!(xObjects instanceof PDFDict)) {
    return null;
  }

  let best: { stream: PDFRawStream; width: number; height: number } | null = null;
  for (const [, ref] of xObjects.entries()) {
    const lookedUp = pdfDoc.context.lookup(ref);
    if (!(lookedUp instanceof PDFRawStream)) continue;
    const dict = lookedUp.dict;
    const subtype = dict.get(PDFName.of('Subtype'))?.toString();
    if (subtype !== '/Image') continue;

    const width = pdfNumber(dict.get(PDFName.of('Width')));
    const height = pdfNumber(dict.get(PDFName.of('Height')));
    const bpc = pdfNumber(dict.get(PDFName.of('BitsPerComponent')));
    const colorSpace = dict.get(PDFName.of('ColorSpace'))?.toString();
    const hasSMask = Boolean(dict.get(PDFName.of('SMask')));
    const hasDecodeParms = Boolean(dict.get(PDFName.of('DecodeParms')));

    // Target the primary full-bleed map/panorama RGB image, skipping smaller portrait background plates.
    if (width >= 1000 && bpc === 8 && colorSpace === '/DeviceRGB' && !hasSMask && !hasDecodeParms) {
      if (!best || width * height > best.width * best.height) {
        best = { stream: lookedUp, width, height };
      }
    }
  }

  if (!best) {
    return null;
  }

  const decoded = decodePDFRawStream(best.stream).decode();
  const expectedRgbLength = best.width * best.height * 3;
  if (decoded.length !== expectedRgbLength) {
    return null;
  }

  const rgba = new Uint8ClampedArray(best.width * best.height * 4);
  for (let src = 0, dst = 0; src < expectedRgbLength; src += 3, dst += 4) {
    rgba[dst] = decoded[src];
    rgba[dst + 1] = decoded[src + 1];
    rgba[dst + 2] = decoded[src + 2];
    rgba[dst + 3] = 255;
  }

  const canvas = createCanvas(best.width, best.height);
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(best.width, best.height);
  imageData.data.set(rgba);
  ctx.putImageData(imageData, 0, 0);

  const png = canvas.toBuffer('image/png');
  assertValidPngBuffer(png, `Page ${pageIndexZeroBased + 1} XObject`);
  return { png, width: best.width, height: best.height };
}

async function renderPdfPageFallback(
  pdfBytes: Buffer,
  pageNumberOneBased: number,
  scale = 2
): Promise<{ png: Buffer; width: number; height: number }> {
  const pdfjsPath = path.resolve(
    process.cwd(),
    'node_modules/pdfjs-dist/legacy/build/pdf.mjs'
  );
  const pdfjs = (await import(pathToFileURL(pdfjsPath).href)) as {
    getDocument: (opts: { data: Uint8Array; useSystemFonts?: boolean }) => {
      promise: Promise<{
        getPage: (num: number) => Promise<{
          getViewport: (opts: { scale: number }) => { width: number; height: number };
          render: (opts: { canvasContext: unknown; viewport: unknown }) => { promise: Promise<void> };
        }>;
      }>;
    };
  };

  const doc = await pdfjs.getDocument({
    data: new Uint8Array(pdfBytes),
    useSystemFonts: true,
  }).promise;
  const page = await doc.getPage(pageNumberOneBased);
  const viewport = page.getViewport({ scale });
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;
  const png = canvas.toBuffer('image/png');
  assertValidPngBuffer(png, `Page ${pageNumberOneBased} rendered fallback`);
  return { png, width, height };
}

/**
 * Extracts page 20 (`ALBERON 84 E.E.` political map) and page 22 (Cairus panorama)
 * from the Alberon PDF and persists them as validated PNGs via StorageAdapter.
 */
export async function extractPdfAssets(options: {
  pdfPath?: string;
  storage: StorageAdapter;
}): Promise<ExtractPdfAssetsResult> {
  const pdfPath = options.pdfPath ?? DEFAULT_ALBERON_PDF_PATH;
  const pdfBytes = await readFile(pdfPath);
  const pdfDoc = await PDFDocument.load(pdfBytes);

  if (pdfDoc.getPageCount() < 22) {
    throw new Error(
      `PDF "${pdfPath}" only has ${pdfDoc.getPageCount()} pages; expected at least 22 pages.`
    );
  }

  const extractOrRender = async (pageOneBased: number, key: string): Promise<ExtractedAssetInfo> => {
    const direct = tryExtractLargestRgbImageFromPage(pdfDoc, pageOneBased - 1);
    const result = direct ?? (await renderPdfPageFallback(pdfBytes, pageOneBased));
    assertValidPngBuffer(result.png, key);
    await options.storage.put(key, result.png, 'image/png');
    return {
      key,
      width: result.width,
      height: result.height,
      bytes: result.png.length,
    };
  };

  const alberonMap = await extractOrRender(20, ALBERON_MAP_ASSET_KEY);
  const cairusPanorama = await extractOrRender(22, CAIRUS_PANORAMA_ASSET_KEY);

  return {
    pdfPath,
    alberonMap,
    cairusPanorama,
  };
}

function parseCliArgs(argv: string[]): { pdfPath?: string } {
  let pdfPath: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--pdf' && argv[i + 1]) {
      pdfPath = argv[i + 1];
      i += 1;
    }
  }
  return { pdfPath };
}

async function main(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2));
  const env = getEnv();
  const storage = getStorageAdapter(env);
  const result = await extractPdfAssets({
    pdfPath: args.pdfPath,
    storage,
  });

  console.log('Extracted Alberon PDF visual assets:');
  console.log(
    `  - ${result.alberonMap.key} (${result.alberonMap.width}x${result.alberonMap.height}, ${result.alberonMap.bytes} bytes)`
  );
  console.log(
    `  - ${result.cairusPanorama.key} (${result.cairusPanorama.width}x${result.cairusPanorama.height}, ${result.cairusPanorama.bytes} bytes)`
  );
}

const isEntry =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntry) {
  main().catch((err) => {
    console.error('extract-pdf-assets failed:', err);
    process.exit(1);
  });
}
