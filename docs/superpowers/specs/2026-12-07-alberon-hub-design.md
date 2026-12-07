# Documento de Design — Alberon Hub (v1)

**Data:** 07/12/2026  
**Diretório do Projeto:** `C:\Users\Lenovo\Downloads\ALBERON_HUB`  
**Conta Google Alvo (Alberon):** `midlandd2@gmail.com`  
**Abordagem Escolhida:** Opção A + B (Local-First em `ALBERON_HUB`, arquitetado desde o Dia 1 para deploy na nuvem)

---

## 1. Propósito e Contexto (Intent & Why)

O **Alberon Hub** é um ambiente pessoal de *worldbuilding* inspirado no World Anvil, criado inicialmente para o universo de **Alberon** — que servirá como o primeiro mundo e "grande teste" do sistema. O projeto nasce estruturado para múltiplos mundos (`world_id`), permitindo no futuro adicionar outros mundos do autor e abrir o ambiente para um grupo de amigos gerenciar seus próprios mundos.

### Ritmo de uso na prática
1. **Abertura de sessão:** consulta rápida a regiões, cidades, facções, NPCs, segredos de campanha, linha do tempo e estado político atual (`84 E.E.`).
2. **Encerramento de sessão:** registro ágil do que aconteceu na mesa, atualizando automaticamente o estado vivo do mundo.
3. **Momentos esporádicos do dia:** acréscimos de lore do passado ou presente (novas cidades, famílias, eventos históricos, respostas às pendências de cânone) — inicialmente no PC e, após o deploy na nuvem, também pelo celular.

### Três pilares do produto
1. **Caixa de Atualização Viva (Universal Living Update Box):** o autor escreve livremente em linguagem natural (ex.: *"Nova cidade Y na região X, controlada pelo Império..."* ou o resumo da Sessão 8). A IA interpreta o texto, resolve entidades existentes, verifica possíveis conflitos com o cânone estabelecido e apresenta um **Cartão de Prévia em 1 clique** antes de gravar no Hub e no Google Docs.
2. **Mapa Vivo Híbrido:** combina a arte ilustrada do mapa (`ALBERON 84 E.E.`) com **camadas interativas instantâneas** (marcadores por cidade/local, cores e zonas de influência por facção, rotas, painel lateral vivo da região, bandeja de itens ainda não posicionados e linha do tempo no mapa por era/ano) + **geração sob demanda via IA** de sub-mapas regionais e vistas panorâmicas ilustradas quando uma área acumula novos detalhes.
3. **Sincronia Bidirecional com Google Docs (`1 + 3`):** os Google Docs são a **fonte máxima de autoridade** de Alberon. A prosa original na `Aba 1` de cada documento existente é **estritamente protegida** (somente leitura pelo Hub). Toda escrita vinda do Hub entra mediante confirmação em 1 clique numa aba dedicada (`Registros do Hub`) dentro do Doc correspondente — ou no Doc `Atlas de Alberon (Hub)` quando o assunto não pertencer a um único documento legado.

---

## 2. Objetivos, Não-Objetivos e Anti-Objetivos

### Objetivos (v1)
- **Modelo relacional multi-mundo (`world_id`) desde o Dia 1:** calendário, eras, paleta de facções e protocolo de cânone são dados configuráveis por mundo — nunca constantes de Alberon fixadas no código.
- **Bootstrap completo de Alberon a partir dos Google Docs:** ingestão como **cânone ativo** *(decisão do usuário)* de todos os **14 documentos Google Docs** ligados a Alberon na conta `midlandd2@gmail.com` (`active_canon`), alimentando entidades, linha do tempo, mapa e sincronia bidirecional.
- **Regra de precedência PDF → Docs:** em qualquer divergência entre os Google Docs e `C:\Users\Lenovo\Downloads\Linha_do_Tempo_Provisoria_de_Alberon_v0.8.4.5.pdf`, **os Google Docs vencem sempre**. Do PDF aproveitamos apenas:
  - **Ativos visuais:** o mapa político `ALBERON 84 E.E.` (p. 20) e o panorama conceitual de Cairus (p. 22).
  - **Estruturas complementares inexistentes nos Docs**, promovidas na inicialização para **novos Google Docs** dentro da pasta `ALBERON` (`1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5`) para que 100% do cânone viva nos Docs:
    1. `Calendário Gariano e Protocolo de Cânone`
    2. `Cairus e o Pentáculo`
    3. `Questões em Aberto de Alberon`
- **Fluxo de prévia em 1 clique (`sync_proposals`):** tanto atualizações digitadas na Caixa de Atualização Viva quanto alterações detectadas nos Google Docs passam por revisão em 1 clique (`PENDING` → `APPROVED` / `EDITED` / `REJECTED`) antes de alterar Hub ou Docs.
- **Mapa Vivo Híbrido (`L.CRS.Simple`):**
  - Cores de alinhamento político: Império Talosiano (`vermelho`), Hoste de Zothar / Reinos do Sul (`azul`), Neutros / Povo do Deserto (`amarelo`), Porto Tempestade / Independente (`verde`).
  - **Desenho e edição interativa de polígonos e rotas *(decisão do usuário)*:** ferramenta direta sobre o mapa para criar, ajustar vértices e colorir polígonos de fronteira/região e linhas de estradas/rotas marítimas (`map_regions`).
  - Controle temporal (linha do tempo no mapa) consultando estados históricos por era/ano (`E.I.`, `E.A.`, `E.F.A.`, `E.P.`, `E.E.`).
  - Bandeja **"Posicionar no Mapa"** para locais sem coordenada exata no cânone (como *Arkha-Dum*, *Sino da Lua*, *Norgüm*, *Turnarus*, *Oatgrave* ou cidades recém-criadas sem ponto definido), permitindo arrastar/clicar no mapa quando o autor quiser.
  - Botão sob demanda para gerar ou atualizar **sub-mapa regional** ou **panorama de cidade** via Gemini Image Generation usando exclusivamente fatos confirmados/de trabalho daquele local.
- **Enciclopédia Conectada:** fichas interligadas de Regiões, Cidades/Locais, Facções, Personagens, Raças, Religiões, Sessões e Artefatos/Lore, com relações explícitas (`entity_relations`, incluindo vínculos familiares do Pentáculo prontos para visualização em árvore na v1.5), selos do **Protocolo de Cânone** (`CONFIRMADO`, `INFERIDO`, `TRADIÇÃO`, `INCERTO`, `CAMPANHA`) e marcação booleana `is_secret` (**Segredo de Campanha**).
- **Linha do Tempo + Calendário Gariano:** suporte completo ao sistema de 12 meses de 30 dias, semana cívica de 6 dias (`Alvor`, `Ofício`, `Mercado`, `Conselho`, `Vigília`, `Convívio`), 5 Dias da Concordância (+ `Dia das Estrelas` pela Regra de Metmor: divisível por 4, exceto divisíveis por 128; `84 E.E.` = 366 dias), quatro formatos de exibição (`Completa`, `Civil`, `Numérica`, `Apenas o ano`) e eventos sem data absoluta/apenas por era.
- **Painel de Questões em Aberto (Seção 10):** lista filtrável por prioridade (`ALTA`, `MÉDIA`, `BAIXA`) e estado (`EM_ABERTO`, `PARCIAL`, `RESPONDIDA`), com explicação de *"Por que importa"*, fontes ligadas e ação **"Responder no Hub"** que abre a Caixa de Atualização Viva já vinculada à questão para atualizar Hub, mapa e Google Docs de forma atômica.
- **Portabilidade A + B:** roda localmente em `http://localhost:3000` com SQLite e armazenamento local em `C:\Users\Lenovo\Downloads\ALBERON_HUB\data\`, e sobe para a nuvem (Next.js + Turso/libSQL + S3/R2 + Google OAuth com allowlist) apenas trocando variáveis de ambiente, sem reescrever regras de negócio ou esquema de banco.

### Não-Objetivos (v1)
- Contas multiusuário, convite para amigos, permissões por jogador ou modo "sem spoilers" para jogadores (fica para **v2**, já preparado no schema via `world_id`, `owner_email` e `is_secret`).
- Editor visual/grafo interativo de árvores genealógicas arrastáveis (fica para **v1.5**; a v1 já persiste `entity_relations` estruturadas e as exibe em listas/tabelas nas fichas das casas).
- Edição colaborativa em tempo real estilo WebSocket ou *webhooks* contínuos do Google Drive em segundo plano (na v1 a leitura dos Docs usa botão **"Sincronizar Docs"** + checagem leve por `modifiedTime` / `headRevisionId` ao abrir o Hub).
- Escrita silenciosa ou automática nos Google Docs sem confirmação do usuário.

### Anti-Objetivos
- **Nunca** alterar, reformatar ou sobrescrever a prosa original do autor na `Aba 1` de qualquer Google Doc existente.
- **Nunca** preencher lacunas de lore por conta própria (respeitar rigorosamente o Protocolo de Cânone: *"Nenhuma lacuna será preenchida automaticamente"*).
- **Nunca** acoplar nomes de eras, meses garianos ou facções de Alberon como *enums* fixos no banco de dados.
- **Nunca** duplicar entidades silenciosamente nem inventar coordenadas no mapa sem marcar o item como provisório / não posicionado.

---

## 3. Restrições (Constraints)

- **Diretório único local:** todo código, banco SQLite local, imagens extraídas/geradas e especificações ficam dentro de `C:\Users\Lenovo\Downloads\ALBERON_HUB`.
- **Conta Google:** os arquivos de Alberon pertencem à conta `midlandd2@gmail.com`.
- **Ambiente local verificado:** Windows, Node.js `v24.19.0`, `npm`, Git, `specify` e CLIs `gdocs` / `gdrive` já autenticados na máquina.
- **Suporte a Abas na Google Docs API v1:** leitura e escrita em abas exigem `includeTabsContent=true` e `batchUpdate` direcionado por `tabId` (criando a aba `Registros do Hub` caso ainda não exista, sem jamais tocar na `Aba 1`).
- **Chaves de API necessárias na execução:**
  - `GEMINI_API_KEY` para extração estruturada de atualizações/documentos, detecção de conflitos de cânone e geração sob demanda de panoramas/sub-mapas.
  - `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` para sincronização nativa via OAuth 2.0 (funciona tanto em `localhost` quanto na nuvem). *Caminho de contingência no bootstrap local:* se as credenciais OAuth ainda não estiverem configuradas no momento da importação inicial, o script de *seed* pode exportar os Docs usando os CLIs locais `gdocs`/`gdrive` já logados em `midlandd2@gmail.com`.

---

## 4. Abordagens Consideradas e Escolha

| Abordagem | Resumo | Prós | Contras / Trade-offs | Status |
|---|---|---|---|---|
| **Opção A** — Local-First pronto para nuvem | App web TypeScript + SQLite local + storage local, desacoplado por adaptadores para subir à nuvem depois | Custo zero no teste local, resposta instantânea, base limpa para migração | Exige estar no PC para acessar antes do deploy na nuvem | **Combinada com B** |
| **Opção B** — Nuvem desde o Dia 1 | App web hospedado (D1/Postgres + R2/Cloud + OAuth público) desde o primeiro dia | Acesso imediato pelo celular em momentos soltos do dia | Maior atrito de setup inicial (infra, domínio, OAuth público, storage) antes da primeira tela | **Combinada com A** |
| **Opção C** — Protótipo local JSON/Markdown + ponte CLI | Vite + arquivos locais + chamadas aos CLIs `gdocs`/`gdrive` | Sem setup de Google Cloud OAuth no começo | Fica preso ao PC; exige reescrever persistência e sync para ir para web/amigos | **Descartada** |

**Decisão do usuário:** **Opção A + B** — construir e validar tudo primeiro localmente em `C:\Users\Lenovo\Downloads\ALBERON_HUB`, com arquitetura de banco, storage e autenticação já pronta para deploy em nuvem sem retrabalho.

---

## 5. Arquitetura e Design Detalhado

*(Itens marcados com **`[Decisão do Agente]`** são escolhas técnicas propostas para concretizar os requisitos aprovados pelo usuário e podem ser ajustadas antes ou durante o plano de implementação.)*

### 5.1. Stack Técnica `[Decisão do Agente]`
- **Framework Web Full-Stack:** **Next.js (App Router) + React + TypeScript + Tailwind CSS**, rodando em servidor Node.js (`v24.19.0` local e container/Node/Vercel em nuvem). *Por que:* permite rotas de API, chamadas autenticadas ao Google Docs/Gemini no servidor e interface rica no mesmo projeto, evitando as limitações de runtime *edge* puro com `googleapis` e `libSQL` local.
- **Banco de Dados e ORM:** **Drizzle ORM** sobre **`@libsql/client`**:
  - Em modo local (`DATABASE_URL=file:C:/Users/Lenovo/Downloads/ALBERON_HUB/data/alberon-hub.db`): arquivo SQLite único dentro de `ALBERON_HUB`.
  - Em modo nuvem (`DATABASE_URL=libsql://...` + `DATABASE_AUTH_TOKEN`): **Turso / libSQL** hospedado, sem alterar uma linha de schema ou query.
- **Armazenamento de Mapas e Imagens:** interface `StorageAdapter` com duas implementações selecionadas por `STORAGE_DRIVER`:
  - `local`: grava em `C:\Users\Lenovo\Downloads\ALBERON_HUB\data\assets\` e serve via rota autenticada/local `/api/assets/[...key]`.
  - `s3`: compatível com **Cloudflare R2 / AWS S3** via `@aws-sdk/client-s3` no deploy em nuvem.
- **Motor de Mapa:** **Leaflet (`leaflet` + `react-leaflet`)** com `L.CRS.Simple` (coordenadas normalizadas `0..1000` em X e Y proporcionais à imagem base, para que marcadores não quebrem se a resolução da arte mudar) e modo de desenho/edição de vértices de polígonos e polilinhas (`map_regions`).
- **Motor de IA:** SDK oficial **`@google/genai`**:
  - Extração estruturada, resolução de entidades e checagem de cânone com `responseSchema` JSON estrito (`GEMINI_TEXT_MODEL`, padrão `gemini-2.5-flash`).
  - Geração sob demanda de sub-mapas regionais e panoramas de cidades (`GEMINI_IMAGE_MODEL`, padrão configurável via env — ex.: modelo Imagen/Gemini Image disponível na chave do usuário), usando *prompt builder* alimentado apenas por fatos confirmados e descrição geográfica da região/cidade.
- **Autenticação e Google APIs:**
  - `AUTH_MODE=local`: sem tela de login bloqueante para abrir o app em `localhost:3000`; tokens OAuth da conta `midlandd2@gmail.com` são guardados em tabela criptografada/local (`oauth_tokens`) para o sync com `googleapis` (Docs API v1 + Drive API v3).
  - `AUTH_MODE=google-oauth`: login obrigatório com Google via Auth.js / OAuth 2.0 restrito por `ALLOWED_EMAILS=midlandd2@gmail.com` (extensível na v2 para amigos), já solicitando os escopos `documents` e `drive` para sincronizar também pelo celular.

---

### 5.2. Modelo de Dados Multi-Mundo (`[Decisão do Agente]`)

Todas as tabelas de domínio carregam `world_id` como chave estrangeira obrigatória para garantir isolamento total entre mundos.

| Tabela | Responsabilidade Principal | Campos-Chave |
|---|---|---|
| `worlds` | Cadastro de mundos (Alberon = primeiro registro) | `id`, `slug`, `name`, `owner_email`, `canon_protocol_json`, `faction_palette_json`, `drive_folder_id`, `created_at` |
| `calendar_systems` | Regras de calendário por mundo (ex.: Calendário Gariano) | `id`, `world_id`, `name`, `months_json`, `weekdays_json`, `intercalary_days_json`, `leap_rule_json` |
| `eras` | Eras ordenadas do mundo | `id`, `world_id`, `code` (`E.I.`, `E.E.`...), `name`, `sort_order`, `start_note`, `end_note` |
| `entities` | Qualquer elemento enciclopédico do mundo | `id`, `world_id`, `type` (`region`, `settlement`, `faction`, `character`, `race`, `religion`, `session`, `artifact`, `lore_topic`), `slug`, `name`, `aliases_json`, `summary`, `hub_notes_md`, `canon_status`, `is_secret`, `updated_at` |
| `entity_sources` | Trechos e procedência por documento Google Doc (evita sobrescrever fontes distintas quando uma entidade aparece em vários Docs) | `id`, `world_id`, `entity_id`, `doc_binding_id`, `excerpt_md`, `canon_status`, `last_reconciled_hash` |
| `entity_era_states` | Estado temporal de uma entidade com granularidade por era, ano, data gariana e marco/sessão (alimenta o *time-slider* do mapa!) | `id`, `world_id`, `entity_id`, `era_id`, `year_from`, `year_to`, `month_index`, `day`, `timeline_milestone_id`, `sequence_order`, `controlling_faction_id`, `alignment_color_key`, `status_label`, `notes`, `canon_status` |
| `entity_relations` | Vínculos tipados (pai/mãe, casamento, membro de facção, pertence à região, rivalidade) | `id`, `world_id`, `from_entity_id`, `to_entity_id`, `relation_type`, `metadata_json`, `canon_status`, `is_secret` |
| `maps` | Mapas continentais, sub-mapas regionais e panoramas | `id`, `world_id`, `parent_map_id`, `region_entity_id`, `kind` (`continent`, `region`, `city_panorama`), `title`, `asset_key`, `width`, `height`, `era_id`, `year_snapshot`, `generated_by_ai`, `prompt_snapshot` |
| `map_markers` | Pinos no mapa vinculados a entidades (`x`/`y` nulos = na bandeja "Posicionar no Mapa") | `id`, `world_id`, `map_id`, `entity_id`, `x_norm`, `y_norm`, `placement_status` (`PLACED`, `UNPLACED`), `icon_type`, `override_color_key` |
| `map_regions` | Polígonos/zonas clicáveis e rotas desenhadas sobre um mapa | `id`, `world_id`, `map_id`, `entity_id`, `geometry_type` (`polygon`, `route`), `points_json`, `color_key` |
| `timeline_events` | Eventos históricos e de sessão | `id`, `world_id`, `era_id`, `year`, `month_index`, `day`, `date_precision` (`FULL`, `CIVIL`, `YEAR_ONLY`, `ERA_ONLY`, `UNDATED`), `date_display`, `title`, `description`, `canon_status`, `is_secret`, `linked_entities_json`, `source_ref` |
| `open_questions` | Questões em aberto (estilo Seção 10 do PDF) | `id`, `world_id`, `code`, `category`, `priority` (`ALTA`, `MÉDIA`, `BAIXA`), `status` (`EM_ABERTO`, `PARCIAL`, `RESPONDIDA`), `question`, `why_it_matters`, `answer_summary`, `linked_entities_json`, `source_doc_id` |
| `doc_bindings` | Vínculo entre documentos do Google Docs e o mundo | `id`, `world_id`, `google_doc_id`, `title`, `role` (`active_canon`, `promoted_pdf`, `hub_atlas`), `default_entity_types_json`, `hub_tab_id`, `hub_tab_title`, `last_revision_id`, `last_modified_time`, `last_synced_hash`, `last_synced_text` |
| `sync_proposals` | Fila de Cartões de Prévia em 1 clique | `id`, `world_id`, `origin` (`HUB_INPUT`, `GOOGLE_DOC_DIFF`, `QUESTION_RESOLUTION`), `raw_input`, `proposed_mutations_json`, `canon_conflicts_json`, `status` (`PENDING`, `APPROVED`, `REJECTED`), `created_at`, `resolved_at` |
| `sync_proposal_doc_writes` | Escritas 1:N por proposta (permite que uma única atualização grave em múltiplos Docs atomizados no mesmo Cartão de Prévia) | `id`, `proposal_id`, `target_doc_id`, `target_tab_title`, `proposed_doc_append_md`, `apply_status`, `doc_revision_after` |
| `sync_audit_log` | Histórico imutável de aplicações (permite auditoria e rastreio) | `id`, `world_id`, `proposal_id`, `applied_summary`, `results_json`, `created_at` |
| `oauth_tokens` | Credenciais OAuth para acesso às APIs do Google | `id`, `account_email`, `encrypted_tokens_json`, `updated_at` |

---

### 5.3. Como o Mapa Vivo Híbrido Reage em Tempo Real

1. **Carga inicial, desenho de fronteiras/rotas e reação em tempo real:**
   - `[Decisão do Agente]` **Pinos iniciais calibrados:** no bootstrap, os locais explicitamente ilustrados no mapa `ALBERON 84 E.E.` (PDF p. 20: *Frostfane*, *Eldoria*, *Nartiria*, *Nova Ishvalda*, *Pearis*, *Vollodir*, *Porto Tempestade*, *Blackwood*, *Stonehaven*, *Ironhold*, *Blackthorn*, *Cairus*, *Asudor*, *Shahira*, *Shaican*, *Mapia*, etc.) já nascem posicionados e arrastáveis; locais citados sem posição exata no mapa (*Arkha-Dum*, *Sino da Lua*, *Norgüm*, *Turnarus*, *Oatgrave*) e futuras cidades criadas sem coordenadas ficam na bandeja **"Posicionar no Mapa"**.
   - **Ferramenta de fronteiras e rotas *(decisão do usuário)*:** barra de edição no mapa permite desenhar novos polígonos (fronteiras de regiões/zonas de influência) e polilinhas (estradas e rotas marítimas), além de arrastar vértices existentes e vinculá-los a entidades/facções em `map_regions`.
   - **Exemplo concreto ("Nova cidade Y na região X"):**
     - Usuário digita na Caixa de Atualização Viva: *"Adicionar cidade portuária Porto Branco na costa oeste de Blackwood, sob domínio da Hoste de Zothar em 84 E.E., ponto de contrabando ligado à Folha de Prata."*
     - A IA extrai: `settlement: Porto Branco`, relação `located_in -> Blackwood`, `entity_era_state (84 E.E.): alignment = azul (Hoste de Zothar)`, nota secreta opcional sugerida para ligação com Folha de Prata, sem coordenadas fixas (`placement_status = UNPLACED`).
     - O **Cartão de Prévia em 1 clique** mostra: ficha a criar, impacto na região Blackwood, cor azul no mapa e trecho exato que vai para a aba `Registros do Hub` do Doc `Atlas de Alberon (Hub)`.
     - Ao clicar em **Confirmar**, o app grava no banco + Google Doc e **no mesmo instante** via revalidação do estado:
       - A contagem e ficha de **Blackwood** exibem *Porto Branco*;
       - O marcador de *Porto Branco* aparece na bandeja **"Posicionar no Mapa"** (ou ancorado provisoriamente junto à borda de Blackwood até você clicar no ponto exato do mapa);
       - Ao clicar no ponto desejado do mapa (ou arrastar o pino), `x_norm`/`y_norm` são salvos instantaneamente;
       - O indicador político/painel da região atualiza na hora.
2. **Slider Temporal no Mapa (Granularidade por Era, Ano e Sessão/Marco):**
   - `[Decisão do Agente]` Como vários eventos políticos acontecem no mesmo ano (ex.: `84 E.E.` antes da Sessão 1 → Sessão 1 em Stonehaven → Sessão 7 em Turnarus/Oatgrave), o *time-slider* do mapa percorre **Marcos Temporais discretos** ordenados por `(era.sort_order, year, sequence_order)` — combinando marcos históricos anuais e sessões/eventos (`timeline_milestone_id`) dentro do mesmo ano — e **recolore na hora** as cidades e zonas do mapa via `entity_era_states`.
3. **Evolução Visual sob Demanda (Parte Híbrida):**
   - Na ficha de qualquer Região ou Cidade há o botão **"Gerar/Atualizar Arte da Região"** (ou **"Panorama da Cidade"**).
   - O servidor monta um prompt descritivo baseado apenas nos fatos `CONFIRMADO` e `CAMPANHA` daquela entidade e suas cidades filhas, chama a Gemini Image API, salva a imagem via `StorageAdapter` e registra um novo mapa filho em `maps` (`parent_map_id` apontando para o mapa continental), abrindo o novo sub-mapa já interativo para receber pinos locais.

---

### 5.4. Protocolo de Sincronia Bidirecional com Google Docs (`1 + 3`) `[Decisão do Agente]`

#### Regra de Ouro (Prosa Protegida e Fluxo Único de Edição)
- Cada Google Doc conectado mantém sua narrativa original intacta na **`Aba 1`** (lida pelo Hub, **nunca** escrita pelo Hub).
- Quando o Hub precisa registrar uma atualização em um Doc, ele garante a existência de uma aba secundária chamada **`Registros do Hub`** (via `DocsSyncAdapter`, armazenando o `tabId` em `doc_bindings.hub_tab_id`).
- `[Decisão do Agente]` **Edições na Enciclopédia e Geometria do Mapa:** o posicionamento de pinos (`map_markers`) e o desenho/ajuste de polígonos de fronteira e rotas (`map_regions`) são salvos diretamente no banco do Hub por serem puramente visuais; fora isso, toda criação ou alteração de lore/cânone/relações passa pela **Caixa de Atualização Viva** (com botão *"Sugerir edição"* na ficha da entidade que pré-preenche a caixa). Isso garante que nenhuma ficha divirja silenciosamente dos Google Docs.
- `[Decisão do Agente]` **Adaptador Dual de Sync (`DocsSyncAdapter`):** possui `GoogleOAuthSyncAdapter` (`googleapis`, obrigatório na nuvem / Opção B e ativo localmente se `GOOGLE_CLIENT_ID`/`SECRET` estiverem configurados) e `LocalCliSyncAdapter` (usa os CLIs `gdocs`/`gdrive` já autenticados em `midlandd2@gmail.com` quando `AUTH_MODE=local` e sem OAuth configurado), permitindo testes completos em `localhost` sem travar na criação de projeto no Google Cloud.

#### Fluxo A — Do Hub → Google Docs (Escrita Multi-Doc `1:N`)
1. O usuário envia um texto livre pela Caixa de Atualização Viva (ou responde uma Questão em Aberto).
2. O servidor envia ao Gemini: o texto do usuário + índice compacto das entidades existentes no mundo + regras do Protocolo de Cânone + lista dos Docs vinculados (`doc_bindings`).
3. O Gemini devolve JSON validado contendo:
   - `entities_to_create` / `entities_to_update`
   - `era_states` (com `sequence_order` / `timeline_milestone_id` opcional)
   - `timeline_events` (já convertidos ou formatados conforme Calendário Gariano se houver data)
   - `relations`
   - `question_updates` (se resolver/avançar alguma questão da Seção 10)
   - `canon_alerts` (conflitos detectados, ex.: contradiz data ou estado já `CONFIRMADO` — nunca resolve sozinho, apenas alerta no cartão!)
   - `doc_writes[]`: lista de **1 ou mais** destinos (`target_doc_id` + texto estruturado sugerido para a aba `Registros do Hub`). Por exemplo, um resumo de sessão que também responde uma pendência gera um bloco em `ALBERON (SESSÕES)` e outro em `Questões em Aberto de Alberon`; uma cidade nova vai para `Atlas de Alberon (Hub)`.
4. O usuário vê o **Cartão de Prévia**, pode editar qualquer campo ou texto por Doc, e clica em **Aprovar e Sincronizar**.
5. Cada entrada gravada na aba `Registros do Hub` recebe um cabeçalho determinístico:
   ```text
   ### [HUB-ENTRY:<uuid> | <data_iso> | <canon_status>] <Título Curto>
   ```
   **Por que esse marcador existe (`[Decisão do Agente]`):** quando o Hub puxar alterações do Google Docs no futuro, ele ignora blocos que já possuam um `<uuid>` presente em `sync_audit_log`, eliminando risco de *loop* infinito de sincronização. Se uma escrita falhar parcialmente em propostas multi-Doc, `sync_proposal_doc_writes` registra por documento o que foi aplicado para permitir retentativa idempotente.

#### Fluxo B — Dos Google Docs → Hub (Adições, Edições e Remoções em `Aba 1`)
1. Ao clicar em **"Sincronizar Docs"** (ou na checagem inicial ao abrir o Hub), o backend consulta `drive.files.get` (`modifiedTime`, `headRevisionId`) para os `doc_bindings`.
2. `[Decisão do Agente]` Para qualquer Doc alterado desde `last_synced_hash`, lê todas as abas (`includeTabsContent=true`), calcula o *diff* (`trecho anterior` vs. `trecho novo`) contra `last_synced_text` ignorando blocos `HUB-ENTRY` já aplicados, e envia ao extrator Gemini junto às entidades já vinculadas àquele Doc em `entity_sources`.
3. O extrator propõe criações, **atualizações** ou **arquivamento/remoção de trechos** (respeitando a precedência máxima dos Docs) em um `sync_proposal` (`origin = GOOGLE_DOC_DIFF`) exibindo o mesmo **Cartão de Prévia em 1 clique** — nada é apagado do banco sem confirmação. Ao aprovar, atualiza o Hub, `entity_sources` e `last_synced_hash`/`last_synced_text`.

---

### 5.5. Inventário de Fontes de Alberon (Bootstrap da v1)

#### Documentos Google Docs já existentes (`midlandd2@gmail.com`) — todos como Cânone Ativo
| Papel no Hub | Título no Google Docs | Google Doc ID | Escopo Principal |
|---|---|---|---|
| **Cânone Ativo** | `ALBERON (SESSÕES)` | `1sFKuMhopxGv_Y-pNWn_8LgG6iKQXYpkQqpp2X9jv6vo` | Sessões 1–7, Stonehaven, Folha de Prata, Nartiria, estado atual 84 E.E. |
| **Cânone Ativo** | `RAÇAS DE ALBERON` | `1TgkVxp4SYbSADafq209Rgqq9t0geyvi2-roWX_uhqFU` | Humanos, elfos, anões, orcs, tieflings, draconatos, lizardfolk, tabaxis |
| **Cânone Ativo** | `PANTEÃO DE ALBERON` | `1mx5KL-NJ-gUtuPpQSX9PEGWPGASi3zl5tUeIzZzR_wA` | Nove Divinos, tradições religiosas, Chama Ascendente |
| **Cânone Ativo** | `O IMPÉRIO TALOSIANO` | `1PVHS6kJZfj75IsKKcaD0qQ3r3KccCMMUuycFQfQjpvg` | Era da Paz, Talos, Grande Conquista, Vollodir, Nova Ishvalda, Pearis, rebeliões |
| **Cânone Ativo** | `A História Draconiana` | `1m3BRoICLwVXygQWKzur64rhq23Pg5YlgWr1WpUyavpE` | Plaxus, Elaris, Grande Guerra Draconiana, Guerras Dracovitae |
| **Cânone Ativo** | `As Eras Futuras` | `1V1k2gSlOczJE0GV_2QX1_PX1uso3s3pRHV_3e9_m7KQ` | Guerras dos clãs pré-Ishvalda, Unificadores, queda de Ishvalda |
| **Cânone Ativo** | `Os Anões` | `1SpuyHwSpXLUp0p40SgRWAeGm9u1_o8HAKTvRqHNkbDA` | Vollodir Punho-de-Ferro, Balram, Bhelgrum, Subjugação, queda de Vollodir |
| **Cânone Ativo** | `Os Lizardfolk` | `11xD_s-_B672qq55eUySSnd4XoXGqdwinF08-n_Gbv1E` | Kuauhtla Tlakah, Sete Regressados, Miquitzli, Thoruk, Krog, Zargarun |
| **Cânone Ativo** | `Facções e Políticas de Alberon` | `1rm1bUcxZLxA2VryfSCAkozWY6n2l6o4vpg3kbBvPuQ4` | Facções e política continental |
| **Cânone Ativo** | `ONESHOT` | `1oe0PHJUN-vf5pR6rAt1IMG7yTJoYZPqllmj0rDxs2as` | Cena/aventura em Stonehaven |
| **Cânone Ativo** | `RESUMO DA ONESHOT` | `1HsiaUAoJ5KFGgo35dR5oPqEk0UUWdCNK2gk2Jh1KiYo` | Resumo da oneshot ligada a Alberon |
| **Cânone Ativo** | `RESUMO DA AVENTURA` | `1tfV8NTmjziyCTNHmsl7lNDk5-0Be0ilpb0vEVDU3VJA` | Resumo da aventura ligada a Alberon |
| **Cânone Ativo** | `A Inquisição Vermelha` | `16p6CBMeN8o5Eh5psGROL05ig1i9MSylIXih3jc0ptdU` | Documento sobre a Inquisição Vermelha / Sete Círculos |
| **Cânone Ativo** | `A Guerra Dos Sete Círculos` | `1Hprku3l2he5FyDU_1D-4mhqWELp7-32tD-XH7liyq6Q` | Documento sobre a Guerra dos Sete Círculos |

#### Ativos e Novos Docs Promovidos (Pasta Drive `ALBERON`: `1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5`)
- **Extraídos do PDF `v0.8.4.5` (apenas mídia e extras ausentes nos Docs):**
  - Imagem base do mapa `ALBERON 84 E.E.` (PDF p. 20) e panorama de Cairus (PDF p. 22).
  - Novo Doc: **`Calendário Gariano e Protocolo de Cânone`** (regras do Calendário Gariano + tabela de estados `CONFIRMADO`, `INFERIDO`, `TRADIÇÃO`, `INCERTO`, `CAMPANHA`).
  - Novo Doc: **`Cairus e o Pentáculo`** (Igreja dos Nove Divinos em 84 E.E., Pentáculo, cinco casas industriais, casamentos cruzados, Acidente da Forja Baixa).
  - Novo Doc: **`Questões em Aberto de Alberon`** (as 24 entradas da Seção 10 com prioridade e status).
- **Novo Doc criado para o Hub:**
  - **`Atlas de Alberon (Hub)`**: destino padrão no Google Docs para novas regiões, cidades, coordenadas/notas geográficas e itens transversais criados pela Caixa de Atualização Viva.

---

### 5.6. Esboço das Telas Principais (UX)

```text
+----------------------------------------------------------------------------------+
| [Alberon v]  [Atlas] [Enciclopédia] [Linha do Tempo] [Pendências (19)] [Sync ↻]  |
+----------------------------------------------------------------------------------+
| ✍️ Atualizar Alberon: [ "Nova cidade Y na região X, controlada pelo Império..." ] |
|    (ou cole resumo de sessão / resposta de questão)             [Analisar ✦]     |
+------------------------------------+---------------------------------------------+
|                                    |  REGIÃO: BLACKWOOD  [CAMPANHA / CONFIRMADO] |
|   MAPA VIVO DE ALBERON             |  Alinhamento 84 E.E.: Crise / Sob pressão   |
|   [Camadas: Facções | Rotas | Nomes|  Cidades conhecidas:                       |
|   [Era: <----● 84 E.E. ---->]      |   • Blackwood (Capital)                     |
|                                    |   • Turnarus (Ocupada - Império) [📌 Posic.]|
|   (Mapa ilustrado ALBERON 84 E.E.  |   • Oatgrave (Ocupada - Império) [📌 Posic.]|
|    com pinos vermelho/azul/verde/  |   • Sino da Lua (Base Rebelde)   [📌 Posic.]|
|    amarelo + zonas clicáveis)      |                                             |
|                                    |  [🎨 Gerar Sub-Mapa / Panorama da Região]   |
+------------------------------------+---------------------------------------------+
| Bandeja "Posicionar no Mapa" (4 locais sem coordenada fixa): arraste ou clique   |
+----------------------------------------------------------------------------------+
```

**5 visões da v1:**
1. **Atlas (Mapa Vivo) + Barra Universal de Atualização:** tela principal para uso durante a sessão e atualizações rápidas.
2. **Modal/Drawer do Cartão de Prévia (1 clique):** mostra lado a lado *(a) O que muda no Hub/Mapa*, *(b) Alertas de Cânone / Duplicatas* e *(c) Qual Google Doc + aba `Registros do Hub` receberá o texto editável*.
3. **Enciclopédia & Ficha de Entidade:** busca instantânea, filtros por tipo/cânone/segredo, texto consolidado dos Docs + registros do Hub, relações tipadas (casas, facções, personagens) e histórico por era.
4. **Linha do Tempo & Calendário Gariano:** visão cronológica por era (inclusive eventos `SEM DATA` e `APENAS ANO`) + conversor/calendário visual dos 12 meses de 30 dias e semana de 6 dias.
5. **Painel de Questões em Aberto & Central de Sync:** filtro de pendências (`ALTA`/`MÉDIA`/`BAIXA`), botão **"Responder"** acoplado à Barra Universal e histórico de sincronizações com os Google Docs (`sync_audit_log`).

---

## 6. O que Fica a Cargo do Construtor (Builder)

- Paleta visual final, tipografia (ex.: estética pergaminho/atlas clássico com modo escuro opcional para mesa) e responsividade móvel detalhada.
- Definição exata de índices SQLite/libSQL, *migrations* Drizzle e testes automatizados (unitários para Calendário Gariano, extração de `HUB-ENTRY` e *smoke tests* das rotas API).
- Estratégia de *retry/backoff* e tratamento de limites da Gemini API e Google Docs/Drive APIs.
- Script de extração dos recortes visuais de alta resolução do PDF `v0.8.4.5` (mapa p. 20 e panorama p. 22) durante o bootstrap.
- Configuração de deploy de produção (Dockerfile / Next.js + Turso + R2/S3) documentada para a etapa B.
