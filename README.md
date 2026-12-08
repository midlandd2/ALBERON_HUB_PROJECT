# Alberon Hub (v1)

Ambiente pessoal de *worldbuilding* e acompanhamento de campanha inspirado no World Anvil, construído inicialmente para o cenário de **Alberon** com arquitetura multi-mundo (`world_id`) e sincronização bidirecional com o Google Docs.

---

## Três Pilares do Projeto

1. **Caixa de Atualização Viva (Universal Living Update Box)**
   - Escreva livremente um acontecimento de sessão, uma nova cidade ou uma expansão de *lore*.
   - A IA (`@google/genai`) extrai entidades, relações, estados políticos por era/sessão, eventos na linha do tempo e alertas de conflito de cânone.
   - Tudo passa por um **Cartão de Prévia em 1 clique** antes de gravar no banco e nos Google Docs (`1:N` documentos por atualização).
2. **Mapa Vivo Híbrido (`L.CRS.Simple`)**
   - Base ilustrada (`ALBERON 84 E.E.`) com pinos coloridos por facção, bandeja **"Posicionar no Mapa"** para locais ainda sem coordenada fixa, ferramenta interativa para **desenhar e editar polígonos de fronteira e rotas**, e *time-slider* por era e sessão (ex.: transições dentro de `84 E.E.`).
   - Geração sob demanda de sub-mapas regionais e panoramas de cidade fundamentada apenas em fatos confirmados/de campanha.
3. **Sincronia Bidirecional `1 + 3` com Google Docs**
   - **Os Google Docs são a fonte máxima de autoridade.** A prosa original na `Aba 1` nunca é alterada pelo Hub.
   - Escritas do Hub vão apenas para a aba dedicada **`Registros do Hub`** (ou para o Doc `Atlas de Alberon (Hub)`) com cabeçalhos determinísticos `### [HUB-ENTRY:<uuid> | <iso> | <canon_status>]` para impedir *loops* de sincronização.
   - Alterações feitas diretamente na `Aba 1` dos Google Docs são detectadas via *pull* (`Fluxo B`) e apresentadas no mesmo Cartão de Prévia em 1 clique.

---

## Stack & Arquitetura (Opção A + B: Local-First & Pronta para Nuvem)

- **Aplicação:** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4
- **Banco & ORM:** Drizzle ORM + `@libsql/client` (SQLite local em `data/alberon-hub.db`; Turso/libSQL na nuvem)
- **Mapa:** Leaflet + `react-leaflet` sobre `L.CRS.Simple` (coordenadas normalizadas `0..1000`)
- **IA:** `@google/genai` (`GEMINI_TEXT_MODEL`, padrão `gemini-2.5-flash`; `GEMINI_IMAGE_MODEL`, padrão `gemini-2.5-flash-image`)
- **Storage (`StorageAdapter`):** sistema de arquivos local (`data/assets/` via `/api/assets/[...key]`) ou S3/Cloudflare R2 (`@aws-sdk/client-s3`)
- **Google Docs (`DocsSyncAdapter`):** modo local via CLIs `gdocs`/`gdrive` ou OAuth 2.0 nativo (`googleapis` Docs v1 `includeTabsContent=true` + Drive v3)
- **Autenticação:** `AUTH_MODE=local` (sem barreira local) ou `AUTH_MODE=google-oauth` com sessão HMAC-SHA256 e lista `ALLOWED_EMAILS`

---

## Como Rodar Localmente (Windows / PowerShell)

### 1. Instalar dependências e configurar `.env.local`
```powershell
npm.cmd install
Copy-Item .env.example .env.local
```
Edite `.env.local` preenchendo ao menos `GEMINI_API_KEY`. Para usar OAuth nativo em vez dos CLIs locais, preencha também `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` e um `SESSION_SECRET` com 32+ caracteres.

### 2. Preparar banco local, ativos do PDF e seed de Alberon
```powershell
npm.cmd run db:push
npx.cmd tsx scripts/extract-pdf-assets.ts
npx.cmd tsx scripts/promote-pdf-docs.ts --dry-run
npx.cmd tsx scripts/seed-alberon.ts --skip-live-docs
```
- Quando quiser criar de fato os 4 documentos complementares (`Calendário Gariano e Protocolo de Cânone`, `Cairus e o Pentáculo`, `Questões em Aberto de Alberon` e `Atlas de Alberon (Hub)`) na pasta `ALBERON` do Google Drive e importar o texto ao vivo dos 14 Google Docs ativos:
  ```powershell
  npx.cmd tsx scripts/promote-pdf-docs.ts
  npx.cmd tsx scripts/seed-alberon.ts
  ```

### 3. Iniciar o servidor
```powershell
npm.cmd run dev
```
Acesse `http://localhost:3000/worlds/alberon/atlas`.

---

## Testes e Verificação

```powershell
npm.cmd test        # Vitest (14 arquivos, 98 testes)
npm.cmd run typecheck
npm.cmd run build
```

---

## Deploy na Nuvem (Opção B)

O repositório inclui um `Dockerfile` multi-estágio para execução em produção com Node 24 (`next start`). Para publicar:
1. Configure um banco **Turso / libSQL** (`DATABASE_URL=libsql://...` e `DATABASE_AUTH_TOKEN`).
2. Configure um bucket **Cloudflare R2 / S3** (`STORAGE_DRIVER="s3"`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`).
3. Ative `AUTH_MODE="google-oauth"`, defina `ALLOWED_EMAILS`, um `SESSION_SECRET` aleatório forte (32+ caracteres) e as credenciais `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` de produção.

---

## Estrutura do Projeto

```text
src/
├── app/                # Páginas App Router (/worlds/[slug]/*) e rotas REST (/api/**)
├── components/         # Atlas Leaflet, HubShell, Barra Viva, Modal de Prévia, Enciclopédia, Linha do Tempo, Pendências e Sync
├── db/                 # Schema Drizzle de 17 tabelas e cliente libSQL/SQLite
└── lib/                # Calendário Gariano, Protocolo de Cânone, StorageAdapter, DocsSyncAdapter, IA e domínio
scripts/                # Extração de imagens do PDF, promoção de Docs no Drive e seed idempotente de Alberon
tests/                  # Suíte Vitest (schema, calendário, storage, sync anti-loop, rotas API, helpers e bootstrap)
docs/ & specs/          # Documento de design aprovado, especificações Spec Kit e plano de implementação
```
