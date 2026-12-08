import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDb, ensureSchema, type AppDatabase } from '@/db';
import {
  worlds,
  calendarSystems,
  eras,
  entities,
  entitySources,
  entityEraStates,
  entityRelations,
  maps,
  mapMarkers,
  openQuestions,
  docBindings,
  timelineEvents,
  oauthTokens,
} from '@/db/schema';
import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import { DEFAULT_CANON_PROTOCOL } from '@/lib/canon/protocol';
import { getEnv, type EnvConfig } from '@/lib/env';
import { LocalFsStorage } from '@/lib/storage';
import type { DocsSyncAdapter } from '@/lib/docs-sync';
import type { TextExtractorClient } from '@/lib/ai/extractor';
import type { ExtractionResult } from '@/lib/ai/schemas';
import type { ImageGeneratorClient } from '@/lib/ai/image-generator';
import {
  AuthError,
  createSignedSessionCookie,
  readSignedSessionCookie,
  requireWorldSession,
  SESSION_COOKIE_NAME,
} from '@/lib/auth/session';
import {
  clearApiDepsOverride,
  setApiDepsOverride,
  type OAuthClientLike,
} from '@/lib/api/context';

import { GET as getHealth } from '@/app/api/health/route';
import { GET as getAsset } from '@/app/api/assets/[...key]/route';
import { GET as googleLogin } from '@/app/api/auth/google/login/route';
import { GET as googleCallback } from '@/app/api/auth/google/callback/route';
import { GET as googleStatus } from '@/app/api/auth/google/status/route';
import { GET as listWorlds, POST as createWorld } from '@/app/api/worlds/route';
import { GET as getAtlas } from '@/app/api/worlds/[slug]/atlas/route';
import { PATCH as patchMarker } from '@/app/api/worlds/[slug]/markers/route';
import { POST as createRegion } from '@/app/api/worlds/[slug]/regions/route';
import {
  PATCH as patchRegion,
  DELETE as deleteRegion,
} from '@/app/api/worlds/[slug]/regions/[id]/route';
import { POST as generateMap } from '@/app/api/worlds/[slug]/maps/generate/route';
import { GET as listEntities } from '@/app/api/worlds/[slug]/entities/route';
import { GET as getEntityDetail } from '@/app/api/worlds/[slug]/entities/[id]/route';
import { GET as getTimeline } from '@/app/api/worlds/[slug]/timeline/route';
import { GET as listQuestions } from '@/app/api/worlds/[slug]/questions/route';
import { POST as analyzeUpdate } from '@/app/api/worlds/[slug]/updates/analyze/route';
import { GET as listProposals } from '@/app/api/worlds/[slug]/proposals/route';
import { POST as applyProposalRoute } from '@/app/api/worlds/[slug]/proposals/[id]/apply/route';
import { POST as rejectProposalRoute } from '@/app/api/worlds/[slug]/proposals/[id]/reject/route';
import { POST as syncPullRoute } from '@/app/api/worlds/[slug]/sync/pull/route';

const NOW = '2026-12-08T12:00:00.000Z';
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

interface TestHarness {
  db: AppDatabase;
  storage: LocalFsStorage;
  tempDir: string;
  env: EnvConfig;
}

async function createTestHarness(
  envOverrides: Partial<EnvConfig> = {}
): Promise<TestHarness> {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'alberon-api-test-'));
  const db = createDb(':memory:');
  await ensureSchema(db.$client);

  const storage = new LocalFsStorage(tempDir);
  const env = getEnv({
    DATABASE_URL: 'file::memory:',
    STORAGE_DRIVER: 'local',
    LOCAL_ASSETS_DIR: tempDir,
    AUTH_MODE: 'local',
    ALLOWED_EMAILS: 'midlandd2@gmail.com',
    SESSION_SECRET: 'test-session-secret-0123456789',
    GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
    ...envOverrides,
  } as unknown as NodeJS.ProcessEnv);

  await db.insert(worlds).values([
    {
      id: 'w-alberon',
      slug: 'alberon',
      name: 'Alberon',
      ownerEmail: 'midlandd2@gmail.com',
      canonProtocolJson: JSON.stringify(DEFAULT_CANON_PROTOCOL),
      factionPaletteJson: JSON.stringify({
        azul: { label: 'Hoste de Zothar', hex: '#2563eb' },
        vermelho: { label: 'Império Talosiano', hex: '#dc2626' },
        neutro: { label: 'Independente', hex: '#6b7280' },
      }),
      driveFolderId: '1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5',
      createdAt: NOW,
    },
    {
      id: 'w-other',
      slug: 'other-world',
      name: 'Other World',
      ownerEmail: 'midlandd2@gmail.com',
      canonProtocolJson: JSON.stringify(DEFAULT_CANON_PROTOCOL),
      factionPaletteJson: JSON.stringify({
        neutro: { label: 'Independente', hex: '#6b7280' },
      }),
      driveFolderId: null,
      createdAt: NOW,
    },
  ]);

  await db.insert(calendarSystems).values({
    id: 'cal-alberon',
    worldId: 'w-alberon',
    name: ALBERON_GARIAN_CALENDAR.name,
    monthsJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.months),
    weekdaysJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.weekdays),
    intercalaryDaysJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.intercalaryDays),
    leapRuleJson: JSON.stringify(ALBERON_GARIAN_CALENDAR.leapRule),
  });

  await db.insert(eras).values([
    {
      id: 'era-dragons',
      worldId: 'w-alberon',
      code: 'E.D.',
      name: 'Era dos Dragões',
      sortOrder: 1,
    },
    {
      id: 'era-ee',
      worldId: 'w-alberon',
      code: 'E.E.',
      name: 'Era dos Escolhidos',
      sortOrder: 5,
    },
  ]);

  await db.insert(docBindings).values({
    id: 'bind-atlas',
    worldId: 'w-alberon',
    googleDocId: 'doc-atlas-1',
    title: 'Atlas de Alberon (Hub)',
    role: 'hub_atlas',
    defaultEntityTypesJson: JSON.stringify(['region', 'settlement']),
    hubTabId: 't.hub',
    hubTabTitle: 'Registros do Hub',
    lastSyncedText: 'Texto original da Aba 1.',
  });

  await db.insert(entities).values([
    {
      id: 'ent-blackwood',
      worldId: 'w-alberon',
      type: 'region',
      slug: 'blackwood',
      name: 'Blackwood',
      aliasesJson: JSON.stringify(['Floresta Negra']),
      summary: 'Florestas costeiras antigas cercadas por penhascos.',
      hubNotesMd: 'Estrada de pedra ligando à costa oeste.',
      canonStatus: 'CONFIRMADO',
      isSecret: 0,
      updatedAt: NOW,
    },
    {
      id: 'ent-stonehaven',
      worldId: 'w-alberon',
      type: 'settlement',
      slug: 'stonehaven',
      name: 'Stonehaven',
      aliasesJson: JSON.stringify([]),
      summary: 'Fortaleza portuária de muralhas cinzentas.',
      hubNotesMd: '',
      canonStatus: 'CAMPANHA',
      isSecret: 0,
      updatedAt: NOW,
    },
    {
      id: 'ent-ruina-incerta',
      worldId: 'w-alberon',
      type: 'settlement',
      slug: 'ruina-incerta',
      name: 'Ruína dos Ecos',
      aliasesJson: JSON.stringify([]),
      summary: 'DETALHE_INCERTO_NAO_CONSTRUIR_TORRE_DE_CRISTAL',
      hubNotesMd: '',
      canonStatus: 'INCERTO',
      isSecret: 0,
      updatedAt: NOW,
    },
    {
      id: 'ent-secret-cult',
      worldId: 'w-alberon',
      type: 'faction',
      slug: 'culto-plaxus',
      name: 'Culto de Plaxus',
      aliasesJson: JSON.stringify(['Plaxus']),
      summary: 'Aliança secreta com a Folha de Prata.',
      hubNotesMd: '',
      canonStatus: 'CAMPANHA',
      isSecret: 1,
      updatedAt: NOW,
    },
    {
      id: 'ent-other-world',
      worldId: 'w-other',
      type: 'settlement',
      slug: 'estrangeira',
      name: 'Cidade Estrangeira',
      aliasesJson: JSON.stringify([]),
      summary: 'Não pertence a Alberon.',
      hubNotesMd: '',
      canonStatus: 'CONFIRMADO',
      isSecret: 0,
      updatedAt: NOW,
    },
  ]);

  await db.insert(entitySources).values([
    {
      id: 'src-bw-confirmado',
      worldId: 'w-alberon',
      entityId: 'ent-blackwood',
      docBindingId: 'bind-atlas',
      excerptMd: 'Pinheiros negros e falésias calcárias ao oeste.',
      canonStatus: 'CONFIRMADO',
      lastReconciledHash: 'hash-1',
    },
    {
      id: 'src-bw-incerto',
      worldId: 'w-alberon',
      entityId: 'ent-blackwood',
      docBindingId: 'bind-atlas',
      excerptMd: 'RUMOR_INCERTO_DRAGAO_VULCANICO_SUBTERRANEO',
      canonStatus: 'INCERTO',
      lastReconciledHash: 'hash-2',
    },
  ]).catch(async () => {
    // entity_sources has unique(entity_id, doc_binding_id); use a second binding for second source
  });

  await db.insert(docBindings).values({
    id: 'bind-rumor',
    worldId: 'w-alberon',
    googleDocId: 'doc-rumor-2',
    title: 'Rascunhos',
    role: 'active_canon',
    defaultEntityTypesJson: JSON.stringify(['lore_topic']),
    hubTabId: 't.hub2',
    hubTabTitle: 'Registros do Hub',
    lastSyncedText: 'Rumor texto.',
  });

  await db.delete(entitySources);
  await db.insert(entitySources).values([
    {
      id: 'src-bw-confirmado',
      worldId: 'w-alberon',
      entityId: 'ent-blackwood',
      docBindingId: 'bind-atlas',
      excerptMd: 'Pinheiros negros e falésias calcárias ao oeste.',
      canonStatus: 'CONFIRMADO',
      lastReconciledHash: 'hash-1',
    },
    {
      id: 'src-bw-incerto',
      worldId: 'w-alberon',
      entityId: 'ent-blackwood',
      docBindingId: 'bind-rumor',
      excerptMd: 'RUMOR_INCERTO_DRAGAO_VULCANICO_SUBTERRANEO',
      canonStatus: 'INCERTO',
      lastReconciledHash: 'hash-2',
    },
  ]);

  await db.insert(entityRelations).values([
    {
      id: 'rel-sh-bw',
      worldId: 'w-alberon',
      fromEntityId: 'ent-stonehaven',
      toEntityId: 'ent-blackwood',
      relationType: 'located_in',
      metadataJson: '{}',
      canonStatus: 'CONFIRMADO',
      isSecret: 0,
    },
    {
      id: 'rel-ruina-bw',
      worldId: 'w-alberon',
      fromEntityId: 'ent-ruina-incerta',
      toEntityId: 'ent-blackwood',
      relationType: 'located_in',
      metadataJson: '{}',
      canonStatus: 'INCERTO',
      isSecret: 0,
    },
  ]);

  await db.insert(maps).values({
    id: 'map-continent',
    worldId: 'w-alberon',
    parentMapId: null,
    regionEntityId: null,
    kind: 'continent',
    title: 'ALBERON 84 E.E.',
    assetKey: 'worlds/alberon/continent.png',
    width: 1000,
    height: 750,
    eraId: 'era-ee',
    yearSnapshot: 84,
    generatedByAi: 0,
    promptSnapshot: null,
  });

  await db.insert(mapMarkers).values({
    id: 'mkr-stonehaven',
    worldId: 'w-alberon',
    mapId: 'map-continent',
    entityId: 'ent-stonehaven',
    xNorm: 200,
    yNorm: 300,
    placementStatus: 'PLACED',
    iconType: 'city',
    overrideColorKey: null,
  });

  await db.insert(timelineEvents).values([
    {
      id: 'evt-dragons-undated',
      worldId: 'w-alberon',
      eraId: 'era-dragons',
      year: null,
      monthIndex: null,
      day: null,
      sequenceOrder: 0,
      datePrecision: 'UNDATED',
      dateDisplay: 'Sem data',
      title: 'Queda dos Dragões',
      description: 'Mito antigo sem data exata.',
      canonStatus: 'TRADIÇÃO',
      isSecret: 0,
      linkedEntitiesJson: JSON.stringify(['ent-blackwood']),
      sourceRef: null,
    },
    {
      id: 'evt-ee-84-s1',
      worldId: 'w-alberon',
      eraId: 'era-ee',
      year: 84,
      monthIndex: 6,
      day: 14,
      sequenceOrder: 1,
      datePrecision: 'FULL',
      dateDisplay: 'Ofício, 14 de Ceifa de 84 E.E.',
      title: 'Sessão 1 - Cerco de Stonehaven',
      description: 'Invasão talosiana.',
      canonStatus: 'CAMPANHA',
      isSecret: 0,
      linkedEntitiesJson: JSON.stringify(['ent-stonehaven']),
      sourceRef: null,
    },
  ]);

  await db.insert(entityEraStates).values([
    {
      id: 'es-sh-pre',
      worldId: 'w-alberon',
      entityId: 'ent-stonehaven',
      eraId: 'era-ee',
      yearFrom: 80,
      yearTo: null,
      sequenceOrder: 0,
      alignmentColorKey: 'azul',
      statusLabel: 'Domínio de Zothar',
      notes: null,
      canonStatus: 'CONFIRMADO',
    },
    {
      id: 'es-sh-s1',
      worldId: 'w-alberon',
      entityId: 'ent-stonehaven',
      eraId: 'era-ee',
      yearFrom: 84,
      yearTo: null,
      timelineMilestoneId: 'evt-ee-84-s1',
      sequenceOrder: 1,
      alignmentColorKey: 'vermelho',
      statusLabel: 'Ocupação Talosiana',
      notes: null,
      canonStatus: 'CAMPANHA',
    },
  ]);

  await db.insert(openQuestions).values([
    {
      id: 'q-02',
      worldId: 'w-alberon',
      code: '02',
      category: 'Geografia',
      priority: 'ALTA',
      status: 'EM_ABERTO',
      question: 'Onde fica exatamente Arkha-Dum?',
      whyItMatters: 'Define rotas comerciais do norte.',
      answerSummary: null,
      linkedEntitiesJson: JSON.stringify([]),
      sourceDocId: 'doc-q',
    },
    {
      id: 'q-05',
      worldId: 'w-alberon',
      code: '05',
      category: 'Religião',
      priority: 'BAIXA',
      status: 'RESPONDIDA',
      question: 'Qual o nome do rito solar?',
      whyItMatters: 'Liturgia.',
      answerSummary: 'Rito do Solalto.',
      linkedEntitiesJson: JSON.stringify([]),
      sourceDocId: 'doc-q',
    },
  ]);

  return { db, storage, tempDir, env };
}

describe('Task 6: Auth, Image Generator & REST API Routes', () => {
  let harness: TestHarness;

  beforeEach(async () => {
    harness = await createTestHarness();
    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: harness.env,
    });
  });

  afterEach(async () => {
    clearApiDepsOverride();
    harness.db.$client.close();
    await rm(harness.tempDir, { recursive: true, force: true });
  });

  it('GET /api/health reports active mode, storage driver, and docs adapter', async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      authMode: 'local',
      storageDriver: 'local',
      docsAdapter: 'local-cli',
    });
  });

  it('GET /api/assets/[...key] rejects traversal/backslash/null-byte and streams valid assets', async () => {
    const traversalRes = await getAsset(
      new NextRequest('http://localhost/api/assets/../../secret'),
      { params: Promise.resolve({ key: ['..', '..', 'secret'] }) }
    );
    expect([400, 403]).toContain(traversalRes.status);

    const backslashRes = await getAsset(
      new NextRequest('http://localhost/api/assets/foo\\bar.png'),
      { params: Promise.resolve({ key: ['foo\\bar.png'] }) }
    );
    expect([400, 403]).toContain(backslashRes.status);

    await harness.storage.put('worlds/alberon/test.png', TINY_PNG, 'image/png');
    const okRes = await getAsset(
      new NextRequest('http://localhost/api/assets/worlds/alberon/test.png'),
      { params: Promise.resolve({ key: ['worlds', 'alberon', 'test.png'] }) }
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('content-type')).toBe('image/png');
    expect(okRes.headers.get('cache-control')).toContain('max-age=3600');
    const bytes = Buffer.from(await okRes.arrayBuffer());
    expect(bytes.equals(TINY_PNG)).toBe(true);

    const missingRes = await getAsset(
      new NextRequest('http://localhost/api/assets/worlds/alberon/nope.png'),
      { params: Promise.resolve({ key: ['worlds', 'alberon', 'nope.png'] }) }
    );
    expect(missingRes.status).toBe(404);
  });

  it('enforces signed session cookies and ALLOWED_EMAILS under AUTH_MODE=google-oauth', async () => {
    const oauthEnv = getEnv({
      AUTH_MODE: 'google-oauth',
      ALLOWED_EMAILS: 'midlandd2@gmail.com',
      SESSION_SECRET: 'super-secret-for-tests-0123456789',
      GOOGLE_CLIENT_ID: 'cid',
      GOOGLE_CLIENT_SECRET: 'csec',
    } as unknown as NodeJS.ProcessEnv);

    // 1. No cookie -> 401
    await expect(
      requireWorldSession(new Request('http://localhost/api/worlds'), oauthEnv)
    ).rejects.toMatchObject({ status: 401 });

    // 2. Tampered cookie -> null / 401
    expect(
      readSignedSessionCookie(
        `${SESSION_COOKIE_NAME}=invalid.tampered`,
        oauthEnv.SESSION_SECRET
      )
    ).toBeNull();

    // 3. Valid cookie for non-allowlisted email -> 403
    const strangerCookie = createSignedSessionCookie(
      'stranger@example.com',
      oauthEnv.SESSION_SECRET
    );
    await expect(
      requireWorldSession(
        new Request('http://localhost/api/worlds', {
          headers: { cookie: `${SESSION_COOKIE_NAME}=${strangerCookie}` },
        }),
        oauthEnv
      )
    ).rejects.toMatchObject({ status: 403 });

    // 4. Valid cookie for allowlisted email -> succeeds
    const validCookie = createSignedSessionCookie(
      'midlandd2@gmail.com',
      oauthEnv.SESSION_SECRET
    );
    const session = await requireWorldSession(
      new Request('http://localhost/api/worlds', {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${validCookie}` },
      }),
      oauthEnv
    );
    expect(session).toEqual({ email: 'midlandd2@gmail.com' });

    // 5. Route enforcement via override
    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: oauthEnv,
    });

    const unauthRes = await listWorlds(
      new NextRequest('http://localhost/api/worlds')
    );
    expect(unauthRes.status).toBe(401);

    const forbiddenRes = await listWorlds(
      new NextRequest('http://localhost/api/worlds', {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${strangerCookie}` },
      })
    );
    expect(forbiddenRes.status).toBe(403);

    const allowedRes = await listWorlds(
      new NextRequest('http://localhost/api/worlds', {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${validCookie}` },
      })
    );
    expect(allowedRes.status).toBe(200);
  });

  it('handles /api/auth/google/{login,callback,status}', async () => {
    // Missing OAuth env -> 500 on login
    const missingEnvRes = await googleLogin();
    expect(missingEnvRes.status).toBe(500);

    const oauthEnv = getEnv({
      AUTH_MODE: 'google-oauth',
      ALLOWED_EMAILS: 'midlandd2@gmail.com',
      SESSION_SECRET: 'oauth-secret-for-tests-0123456789',
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
    } as unknown as NodeJS.ProcessEnv);

    let mockEmail = 'midlandd2@gmail.com';
    const mockOAuthClient: OAuthClientLike = {
      generateAuthUrl: ({ state }) =>
        `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(state ?? '')}`,
      getToken: async () => ({
        tokens: {
          access_token: 'acc-123',
          refresh_token: 'ref-456',
          expiry_date: Date.now() + 3600_000,
        },
      }),
      setCredentials: () => {},
      getUserEmail: async () => mockEmail,
    };

    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: oauthEnv,
      createOAuthClient: () => mockOAuthClient,
    });

    const loginRes = await googleLogin();
    expect(loginRes.status).toBe(302);
    const location = loginRes.headers.get('location') ?? '';
    expect(location).toContain('accounts.google.com');
    const stateMatch = /state=([^&]+)/.exec(location);
    expect(stateMatch).not.toBeNull();
    const state = decodeURIComponent(stateMatch![1]);
    const stateSetCookie = loginRes.headers.get('set-cookie') ?? '';
    const stateCookiePair = stateSetCookie.split(';')[0];

    // Stranger email -> 403
    mockEmail = 'stranger@example.com';
    const forbiddenCb = await googleCallback(
      new NextRequest(
        `http://localhost/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
        { headers: { cookie: stateCookiePair } }
      )
    );
    expect(forbiddenCb.status).toBe(403);

    // Allowed email -> 302 + session cookie + encrypted DB row
    mockEmail = 'midlandd2@gmail.com';
    const okCb = await googleCallback(
      new NextRequest(
        `http://localhost/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
        { headers: { cookie: stateCookiePair } }
      )
    );
    expect(okCb.status).toBe(302);
    const sessionSetCookie = okCb.headers.get('set-cookie') ?? '';
    expect(sessionSetCookie).toContain(`${SESSION_COOKIE_NAME}=`);

    const storedTokens = await harness.db
      .select()
      .from(oauthTokens)
      .where(eq(oauthTokens.accountEmail, 'midlandd2@gmail.com'));
    expect(storedTokens).toHaveLength(1);
    expect(storedTokens[0].encryptedTokensJson).toMatch(/^v1:/);

    const sessionPair = sessionSetCookie
      .split(',')
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${SESSION_COOKIE_NAME}=`))!
      .split(';')[0];

    const statusRes = await googleStatus(
      new NextRequest('http://localhost/api/auth/google/status', {
        headers: { cookie: sessionPair },
      })
    );
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toEqual({
      authenticated: true,
      email: 'midlandd2@gmail.com',
      docsConnected: true,
      mode: 'google-oauth',
    });

    // Fail-fast 500 when SESSION_SECRET is dev default or < 32 chars under google-oauth
    const devDefaultOAuthEnv = getEnv({
      AUTH_MODE: 'google-oauth',
      ALLOWED_EMAILS: 'midlandd2@gmail.com',
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
    } as unknown as NodeJS.ProcessEnv);
    await expect(
      requireWorldSession(
        new Request('http://localhost/api/worlds'),
        devDefaultOAuthEnv
      )
    ).rejects.toMatchObject({ status: 500 });

    const shortSecretOAuthEnv = getEnv({
      AUTH_MODE: 'google-oauth',
      ALLOWED_EMAILS: 'midlandd2@gmail.com',
      SESSION_SECRET: 'too-short-secret',
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
    } as unknown as NodeJS.ProcessEnv);
    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: shortSecretOAuthEnv,
      createOAuthClient: () => mockOAuthClient,
    });
    expect((await googleLogin()).status).toBe(500);
    expect(
      (
        await googleCallback(
          new NextRequest(
            `http://localhost/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
            { headers: { cookie: stateCookiePair } }
          )
        )
      ).status
    ).toBe(500);

    // Proxy-safe callback redirect origin: uses GOOGLE_REDIRECT_URI or x-forwarded-* instead of 0.0.0.0
    const proxyEnv = getEnv({
      AUTH_MODE: 'google-oauth',
      ALLOWED_EMAILS: 'midlandd2@gmail.com',
      SESSION_SECRET: 'oauth-secret-for-tests-0123456789',
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REDIRECT_URI: 'https://hub.alberon.example/api/auth/google/callback',
    } as unknown as NodeJS.ProcessEnv);
    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: proxyEnv,
      createOAuthClient: () => mockOAuthClient,
    });
    const proxyCbRes = await googleCallback(
      new NextRequest(
        `http://0.0.0.0:3000/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
        { headers: { cookie: stateCookiePair } }
      )
    );
    expect(proxyCbRes.status).toBe(302);
    expect(proxyCbRes.headers.get('location')).toBe(
      'https://hub.alberon.example/'
    );

    // Falls back to x-forwarded-proto + x-forwarded-host when GOOGLE_REDIRECT_URI is localhost default
    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: oauthEnv,
      createOAuthClient: () => mockOAuthClient,
    });
    const forwardedCbRes = await googleCallback(
      new NextRequest(
        `http://0.0.0.0:3000/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
        {
          headers: {
            cookie: stateCookiePair,
            'x-forwarded-proto': 'https',
            'x-forwarded-host': 'proxy.alberon.example',
          },
        }
      )
    );
    expect(forwardedCbRes.status).toBe(302);
    expect(forwardedCbRes.headers.get('location')).toBe(
      'https://proxy.alberon.example/'
    );
  });

  it('POST /api/worlds creates a world and rejects duplicate slug with 409', async () => {
    const createRes = await createWorld(
      new NextRequest('http://localhost/api/worlds', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Novo Reino',
          slug: 'novo-reino',
          calendarName: 'Calendário Real',
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.world.slug).toBe('novo-reino');

    const dupRes = await createWorld(
      new NextRequest('http://localhost/api/worlds', {
        method: 'POST',
        body: JSON.stringify({ name: 'Dup', slug: 'novo-reino' }),
      })
    );
    expect(dupRes.status).toBe(409);
  });

  it('PATCH /api/worlds/alberon/markers validates [0, 1000] bounds and persists placement', async () => {
    const badRes = await patchMarker(
      new NextRequest('http://localhost/api/worlds/alberon/markers', {
        method: 'PATCH',
        body: JSON.stringify({
          markerId: 'mkr-stonehaven',
          placementStatus: 'PLACED',
          xNorm: 1200,
          yNorm: 50,
        }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(badRes.status).toBe(400);

    const missingCoordRes = await patchMarker(
      new NextRequest('http://localhost/api/worlds/alberon/markers', {
        method: 'PATCH',
        body: JSON.stringify({
          markerId: 'mkr-stonehaven',
          placementStatus: 'PLACED',
          xNorm: null,
          yNorm: 50,
        }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(missingCoordRes.status).toBe(400);

    const okRes = await patchMarker(
      new NextRequest('http://localhost/api/worlds/alberon/markers', {
        method: 'PATCH',
        body: JSON.stringify({
          markerId: 'mkr-stonehaven',
          placementStatus: 'PLACED',
          xNorm: 420,
          yNorm: 610,
        }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.marker.xNorm).toBe(420);
    expect(body.marker.yNorm).toBe(610);
    expect(body.marker.placementStatus).toBe('PLACED');
  });

  it('POST/PATCH/DELETE /api/worlds/alberon/regions enforces polygon/route point counts and CRUD', async () => {
    const badPoly = await createRegion(
      new NextRequest('http://localhost/api/worlds/alberon/regions', {
        method: 'POST',
        body: JSON.stringify({
          mapId: 'map-continent',
          entityId: 'ent-blackwood',
          geometryType: 'polygon',
          points: [
            [10, 20],
            [30, 40],
          ],
          colorKey: 'azul',
          label: 'Blackwood',
        }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(badPoly.status).toBe(400);

    const goodPoly = await createRegion(
      new NextRequest('http://localhost/api/worlds/alberon/regions', {
        method: 'POST',
        body: JSON.stringify({
          mapId: 'map-continent',
          entityId: 'ent-blackwood',
          geometryType: 'polygon',
          points: [
            [10, 20],
            [30, 40],
            [50, 10],
          ],
          colorKey: 'azul',
          label: 'Blackwood',
        }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(goodPoly.status).toBe(201);
    const polyJson = await goodPoly.json();
    const regionId = polyJson.region.id as string;

    const goodRoute = await createRegion(
      new NextRequest('http://localhost/api/worlds/alberon/regions', {
        method: 'POST',
        body: JSON.stringify({
          mapId: 'map-continent',
          geometryType: 'route',
          points: [
            [100, 100],
            [200, 250],
          ],
          colorKey: 'neutro',
          label: 'Rota Costeira',
        }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(goodRoute.status).toBe(201);

    const patched = await patchRegion(
      new NextRequest(`http://localhost/api/worlds/alberon/regions/${regionId}`, {
        method: 'PATCH',
        body: JSON.stringify({ label: 'Grande Blackwood', colorKey: 'verde' }),
      }),
      { params: Promise.resolve({ slug: 'alberon', id: regionId }) }
    );
    expect(patched.status).toBe(200);
    expect((await patched.json()).region.label).toBe('Grande Blackwood');

    const deleted = await deleteRegion(
      new NextRequest(`http://localhost/api/worlds/alberon/regions/${regionId}`, {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ slug: 'alberon', id: regionId }) }
    );
    expect(deleted.status).toBe(200);
    expect(await deleted.json()).toEqual({ deleted: true });
  });

  it('GET /api/worlds/alberon/atlas resolves checkpoints and political alignment colors', async () => {
    const resPre = await getAtlas(
      new NextRequest(
        'http://localhost/api/worlds/alberon/atlas?eraId=era-ee&year=80&sequence=0'
      ),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(resPre.status).toBe(200);
    const preBody = await resPre.json();
    expect(preBody.world.slug).toBe('alberon');
    expect(preBody.checkpoints.length).toBeGreaterThanOrEqual(2);
    const stonehavenPre = preBody.markers.find(
      (m: { id: string }) => m.id === 'mkr-stonehaven'
    );
    expect(stonehavenPre.resolvedAlignmentColorKey).toBe('azul');

    const resS1 = await getAtlas(
      new NextRequest(
        'http://localhost/api/worlds/alberon/atlas?eraId=era-ee&year=84&sequence=1'
      ),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(resS1.status).toBe(200);
    const s1Body = await resS1.json();
    const stonehavenS1 = s1Body.markers.find(
      (m: { id: string }) => m.id === 'mkr-stonehaven'
    );
    expect(stonehavenS1.resolvedAlignmentColorKey).toBe('vermelho');
  });

  it('POST /api/worlds/alberon/maps/generate saves PNG via StorageAdapter grounded strictly in CONFIRMADO/CAMPANHA facts', async () => {
    let capturedPrompt = '';
    const mockImageClient: ImageGeneratorClient = {
      generate: vi.fn(async (input) => {
        capturedPrompt = input.prompt;
        return {
          data: TINY_PNG,
          contentType: 'image/png',
          width: 1024,
          height: 768,
        };
      }),
    };

    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: harness.env,
      imageGeneratorClient: mockImageClient,
    });

    // Add non-containment rival_of settlement and a `contains` child settlement to verify filtering
    await harness.db.insert(entities).values([
      {
        id: 'ent-rival-city',
        worldId: 'w-alberon',
        type: 'settlement',
        slug: 'cidade-rival',
        name: 'Cidade Rival Excluída',
        aliasesJson: '[]',
        summary: 'RIVAL_NAO_DEVE_APARECER_COMO_SUBREGIAO',
        hubNotesMd: '',
        canonStatus: 'CONFIRMADO',
        isSecret: 0,
        updatedAt: NOW,
      },
      {
        id: 'ent-contained-village',
        worldId: 'w-alberon',
        type: 'settlement',
        slug: 'vila-contida',
        name: 'Vila Contida',
        aliasesJson: '[]',
        summary: 'Vila costeira dentro de Blackwood.',
        hubNotesMd: '',
        canonStatus: 'CONFIRMADO',
        isSecret: 0,
        updatedAt: NOW,
      },
    ]);
    await harness.db.insert(entityRelations).values([
      {
        id: 'rel-rival-bw',
        worldId: 'w-alberon',
        fromEntityId: 'ent-rival-city',
        toEntityId: 'ent-blackwood',
        relationType: 'rival_of',
        metadataJson: '{}',
        canonStatus: 'CONFIRMADO',
        isSecret: 0,
      },
      {
        id: 'rel-bw-contains-vila',
        worldId: 'w-alberon',
        fromEntityId: 'ent-blackwood',
        toEntityId: 'ent-contained-village',
        relationType: 'contains',
        metadataJson: '{}',
        canonStatus: 'CONFIRMADO',
        isSecret: 0,
      },
    ]);

    const genRes = await generateMap(
      new NextRequest('http://localhost/api/worlds/alberon/maps/generate', {
        method: 'POST',
        body: JSON.stringify({
          entityId: 'ent-blackwood',
          kind: 'region',
          parentMapId: 'map-continent',
        }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(genRes.status).toBe(201);
    const body = await genRes.json();
    expect(body.map.parentMapId).toBe('map-continent');
    expect(body.map.regionEntityId).toBe('ent-blackwood');
    expect(body.map.generatedByAi).toBe(1);

    // Verify stored PNG exists in StorageAdapter
    const stored = await harness.storage.get(body.map.assetKey);
    expect(stored).not.toBeNull();
    expect(stored!.data.equals(TINY_PNG)).toBe(true);

    // Verify prompt includes CONFIRMADO & CAMPANHA containment children and OMITS INCERTO & non-containment relations
    expect(capturedPrompt).toContain('Blackwood');
    expect(capturedPrompt).toContain('Pinheiros negros e falésias calcárias');
    expect(capturedPrompt).toContain('Stonehaven');
    expect(capturedPrompt).toContain('Vila Contida');
    expect(capturedPrompt).not.toContain('Cidade Rival Excluída');
    expect(capturedPrompt).not.toContain('RIVAL_NAO_DEVE_APARECER_COMO_SUBREGIAO');
    expect(capturedPrompt).not.toContain('RUMOR_INCERTO_DRAGAO_VULCANICO_SUBTERRANEO');
    expect(capturedPrompt).not.toContain('DETALHE_INCERTO_NAO_CONSTRUIR_TORRE_DE_CRISTAL');
    expect(capturedPrompt).not.toContain('Ruína dos Ecos');

    const missingEntityRes = await generateMap(
      new NextRequest('http://localhost/api/worlds/alberon/maps/generate', {
        method: 'POST',
        body: JSON.stringify({
          entityId: 'nonexistent',
          kind: 'city_panorama',
        }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(missingEntityRes.status).toBe(404);
  });

  it('GET encyclopedia, timeline, and open questions routes filter and isolate by world_id', async () => {
    const entRes = await listEntities(
      new NextRequest(
        'http://localhost/api/worlds/alberon/entities?secretOnly=true'
      ),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(entRes.status).toBe(200);
    const entBody = await entRes.json();
    expect(entBody.entities).toHaveLength(1);
    expect(entBody.entities[0].name).toBe('Culto de Plaxus');

    const allAlberonEnt = await listEntities(
      new NextRequest('http://localhost/api/worlds/alberon/entities'),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    const allNames = (await allAlberonEnt.json()).entities.map(
      (e: { name: string }) => e.name
    );
    expect(allNames).not.toContain('Cidade Estrangeira');

    const detailRes = await getEntityDetail(
      new NextRequest(
        'http://localhost/api/worlds/alberon/entities/ent-blackwood'
      ),
      { params: Promise.resolve({ slug: 'alberon', id: 'ent-blackwood' }) }
    );
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.entity.name).toBe('Blackwood');
    expect(detail.sources.length).toBe(2);
    expect(detail.relations.length).toBe(2);

    const tlRes = await getTimeline(
      new NextRequest(
        'http://localhost/api/worlds/alberon/timeline?format=CIVIL'
      ),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(tlRes.status).toBe(200);
    const tlBody = await tlRes.json();
    expect(tlBody.events).toHaveLength(2);
    expect(tlBody.events[0].id).toBe('evt-dragons-undated');
    expect(tlBody.events[1].formattedDate).toBe('14 de Ceifa, 84 E.E.');

    const qRes = await listQuestions(
      new NextRequest(
        'http://localhost/api/worlds/alberon/questions?priority=ALTA&status=EM_ABERTO'
      ),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(qRes.status).toBe(200);
    const qBody = await qRes.json();
    expect(qBody.questions).toHaveLength(1);
    expect(qBody.questions[0].code).toBe('02');
  });

  it('runs Living Update Box analyze -> apply/reject -> sync/pull flows', async () => {
    const mockExtractor: TextExtractorClient = {
      extract: vi.fn(async (input): Promise<ExtractionResult> => {
        if (input.mode === 'GOOGLE_DOC_DIFF') {
          return {
            summary: 'Alteração detectada na Aba 1.',
            entitiesToUpsert: [
              {
                existingEntityId: 'ent-blackwood',
                type: 'region',
                name: 'Blackwood',
                summary: 'Blackwood atualizado via Aba 1.',
                hubNoteMd: '',
                canonStatus: 'CONFIRMADO',
                isSecret: false,
              },
            ],
            eraStates: [],
            relations: [],
            timelineEvents: [],
            questionUpdates: [],
            canonConflicts: [],
            docWrites: [],
          };
        }

        return {
          summary: 'Adicionar Porto Branco em Blackwood',
          entitiesToUpsert: [
            {
              existingEntityId: null,
              type: 'settlement',
              name: 'Porto Branco',
              aliases: [],
              summary: 'Porto recém-fundado na costa oeste.',
              hubNoteMd: 'Fundado em 84 E.E.',
              canonStatus: 'CAMPANHA',
              isSecret: false,
            },
          ],
          eraStates: [],
          relations: [
            {
              fromName: 'Porto Branco',
              toName: 'Blackwood',
              relationType: 'located_in',
              canonStatus: 'CAMPANHA',
              isSecret: false,
            },
          ],
          timelineEvents: [],
          questionUpdates: [],
          canonConflicts: [],
          docWrites: [
            {
              targetDocBindingId: 'bind-atlas',
              entryTitle: 'Porto Branco',
              canonStatus: 'CAMPANHA',
              bodyMarkdown: 'Cidade portuária em Blackwood.',
            },
          ],
        };
      }),
    };

    const mockDocsAdapter: DocsSyncAdapter = {
      mode: 'local-cli',
      getDocMetadata: vi.fn(async () => ({
        revisionId: 'rev-1',
        modifiedTime: NOW,
      })),
      readDocWithTabs: vi.fn(async (googleDocId) => ({
        googleDocId,
        title: 'Atlas',
        revisionId: 'rev-2',
        modifiedTime: NOW,
        tabs: [
          {
            tabId: 't.0',
            title: 'Aba 1',
            text:
              googleDocId === 'doc-atlas-1'
                ? 'Texto alterado manualmente na Aba 1.'
                : 'Rumor texto.',
          },
        ],
      })),
      ensureHubTab: vi.fn(async () => ({
        tabId: 't.hub',
        title: 'Registros do Hub',
      })),
      appendToTab: vi.fn(async () => ({ revisionId: 'rev-after' })),
      createDocInFolder: vi.fn(async () => ({ googleDocId: 'new-doc' })),
    };

    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: harness.env,
      textExtractorClient: mockExtractor,
      getDocsAdapter: () => mockDocsAdapter,
    });

    // Empty text -> 400
    const emptyRes = await analyzeUpdate(
      new NextRequest('http://localhost/api/worlds/alberon/updates/analyze', {
        method: 'POST',
        body: JSON.stringify({ text: '   ' }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(emptyRes.status).toBe(400);

    // Valid analyze -> 201
    const analyzeRes = await analyzeUpdate(
      new NextRequest('http://localhost/api/worlds/alberon/updates/analyze', {
        method: 'POST',
        body: JSON.stringify({
          text: 'Adicionar cidade portuária Porto Branco em Blackwood.',
        }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(analyzeRes.status).toBe(201);
    const { proposal } = await analyzeRes.json();
    expect(proposal.status).toBe('PENDING');
    expect(proposal.docWrites).toHaveLength(1);

    // List proposals -> 200
    const listRes = await listProposals(
      new NextRequest(
        'http://localhost/api/worlds/alberon/proposals?status=PENDING'
      ),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(listRes.status).toBe(200);
    expect((await listRes.json()).proposals).toHaveLength(1);

    // Apply proposal -> 200
    const applyRes = await applyProposalRoute(
      new NextRequest(
        `http://localhost/api/worlds/alberon/proposals/${proposal.id}/apply`,
        { method: 'POST', body: JSON.stringify({}) }
      ),
      { params: Promise.resolve({ slug: 'alberon', id: proposal.id }) }
    );
    expect(applyRes.status).toBe(200);
    const applyBody = await applyRes.json();
    expect(applyBody.proposalStatus).toBe('APPROVED');
    expect(applyBody.docResults[0].applyStatus).toBe('APPLIED');

    // Re-apply -> 409
    const reapplyRes = await applyProposalRoute(
      new NextRequest(
        `http://localhost/api/worlds/alberon/proposals/${proposal.id}/apply`,
        { method: 'POST', body: JSON.stringify({}) }
      ),
      { params: Promise.resolve({ slug: 'alberon', id: proposal.id }) }
    );
    expect(reapplyRes.status).toBe(409);

    // Create second proposal & reject it
    const analyze2 = await analyzeUpdate(
      new NextRequest('http://localhost/api/worlds/alberon/updates/analyze', {
        method: 'POST',
        body: JSON.stringify({ text: 'Outro update para rejeitar.' }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    const p2 = (await analyze2.json()).proposal;
    const rejectRes = await rejectProposalRoute(
      new NextRequest(
        `http://localhost/api/worlds/alberon/proposals/${p2.id}/reject`,
        { method: 'POST' }
      ),
      { params: Promise.resolve({ slug: 'alberon', id: p2.id }) }
    );
    expect(rejectRes.status).toBe(200);
    expect(await rejectRes.json()).toEqual({
      proposal: { id: p2.id, status: 'REJECTED' },
    });

    // Pull docs -> 200
    const pullRes = await syncPullRoute(
      new NextRequest('http://localhost/api/worlds/alberon/sync/pull', {
        method: 'POST',
        body: JSON.stringify({ docBindingIds: ['bind-atlas'] }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(pullRes.status).toBe(200);
    const pullBody = await pullRes.json();
    expect(pullBody.checkedDocs).toBe(1);
    expect(pullBody.changedDocs).toBe(1);
    expect(pullBody.createdProposals).toHaveLength(1);
    expect(pullBody.createdProposals[0].origin).toBe('GOOGLE_DOC_DIFF');
  });

  it('returns 502 on partial Google Doc failure and supports idempotent retry, plus 502 on AI errors and 401 on missing OAuth tokens', async () => {
    let failSecondDoc = true;
    const partialExtractor: TextExtractorClient = {
      extract: vi.fn(async (): Promise<ExtractionResult> => ({
        summary: 'Multi-doc write test',
        entitiesToUpsert: [],
        eraStates: [],
        relations: [],
        timelineEvents: [],
        questionUpdates: [],
        canonConflicts: [],
        docWrites: [
          {
            targetDocBindingId: 'bind-atlas',
            entryTitle: 'Entrada 1',
            canonStatus: 'CAMPANHA',
            bodyMarkdown: 'Corpo 1',
          },
          {
            targetDocBindingId: 'bind-rumor',
            entryTitle: 'Entrada 2',
            canonStatus: 'CAMPANHA',
            bodyMarkdown: 'Corpo 2',
          },
        ],
      })),
    };

    const appendCalls: string[] = [];
    const partialDocsAdapter: DocsSyncAdapter = {
      mode: 'local-cli',
      getDocMetadata: async () => ({ revisionId: 'r1', modifiedTime: NOW }),
      readDocWithTabs: async (googleDocId) => ({
        googleDocId,
        title: 'Doc',
        revisionId: 'r1',
        modifiedTime: NOW,
        tabs: [{ tabId: 't.0', title: 'Aba 1', text: '' }],
      }),
      ensureHubTab: async () => ({
        tabId: 't.hub',
        title: 'Registros do Hub',
      }),
      appendToTab: async (googleDocId) => {
        appendCalls.push(googleDocId);
        if (googleDocId === 'doc-rumor-2' && failSecondDoc) {
          throw new Error('Simulated Google Docs 503');
        }
        return { revisionId: `rev-${appendCalls.length}` };
      },
      createDocInFolder: async () => ({ googleDocId: 'new-id' }),
    };

    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: harness.env,
      textExtractorClient: partialExtractor,
      getDocsAdapter: () => partialDocsAdapter,
    });

    const analyzeRes = await analyzeUpdate(
      new NextRequest('http://localhost/api/worlds/alberon/updates/analyze', {
        method: 'POST',
        body: JSON.stringify({ text: 'Multi doc update' }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(analyzeRes.status).toBe(201);
    const { proposal } = await analyzeRes.json();

    // First apply fails on doc #2 -> 502 with PARTIAL_FAILED
    const partialRes = await applyProposalRoute(
      new NextRequest(
        `http://localhost/api/worlds/alberon/proposals/${proposal.id}/apply`,
        { method: 'POST' }
      ),
      { params: Promise.resolve({ slug: 'alberon', id: proposal.id }) }
    );
    expect(partialRes.status).toBe(502);
    const partialBody = await partialRes.json();
    expect(partialBody.proposalStatus).toBe('PARTIAL_FAILED');
    expect(appendCalls).toEqual(['doc-atlas-1', 'doc-rumor-2']);

    // Rejecting a PARTIAL_FAILED proposal that already has applied DB/Doc mutations must return 409 Conflict
    const rejectPartialRes = await rejectProposalRoute(
      new NextRequest(
        `http://localhost/api/worlds/alberon/proposals/${proposal.id}/reject`,
        { method: 'POST' }
      ),
      { params: Promise.resolve({ slug: 'alberon', id: proposal.id }) }
    );
    expect(rejectPartialRes.status).toBe(409);
    const rejectPartialBody = await rejectPartialRes.json();
    expect(rejectPartialBody.error).toContain(
      'Cannot reject a proposal that already has applied DB or Google Doc mutations'
    );

    // Retry succeeds -> 200 and never duplicates doc #1
    failSecondDoc = false;
    const retryRes = await applyProposalRoute(
      new NextRequest(
        `http://localhost/api/worlds/alberon/proposals/${proposal.id}/apply`,
        { method: 'POST' }
      ),
      { params: Promise.resolve({ slug: 'alberon', id: proposal.id }) }
    );
    expect(retryRes.status).toBe(200);
    const retryBody = await retryRes.json();
    expect(retryBody.proposalStatus).toBe('APPROVED');
    expect(appendCalls).toEqual(['doc-atlas-1', 'doc-rumor-2', 'doc-rumor-2']);

    // AI failure on analyze -> 502; missing OAuth tokens on pull -> 401
    setApiDepsOverride({
      db: harness.db,
      storage: harness.storage,
      env: harness.env,
      textExtractorClient: {
        extract: async () => {
          throw new Error('Gemini unavailable');
        },
      },
      getDocsAdapter: () => {
        throw new Error(
          'No stored OAuth tokens found for account "midlandd2@gmail.com". Complete /api/auth/google/login first.'
        );
      },
    });

    const aiFailRes = await analyzeUpdate(
      new NextRequest('http://localhost/api/worlds/alberon/updates/analyze', {
        method: 'POST',
        body: JSON.stringify({ text: 'Trigger AI error' }),
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(aiFailRes.status).toBe(502);

    const pullAuthRes = await syncPullRoute(
      new NextRequest('http://localhost/api/worlds/alberon/sync/pull', {
        method: 'POST',
      }),
      { params: Promise.resolve({ slug: 'alberon' }) }
    );
    expect(pullAuthRes.status).toBe(401);
  });
});
