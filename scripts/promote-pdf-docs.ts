import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocsSyncAdapter, type DocsSyncAdapter } from '@/lib/docs-sync';
import { getEnv } from '@/lib/env';
import {
  ALBERON_DRIVE_FOLDER_ID,
  ALBERON_OWNER_EMAIL,
  buildPromotedDocsPlans,
  type PromotedDocPlan,
} from './alberon-seed-data';

export const DEFAULT_PROMOTED_DOCS_PATH = path.resolve(
  'C:/Users/Lenovo/Downloads/ALBERON_HUB/data/promoted-docs.json'
);

export interface PromotedDocEntry {
  key: PromotedDocPlan['key'];
  title: string;
  role: 'promoted_pdf' | 'hub_atlas';
  googleDocId: string;
  folderId: string;
  defaultEntityTypes: string[];
  createdAt: string;
}

export interface PromotedDocsManifest {
  worldSlug: 'alberon';
  driveFolderId: string;
  ownerEmail: string;
  updatedAt: string;
  docs: PromotedDocEntry[];
}

export interface PromotePdfDocsOptions {
  dryRun: boolean;
  docsAdapter?: DocsSyncAdapter;
  outputPath?: string;
}

export interface PromotePdfDocsResult {
  dryRun: boolean;
  outputPath: string;
  planned: Array<{
    key: PromotedDocPlan['key'];
    title: string;
    role: 'promoted_pdf' | 'hub_atlas';
    folderId: string;
    alreadyExists: boolean;
  }>;
  created: PromotedDocEntry[];
  skipped: PromotedDocEntry[];
  manifest: PromotedDocsManifest;
}

async function readExistingManifest(
  filePath: string
): Promise<PromotedDocsManifest | null> {
  try {
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PromotedDocsManifest>;
    if (Array.isArray(parsed.docs)) {
      return {
        worldSlug: 'alberon',
        driveFolderId: parsed.driveFolderId ?? ALBERON_DRIVE_FOLDER_ID,
        ownerEmail: parsed.ownerEmail ?? ALBERON_OWNER_EMAIL,
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
        docs: parsed.docs,
      };
    }
    return null;
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'ENOENT'
    ) {
      return null;
    }
    throw err;
  }
}

/**
 * Promotes the 3 PDF-derived Alberon Docs and `Atlas de Alberon (Hub)` into
 * the Alberon Google Drive folder, or previews the plan when `dryRun: true`.
 */
export async function promotePdfDocs(
  options: PromotePdfDocsOptions
): Promise<PromotePdfDocsResult> {
  const outputPath = options.outputPath ?? DEFAULT_PROMOTED_DOCS_PATH;
  const plans = buildPromotedDocsPlans();
  const existingManifest = await readExistingManifest(outputPath);
  const existingDocs = existingManifest?.docs ?? [];
  const existingByTitle = new Map(
    existingDocs.map((entry) => [entry.title.trim().toLowerCase(), entry])
  );

  const planned = plans.map((plan) => ({
    key: plan.key,
    title: plan.title,
    role: plan.role,
    folderId: ALBERON_DRIVE_FOLDER_ID,
    alreadyExists: existingByTitle.has(plan.title.trim().toLowerCase()),
  }));

  if (options.dryRun) {
    return {
      dryRun: true,
      outputPath,
      planned,
      created: [],
      skipped: existingDocs,
      manifest: existingManifest ?? {
        worldSlug: 'alberon',
        driveFolderId: ALBERON_DRIVE_FOLDER_ID,
        ownerEmail: ALBERON_OWNER_EMAIL,
        updatedAt: new Date().toISOString(),
        docs: [],
      },
    };
  }

  const adapter =
    options.docsAdapter ??
    getDocsSyncAdapter(getEnv(), undefined, ALBERON_OWNER_EMAIL);

  const created: PromotedDocEntry[] = [];
  const skipped: PromotedDocEntry[] = [];
  const mergedByTitle = new Map<string, PromotedDocEntry>(
    existingDocs.map((entry) => [entry.title.trim().toLowerCase(), entry])
  );

  const buildManifest = (): PromotedDocsManifest => ({
    worldSlug: 'alberon',
    driveFolderId: ALBERON_DRIVE_FOLDER_ID,
    ownerEmail: ALBERON_OWNER_EMAIL,
    updatedAt: new Date().toISOString(),
    docs: Array.from(mergedByTitle.values()),
  });

  const persistManifest = async (): Promise<PromotedDocsManifest> => {
    const manifest = buildManifest();
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    return manifest;
  };

  for (const plan of plans) {
    const titleKey = plan.title.trim().toLowerCase();
    const existing = existingByTitle.get(titleKey);
    if (existing && existing.googleDocId.trim()) {
      skipped.push(existing);
      mergedByTitle.set(titleKey, existing);
      continue;
    }

    const { googleDocId } = await adapter.createDocInFolder(
      ALBERON_DRIVE_FOLDER_ID,
      plan.title,
      plan.initialMarkdown
    );

    const entry: PromotedDocEntry = {
      key: plan.key,
      title: plan.title,
      role: plan.role,
      googleDocId,
      folderId: ALBERON_DRIVE_FOLDER_ID,
      defaultEntityTypes: plan.defaultEntityTypes,
      createdAt: new Date().toISOString(),
    };
    created.push(entry);
    mergedByTitle.set(titleKey, entry);
    // Persist incrementally so a transient error on a later Doc never loses earlier IDs.
    await persistManifest();
  }

  const manifest = await persistManifest();

  return {
    dryRun: false,
    outputPath,
    planned,
    created,
    skipped,
    manifest,
  };
}

function parseCliArgs(argv: string[]): {
  dryRun: boolean;
  outputPath?: string;
} {
  let dryRun = false;
  let outputPath: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--output' && argv[i + 1]) {
      outputPath = argv[i + 1];
      i += 1;
    }
  }
  return { dryRun, outputPath };
}

async function main(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2));
  const result = await promotePdfDocs({
    dryRun: args.dryRun,
    outputPath: args.outputPath,
  });

  if (result.dryRun) {
    console.log(
      `[DRY-RUN] Planned Google Docs promotion into folder ${ALBERON_DRIVE_FOLDER_ID} (account: ${ALBERON_OWNER_EMAIL}):`
    );
    for (const item of result.planned) {
      console.log(
        `  - [${item.role}] "${item.title}" (${item.alreadyExists ? 'already in manifest -> skip' : 'would create'})`
      );
    }
    return;
  }

  console.log(
    `Promoted Docs manifest saved to ${result.outputPath} (created: ${result.created.length}, skipped: ${result.skipped.length})`
  );
  for (const item of result.manifest.docs) {
    console.log(`  - [${item.role}] "${item.title}" -> ${item.googleDocId}`);
  }
}

const isEntry =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntry) {
  main().catch((err) => {
    console.error('promote-pdf-docs failed:', err);
    process.exit(1);
  });
}
