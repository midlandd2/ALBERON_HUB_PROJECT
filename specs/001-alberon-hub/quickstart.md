# Quickstart & Validation Guide: Alberon Hub (v1)

## 1. Prerequisites
- Workspace root: `C:\Users\Lenovo\Downloads\ALBERON_HUB`
- Node.js `v24.19.0` + `npm`
- Authenticated `gdocs` / `gdrive` CLIs (`midlandd2@gmail.com`) for local CLI sync mode, OR Google Cloud OAuth credentials (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).
- `GEMINI_API_KEY` for live extraction and on-demand image generation.
- Source PDF at `C:\Users\Lenovo\Downloads\Linha_do_Tempo_Provisoria_de_Alberon_v0.8.4.5.pdf`.

## 2. Environment Setup (`.env.local`)
```env
DATABASE_URL="file:C:/Users/Lenovo/Downloads/ALBERON_HUB/data/alberon-hub.db"
STORAGE_DRIVER="local"
LOCAL_ASSETS_DIR="C:/Users/Lenovo/Downloads/ALBERON_HUB/data/assets"
AUTH_MODE="local"
ALLOWED_EMAILS="midlandd2@gmail.com"
SESSION_SECRET="replace-with-32-char-random-secret"
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_TEXT_MODEL="gemini-2.5-flash"
GEMINI_IMAGE_MODEL="gemini-2.5-flash-image"
# Optional locally (uses gdocs/gdrive CLI if unset); required in cloud:
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GOOGLE_REDIRECT_URI="http://localhost:3000/api/auth/google/callback"
```

## 3. Bootstrap, Tests & Dev Run
```powershell
Set-Location "C:\Users\Lenovo\Downloads\ALBERON_HUB"
npm install
npx drizzle-kit push
npx tsx scripts/extract-pdf-assets.ts
npx tsx scripts/promote-pdf-docs.ts --dry-run   # remove --dry-run to create the 4 Docs in Drive folder 1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5
npx tsx scripts/seed-alberon.ts
npm test
npm run build
npm run dev
```

## 4. End-to-End Validation Scenarios
1. **Living Update -> 1-Click Preview -> Multi-Target Sync:** Open `http://localhost:3000/worlds/alberon/atlas`, enter *"Adicionar cidade portuária Porto Branco em Blackwood, controlada pela Hoste de Zothar em 84 E.E."*, verify Preview Card shows Blackwood + `azul` alignment + `Atlas de Alberon (Hub)` `HUB-ENTRY`, click **Aprovar**, and verify *Porto Branco* appears immediately in Blackwood's panel and the **"Posicionar no Mapa"** tray.
2. **Pin Drag + Polygon/Route Drawing:** Drag *Porto Branco* onto the map, draw a polygon around Blackwood and a maritime route, reload page, and confirm `GET /api/worlds/alberon/atlas` restores both pin coordinates and polygon/route geometry with zero Google Docs mutations.
3. **Intra-Year Map Time-Slider (`84 E.E.`):** Scrub slider from `Antes de 84 E.E.` -> `84 E.E. - Sessão 1` -> `84 E.E. - Sessão 7`; confirm `Stonehaven` turns from `azul` to `vermelho` at Session 1 and `Turnarus`/`Oatgrave` show imperial control by Session 7.
4. **On-Demand Region/City Art:** Click **"Gerar Arte da Região"** on a region panel; verify a child map is created under `data/assets/` and opens inside Leaflet `L.CRS.Simple`.
5. **Fluxo B Anti-Loop Check:** Click **"Sincronizar Docs"** right after Scenario 1; confirm `0` duplicate proposals are generated for the newly written `[HUB-ENTRY:<uuid>]`.
6. **Open Questions Resolution:** Open `/worlds/alberon/questions`, filter `ALTA`, click **"Responder no Hub"** on Question `02`, submit an answer, approve the Preview Card, and verify question status updates to `RESPONDIDA` and `Questões em Aberto de Alberon` receives the `[HUB-ENTRY]`.
