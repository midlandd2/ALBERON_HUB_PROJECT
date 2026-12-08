import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import type { CanonStatus } from '@/lib/canon/protocol';

export const ALBERON_WORLD_SLUG = 'alberon';
export const ALBERON_WORLD_NAME = 'Alberon';
export const ALBERON_OWNER_EMAIL = 'midlandd2@gmail.com';
export const ALBERON_DRIVE_FOLDER_ID = '1ZOPTDpijXUFhFPwoQmNTgfD045yNoAf5';

export const ALBERON_FACTION_PALETTE = {
  vermelho: { label: 'Império Talosiano', hex: '#dc2626' },
  azul: { label: 'Hoste de Zothar / Reinos do Sul', hex: '#2563eb' },
  amarelo: { label: 'Povo do Deserto (Neutros)', hex: '#d97706' },
  verde: { label: 'Porto Tempestade (Independente)', hex: '#16a34a' },
  neutro: { label: 'Indefinido / Neutro', hex: '#6b7280' },
} as const;

export interface SeedEraSpec {
  key: string;
  code: string;
  name: string;
  sortOrder: number;
  startNote: string;
  endNote: string | null;
}

export const ALBERON_ERAS: SeedEraSpec[] = [
  {
    key: 'ei',
    code: 'E.I.',
    name: 'Era de Ishvalda',
    sortOrder: 1,
    startNote: 'Unificação dos clãs por Garius Metmor e criação do Calendário Gariano.',
    endNote: 'Queda de Ishvalda (ano definitivo em aberto).',
  },
  {
    key: 'ea',
    code: 'E.A.',
    name: 'Era do Arcano',
    sortOrder: 2,
    startNote: 'Era intermediária após a queda de Ishvalda; ordem e duração em revisão.',
    endNote: null,
  },
  {
    key: 'efa',
    code: 'E.F.A.',
    name: 'Era do Fogo e do Aço',
    sortOrder: 3,
    startNote: 'Era intermediária de conflitos e forjas antes da Guerra de Sangue.',
    endNote: 'Encerrada antes da Guerra de Sangue.',
  },
  {
    key: 'ep',
    code: 'E.P.',
    name: 'Era da Paz',
    sortOrder: 4,
    startNote: 'Coroação de Tylor Lavellan em Nartiria após a Guerra de Sangue (1–16 E.P.).',
    endNote: '16 E.P. — Golpe de Talos e execução de Tylor Lavellan.',
  },
  {
    key: 'ee',
    code: 'E.E.',
    name: 'Era dos Espinhos',
    sortOrder: 5,
    startNote: '1 E.E. — Fundação do Império Talosiano após o golpe contra Tylor.',
    endNote: 'Campanha atual em curso em 84 E.E.',
  },
];

export interface SeedDocBindingSpec {
  googleDocId: string;
  title: string;
  role: 'active_canon' | 'promoted_pdf' | 'hub_atlas';
  defaultEntityTypes: string[];
}

export const ALBERON_ACTIVE_CANON_DOCS: SeedDocBindingSpec[] = [
  {
    googleDocId: '1sFKuMhopxGv_Y-pNWn_8LgG6iKQXYpkQqpp2X9jv6vo',
    title: 'ALBERON (SESSÕES)',
    role: 'active_canon',
    defaultEntityTypes: ['session', 'character', 'settlement', 'faction'],
  },
  {
    googleDocId: '1TgkVxp4SYbSADafq209Rgqq9t0geyvi2-roWX_uhqFU',
    title: 'RAÇAS DE ALBERON',
    role: 'active_canon',
    defaultEntityTypes: ['race', 'lore_topic'],
  },
  {
    googleDocId: '1mx5KL-NJ-gUtuPpQSX9PEGWPGASi3zl5tUeIzZzR_wA',
    title: 'PANTEÃO DE ALBERON',
    role: 'active_canon',
    defaultEntityTypes: ['religion', 'lore_topic'],
  },
  {
    googleDocId: '1PVHS6kJZfj75IsKKcaD0qQ3r3KccCMMUuycFQfQjpvg',
    title: 'O IMPÉRIO TALOSIANO',
    role: 'active_canon',
    defaultEntityTypes: ['faction', 'settlement', 'character'],
  },
  {
    googleDocId: '1m3BRoICLwVXygQWKzur64rhq23Pg5YlgWr1WpUyavpE',
    title: 'A História Draconiana',
    role: 'active_canon',
    defaultEntityTypes: ['lore_topic', 'race', 'artifact'],
  },
  {
    googleDocId: '1V1k2gSlOczJE0GV_2QX1_PX1uso3s3pRHV_3e9_m7KQ',
    title: 'As Eras Futuras',
    role: 'active_canon',
    defaultEntityTypes: ['lore_topic', 'region', 'settlement'],
  },
  {
    googleDocId: '1SpuyHwSpXLUp0p40SgRWAeGm9u1_o8HAKTvRqHNkbDA',
    title: 'Os Anões',
    role: 'active_canon',
    defaultEntityTypes: ['race', 'settlement', 'character'],
  },
  {
    googleDocId: '11xD_s-_B672qq55eUySSnd4XoXGqdwinF08-n_Gbv1E',
    title: 'Os Lizardfolk',
    role: 'active_canon',
    defaultEntityTypes: ['race', 'lore_topic', 'character'],
  },
  {
    googleDocId: '1rm1bUcxZLxA2VryfSCAkozWY6n2l6o4vpg3kbBvPuQ4',
    title: 'Facções e Políticas de Alberon',
    role: 'active_canon',
    defaultEntityTypes: ['faction', 'region', 'character'],
  },
  {
    googleDocId: '1oe0PHJUN-vf5pR6rAt1IMG7yTJoYZPqllmj0rDxs2as',
    title: 'ONESHOT',
    role: 'active_canon',
    defaultEntityTypes: ['session', 'character', 'settlement'],
  },
  {
    googleDocId: '1HsiaUAoJ5KFGgo35dR5oPqEk0UUWdCNK2gk2Jh1KiYo',
    title: 'RESUMO DA ONESHOT',
    role: 'active_canon',
    defaultEntityTypes: ['session', 'lore_topic'],
  },
  {
    googleDocId: '1tfV8NTmjziyCTNHmsl7lNDk5-0Be0ilpb0vEVDU3VJA',
    title: 'RESUMO DA AVENTURA',
    role: 'active_canon',
    defaultEntityTypes: ['session', 'lore_topic'],
  },
  {
    googleDocId: '16p6CBMeN8o5Eh5psGROL05ig1i9MSylIXih3jc0ptdU',
    title: 'A Inquisição Vermelha',
    role: 'active_canon',
    defaultEntityTypes: ['religion', 'faction', 'lore_topic'],
  },
  {
    googleDocId: '1Hprku3l2he5FyDU_1D-4mhqWELp7-32tD-XH7liyq6Q',
    title: 'A Guerra Dos Sete Círculos',
    role: 'active_canon',
    defaultEntityTypes: ['lore_topic', 'race'],
  },
];

export interface SeedQuestionSpec {
  key: string;
  code: string | null;
  category: string;
  priority: 'ALTA' | 'MÉDIA' | 'BAIXA';
  status: 'EM_ABERTO' | 'PARCIAL' | 'RESPONDIDA';
  question: string;
  whyItMatters: string;
  answerSummary: string | null;
  linkedEntitySlugs: string[];
}

export const ALBERON_OPEN_QUESTIONS: SeedQuestionSpec[] = [
  // 10.1 Cairus: Poder, Cativeiro e Trabalho (7 items: 1 PARCIAL, 3 RESPONDIDA, 3 EM_ABERTO)
  {
    key: 'q-10-1-gren',
    code: 'PARCIAL-GREN',
    category: '10.1 Cairus: Poder, Cativeiro e Trabalho',
    priority: 'ALTA',
    status: 'PARCIAL',
    question:
      'Carta de Gren (redação aproximada preservada na seção 8.2): após Alfonse reportar a Valerius o fracasso de Gren, Valerius ordenou a morte da esposa e da filha de Gren. Onde estão as reféns e a ordem foi cumprida?',
    whyItMatters:
      'A ordem de execução está confirmada. Não foram informados o local das reféns nem se a ordem foi cumprida; não registrar mortes como consumadas.',
    answerSummary:
      'Ordem de execução confirmada pelo autor (15/10/2026); execução efetiva e localização das reféns permanecem em aberto.',
    linkedEntitySlugs: ['associacao-twinford', 'valerius-twinford', 'porto-tempestade'],
  },
  {
    key: 'q-01',
    code: '01',
    category: '10.1 Cairus: Poder, Cativeiro e Trabalho',
    priority: 'ALTA',
    status: 'RESPONDIDA',
    question:
      'Talos viu o golpe antes de ser planejado e sempre soube que ocorreria após sua partida de Nartiria e falharia? Ele conhece a participação de Valerius Twinford?',
    whyItMatters:
      'Talos já havia visto o golpe; seu conhecimento não veio dos bastidores nem de Reven Nursk. O motivo para não agir contra Valerius por enquanto continua indefinido.',
    answerSummary:
      'Confirmado pelo autor (07/10/2026): Talos previu o golpe, sabia que falharia, conhece a participação de Valerius Twinford e optou por não agir por enquanto.',
    linkedEntitySlugs: ['imperio-talosiano', 'nartiria', 'valerius-twinford'],
  },
  {
    key: 'q-02',
    code: '02',
    category: '10.1 Cairus: Poder, Cativeiro e Trabalho',
    priority: 'ALTA',
    status: 'EM_ABERTO',
    question:
      'Qual é a posição oficial de Cairus na guerra? O Pentáculo apoia a marcha e Twinford mantém negócios privados com o Império, ou há uma divisão mais profunda entre as famílias?',
    whyItMatters:
      'Seus exércitos foram convocados pela Hoste de Zothar, enquanto comerciantes da cidade abastecem os dois lados. Essa resposta muda o que uma carga Twinford significa quando atravessa a frente de batalha.',
    answerSummary: null,
    linkedEntitySlugs: ['cairus', 'pentaculo-de-cairus', 'associacao-twinford', 'hoste-de-zothar'],
  },
  {
    key: 'q-03',
    code: '03',
    category: '10.1 Cairus: Poder, Cativeiro e Trabalho',
    priority: 'ALTA',
    status: 'RESPONDIDA',
    question: 'Lisolett já chegou a Cairus no instante atual da campanha, em 84 E.E.?',
    whyItMatters:
      'A viagem terminou. O local específico do cativeiro permanece não revelado.',
    answerSummary:
      'Confirmado pelo autor (15/10/2026): Alfonse levou Lisolett a Cairus; a viagem terminou, mas o local exato do cativeiro segue aberto.',
    linkedEntitySlugs: ['lisolett-de-vern', 'alfonse-de-vern', 'cairus'],
  },
  {
    key: 'q-04',
    code: '04',
    category: '10.1 Cairus: Poder, Cativeiro e Trabalho',
    priority: 'ALTA',
    status: 'EM_ABERTO',
    question:
      'O que Jean-Luca considera perigoso na magia de Lisolett? A magia dela tem uma origem diferente, Jean-Luca acredita em alguma regra hereditária específica, ou pureza é uma justificativa para controlá-la?',
    whyItMatters:
      'Cairus exalta a feitiçaria das linhagens, mas ele teme que o potencial dela contamine a linha principal e, ao mesmo tempo, cogita usá-la num casamento político. É a pergunta que mais ajudaria a dar lógica às decisões do antagonista.',
    answerSummary: null,
    linkedEntitySlugs: ['jean-luca-de-vern', 'lisolett-de-vern', 'casa-de-vern'],
  },
  {
    key: 'q-05',
    code: '05',
    category: '10.1 Cairus: Poder, Cativeiro e Trabalho',
    priority: 'ALTA',
    status: 'RESPONDIDA',
    question:
      'Litch corre risco imediato ao voltar a Cairus? Como os espiões de Valerius Twinford reagirão?',
    whyItMatters:
      'O reconhecimento é uma consequência futura, sem momento fixado. Isso não define a legalidade da circulação de tieflings nem eventual autoridade jurídica de Valerius sobre Litch.',
    answerSummary:
      'Confirmado pelo autor (15/10/2026): Litch não corre risco imediato pois suas vestes cobrem todo o corpo; eventualmente espiões de Valerius o reconhecerão e informarão seu retorno.',
    linkedEntitySlugs: ['litch', 'valerius-twinford', 'cairus'],
  },
  {
    key: 'q-09',
    code: '09',
    category: '10.1 Cairus: Poder, Cativeiro e Trabalho',
    priority: 'ALTA',
    status: 'EM_ABERTO',
    question:
      'Qual é a reivindicação que inicia a organização atual dos trabalhadores de Cairus? Falta o acontecimento presente (demissão, corte de salários, morte, escassez ou exigência recusada) e quem primeiro reuniu os trabalhadores.',
    whyItMatters:
      'O Acidente da Forja Baixa permanece na memória da cidade, mas não iniciou sozinho a mobilização. Isso dá aos jogadores um conflito concreto ao chegar, sem determinar o resultado da revolta.',
    answerSummary: null,
    linkedEntitySlugs: ['cairus', 'pentaculo-de-cairus', 'casa-daubigne'],
  },

  // 10.2 Império e Campanha (4 items: 1 RESPONDIDA, 3 EM_ABERTO)
  {
    key: 'q-06',
    code: '06',
    category: '10.2 Império e Campanha',
    priority: 'ALTA',
    status: 'RESPONDIDA',
    question:
      'Qual é a postura da Folha de Prata diante da Hoste de Zothar, do Império Talosiano e de seus aliados secretos do Culto de Plaxus?',
    whyItMatters:
      'A aliança com remanescentes do Culto de Plaxus é secreta até para os membros da Folha. Apenas Varis Liadon e Litch sabem dela; três cultistas atuam sob supervisão de Varis. Não atribuir à Hoste conhecimento desse segredo.',
    answerSummary:
      'Confirmado pelo autor (15/10/2026): a Folha rejeita ambos os lados com prioridade atual contra o Império, acolhe perseguidos (incluindo tieflings) e mantém aliança secreta com três cultistas sob Varis e Litch.',
    linkedEntitySlugs: ['folha-de-prata', 'culto-de-plaxus', 'imperio-talosiano', 'hoste-de-zothar'],
  },
  {
    key: 'q-07',
    code: '07',
    category: '10.2 Império e Campanha',
    priority: 'ALTA',
    status: 'EM_ABERTO',
    question:
      'A libertação dos draconatos é uma política imperial em todos os territórios conquistados? Qual é o interesse do Império em Thaeldan (preso em Arkha-Dum) e por que o Império ou Valerius poderiam querer libertar Leoros da mesma prisão?',
    whyItMatters:
      'Talos os libertou em Nartiria e denunciou sua opressão em Nova Ishvalda, mas a escravidão persiste em outros reinos. Essas motivações definem encontros entre as frentes da campanha.',
    answerSummary: null,
    linkedEntitySlugs: ['imperio-talosiano', 'arkha-dum', 'nova-ishvalda', 'nartiria'],
  },
  {
    key: 'q-08',
    code: '08',
    category: '10.2 Império e Campanha',
    priority: 'ALTA',
    status: 'EM_ABERTO',
    question:
      'Quem tem legitimidade para governar Stonehaven se a Hoste a retomar? A Marcha da Luz pretende restaurar um herdeiro, entregar a cidade a outro reino ou administrá-la pela Igreja?',
    whyItMatters:
      'Reven mandou executar seu rei na primeira sessão. Retomar Stonehaven é um objetivo militar claro; seu resultado político ainda pode dividir a própria coalizão.',
    answerSummary: null,
    linkedEntitySlugs: ['stonehaven', 'hoste-de-zothar', 'igreja-dos-nove-divinos'],
  },
  {
    key: 'q-15',
    code: '15',
    category: '10.2 Império e Campanha',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question: 'Qual é a idade ou natureza de Talos e Reven em 84 E.E.?',
    whyItMatters:
      'Ambos atuavam nos primeiros anos do Império e permanecem ativos mais de oitenta anos depois. Se já eram adultos então, passaram de um século de vida; o material ainda não define se é normal para suas espécies ou ligado à magia.',
    answerSummary: null,
    linkedEntitySlugs: ['imperio-talosiano'],
  },

  // 10.3 Eras e História Continental (4 items: all EM_ABERTO)
  {
    key: 'q-ishvalda-queda',
    code: 'ERA-01',
    category: '10.3 Eras e História Continental',
    priority: 'ALTA',
    status: 'EM_ABERTO',
    question: 'Qual é o ano e a causa definitiva da Queda de Ishvalda?',
    whyItMatters: 'Fecha a transição entre E.I. e as eras intermediárias.',
    answerSummary: null,
    linkedEntitySlugs: ['nova-ishvalda'],
  },
  {
    key: 'q-eras-ordem',
    code: 'ERA-02',
    category: '10.3 Eras e História Continental',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question:
      'Qual é a ordem e a duração completas: Era do Arcano, Era do Fogo e do Aço, Guerra da Subjugação, Guerra dos Sete Círculos e Guerra de Sangue?',
    whyItMatters: 'Organiza o maior vazio da cronologia continental.',
    answerSummary: null,
    linkedEntitySlugs: [],
  },
  {
    key: 'q-conselho-55ei',
    code: 'ERA-03',
    category: '10.3 Eras e História Continental',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question: 'Quem completa o Conselho de 55 E.I. e quais decisões causam a queda?',
    whyItMatters: 'O arquivo atual termina durante a apresentação do novo Conselho.',
    answerSummary: null,
    linkedEntitySlugs: ['nova-ishvalda'],
  },
  {
    key: 'q-khazak-subterranea',
    code: 'ERA-04',
    category: '10.3 Eras e História Continental',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question: 'O que acontece com os Khazak-Thun e durante a Guerra Subterrânea?',
    whyItMatters: 'As duas seções existem nos documentos, mas ainda não possuem desenvolvimento.',
    answerSummary: null,
    linkedEntitySlugs: ['vollodir'],
  },

  // 10.4 Cosmologia e Dracovitae (5 items: all EM_ABERTO)
  {
    key: 'q-regressados-asudor',
    code: 'COSM-01',
    category: '10.4 Cosmologia e Dracovitae',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question: 'Quando chegaram os sete Regressados e quando Zargarun foi selado na futura Asudor?',
    whyItMatters: 'Situa a chegada, o conflito com seus irmãos e a separação do corpo.',
    answerSummary: null,
    linkedEntitySlugs: ['asudor'],
  },
  {
    key: 'q-lagrima-plaxus',
    code: 'COSM-02',
    category: '10.4 Cosmologia e Dracovitae',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question: 'Qual é a origem da Lágrima de Plaxus e como chegou a Talos?',
    whyItMatters: 'A posse atual foi confirmada; sua história depende do contexto da Guerra de Sangue.',
    answerSummary: null,
    linkedEntitySlugs: ['imperio-talosiano', 'culto-de-plaxus'],
  },
  {
    key: 'q-10',
    code: '10',
    category: '10.4 Cosmologia e Dracovitae',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question:
      'A antiga capital draconata foi erguida sobre o selo de Zargarun por acaso? Os draconatos conheciam ou guardavam o selo? Sua origem e seus registros indecifráveis têm relação com os Dracovitae?',
    whyItMatters:
      'O corpo dele está preso no lugar que se tornaria Asudor; esse mesmo lugar foi a capital dos draconatos antes da Subjugação. Essa ligação pode transformar a conquista da cidade e a perseguição aos draconatos em algo maior que uma guerra territorial.',
    answerSummary: null,
    linkedEntitySlugs: ['asudor'],
  },
  {
    key: 'q-11',
    code: '11',
    category: '10.4 Cosmologia e Dracovitae',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question:
      'Como os sete Regressados chegaram a Torvar depois do Pacto do Crepúsculo? Zargarun era um dos sete? Quem eram os irmãos que o enfrentaram? A diminuição dos poderes foi desigual, ou houve uma forma de recuperá-los?',
    whyItMatters:
      'O texto draconiano diz que os Regressados foram exilados e perderam grande parte de seus poderes. Milênios depois, sete ainda atravessam o cosmos, ensinam magia de sangue e entram em conflito suficiente para selar Zargarun.',
    answerSummary: null,
    linkedEntitySlugs: ['asudor'],
  },
  {
    key: 'q-12',
    code: '12',
    category: '10.4 Cosmologia e Dracovitae',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question:
      'Nyxar precede Plaxus ou existe uma parte desconhecida do relato da criação? Quem poderia tê-lo aprisionado? Primeiro significa primeiro a despertar, ou essa aparente contradição é deliberada?',
    whyItMatters:
      'Plaxus é apresentado como o primeiro dragão surgido no vazio, mas Nyxar aparece como aprisionado antes de Plaxus despertar. Como a criação cósmica sustentará elementos futuros, o ponto permanece aberto à decisão do autor.',
    answerSummary: null,
    linkedEntitySlugs: [],
  },

  // 10.5 Religiões e Povos (4 items: all EM_ABERTO)
  {
    key: 'q-religiao-criacao',
    code: 'REL-01',
    category: '10.5 Religiões e Povos',
    priority: 'BAIXA',
    status: 'EM_ABERTO',
    question: 'Como cada tradição religiosa descreve a criação do universo e de Torvar?',
    whyItMatters: 'A convivência e o conflito entre versões foram definidos; faltam os relatos particulares.',
    answerSummary: null,
    linkedEntitySlugs: ['igreja-dos-nove-divinos'],
  },
  {
    key: 'q-13',
    code: '13',
    category: '10.5 Religiões e Povos',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question:
      'A quantidade de fé altera de fato o poder dos deuses criados por crenças? A Igreja conhece uma relação real entre número de fiéis e poder divino, ou busca sobretudo poder político e interpreta a fé como arma?',
    whyItMatters:
      'Os panteões de Torvar nasceram das crenças e possuem poder divino; em segredo, a Igreja quer controlar toda a fé continental. Isso determina a consequência cósmica de sua vitória.',
    answerSummary: null,
    linkedEntitySlugs: ['igreja-dos-nove-divinos'],
  },
  {
    key: 'q-14',
    code: '14',
    category: '10.5 Religiões e Povos',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question:
      'De onde vêm os poderes dos clérigos da Chama Ascendente e qual é o lugar dos Puristas de Plaxus? A Chama tornou-se uma entidade pela fé, é poder canalizado por Talos ou funciona de outra forma? A prática dos Puristas é tolerada publicamente?',
    whyItMatters:
      'Há uma clériga da Chama nas sessões, enquanto a religião imperial rejeita os Nove. Ao mesmo tempo, Puristas de Plaxus servem a Talos.',
    answerSummary: null,
    linkedEntitySlugs: ['imperio-talosiano', 'culto-de-plaxus'],
  },
  {
    key: 'q-16',
    code: '16',
    category: '10.5 Religiões e Povos',
    priority: 'MÉDIA',
    status: 'EM_ABERTO',
    question:
      'Descendência demoníaca é uma crença preconceituosa ou uma segunda origem possível para tieflings?',
    whyItMatters:
      'O autor estabeleceu que os primeiros foram pessoas alteradas pela energia do submundo e que seus traços passaram aos descendentes. RAÇAS DE ALBERON usa descendência demoníaca ao descrever a posição da Igreja.',
    answerSummary: null,
    linkedEntitySlugs: ['igreja-dos-nove-divinos'],
  },
];

export interface PromotedDocPlan {
  key: 'calendario' | 'cairus' | 'questoes' | 'atlas';
  title: string;
  role: 'promoted_pdf' | 'hub_atlas';
  defaultEntityTypes: string[];
  initialMarkdown: string;
}

export function buildPromotedDocsPlans(): PromotedDocPlan[] {
  const monthsMd = ALBERON_GARIAN_CALENDAR.months
    .map((m) => `- **${m.index}. ${m.name}** (${m.season}, ${m.days} dias)`)
    .join('\n');
  const intercalaryMd = ALBERON_GARIAN_CALENDAR.intercalaryDays
    .map(
      (d) =>
        `- **${d.order}. Dia da ${d.name}** — ${d.theme}${d.leapOnly ? ' *(somente em Anos Longos pela Regra de Metmor)*' : ''}`
    )
    .join('\n');

  const questionsMd = ALBERON_OPEN_QUESTIONS.map(
    (q) =>
      `### [${q.status} | ${q.priority}] ${q.code ? `${q.code}. ` : ''}${q.question}\n- **Categoria:** ${q.category}\n- **Por que importa:** ${q.whyItMatters}${q.answerSummary ? `\n- **Registro:** ${q.answerSummary}` : ''}`
  ).join('\n\n');

  return [
    {
      key: 'calendario',
      title: 'Calendário Gariano e Protocolo de Cânone',
      role: 'promoted_pdf',
      defaultEntityTypes: ['lore_topic', 'session'],
      initialMarkdown: [
        '# Calendário Gariano e Protocolo de Cânone',
        '',
        'Promovido a partir da Linha do Tempo Provisória de Alberon (v0.8.4.5).',
        '',
        '## Protocolo de Cânone',
        '- **CONFIRMADO:** Fato estabelecido explicitamente nos documentos canônicos ativos.',
        '- **INFERIDO:** Conclusão derivada de evidências canônicas sem declaração explícita.',
        '- **TRADIÇÃO:** Relato cultural, mito ou crença interna de Alberon; sujeito a viés.',
        '- **INCERTO:** Lacuna de lore, informação divergente ou ponto ainda não decidido.',
        '- **CAMPANHA:** Evento ou detalhe estabelecido em sessão de jogo ou registrado via Hub.',
        '',
        'Regra fundamental: nenhuma lacuna de lore deve ser preenchida automaticamente.',
        '',
        '## Calendário Gariano',
        `- **Semana cívica (6 dias):** ${ALBERON_GARIAN_CALENDAR.weekdays.join(', ')}`,
        `- **Regra de Metmor (Anos Longos):** divisível por ${ALBERON_GARIAN_CALENDAR.leapRule.divisibleBy}, exceto divisíveis por ${ALBERON_GARIAN_CALENDAR.leapRule.exceptDivisibleBy} (ex.: 84 E.E. possui 366 dias).`,
        '',
        '### Doze Meses (30 dias cada)',
        monthsMd,
        '',
        '### Dias da Concordância (fora da semana cívica)',
        intercalaryMd,
      ].join('\n'),
    },
    {
      key: 'cairus',
      title: 'Cairus e o Pentáculo',
      role: 'promoted_pdf',
      defaultEntityTypes: ['settlement', 'faction', 'character'],
      initialMarkdown: [
        '# Cairus e o Pentáculo (84 E.E.)',
        '',
        'Promovido a partir das seções 13 e 14 da Linha do Tempo Provisória de Alberon (v0.8.4.5).',
        '',
        '## A Igreja dos Nove Divinos em 84 E.E.',
        '- **Supremo Sacerdote:** Vallorck Oatárm.',
        '- **Arauto do Arquiteto:** Gratanius Revicel.',
        '- **Posição pública:** oficializou a Marcha da Luz para retomar Stonehaven.',
        '- **[SEGREDO DE CAMPANHA]:** busca apagar outras crenças e monopolizar a fé em Alberon.',
        '',
        '## O Pentáculo de Cairus e a Associação Twinford',
        'Cairus é a maior cidade-estado do sul e o polo pré-industrial de Alberon, formalmente governada pelas cinco casas do Pentáculo sob forte influência de **Valerius Twinford** (Associação Twinford):',
        '- **Casa De Vern:** manufatura de luxo e tecidos encantados (Jean-Luca, Remme, Alfonse, Lisolett).',
        "- **Casa D'Aubigne:** metalurgia e siderurgia pesada (Gaspard, postura beligerante contra greves).",
        '- **Casa Valcourt:** geração de energia e mecanismos (Octave, Ariane, Genevieve).',
        '- **Casa Montclair:** imprensa, propaganda e transportes (Flore, Corentin, Éloïse).',
        '- **Casa Rousseau:** agricultura, alimentos e pesquisa agronômica (Lucien, Nadine).',
        '',
        '## Casamentos Cruzados Confirmados na Base de Trabalho',
        '- Ysabeau De Vern × Lucien Rousseau',
        '- Remme De Vern × Flore Montclair',
        "- Gaspard D'Aubigne × Ariane Valcourt",
        '- Nadine Rousseau × Corentin Montclair',
        '',
        '## Acidente da Forja Baixa',
        'Episódio recente que feriu trabalhadores e interrompeu a produção; causa e responsáveis permanecem em aberto para investigação.',
      ].join('\n'),
    },
    {
      key: 'questoes',
      title: 'Questões em Aberto de Alberon',
      role: 'promoted_pdf',
      defaultEntityTypes: ['lore_topic', 'character', 'faction'],
      initialMarkdown: [
        '# Questões em Aberto de Alberon (Seção 10 — Revisão 0.8.4.5)',
        '',
        'Resumo das 24 questões priorizadas para o autor (19 EM_ABERTO, 1 PARCIAL, 4 RESPONDIDA).',
        '',
        questionsMd,
      ].join('\n'),
    },
    {
      key: 'atlas',
      title: 'Atlas de Alberon (Hub)',
      role: 'hub_atlas',
      defaultEntityTypes: ['region', 'settlement', 'artifact', 'lore_topic'],
      initialMarkdown: [
        '# Atlas de Alberon (Hub)',
        '',
        'Documento vivo mantido pelo Alberon Hub para novas regiões, assentamentos, notas geográficas e registros transversais aprovados pelo autor.',
        '',
        '> Entradas enviadas pelo Hub são registradas na aba dedicada **Registros do Hub**.',
      ].join('\n'),
    },
  ];
}

export interface SeedEntitySpec {
  slug: string;
  name: string;
  type:
    | 'region'
    | 'settlement'
    | 'faction'
    | 'character'
    | 'race'
    | 'religion'
    | 'session'
    | 'artifact'
    | 'lore_topic';
  summary: string;
  hubNotesMd?: string;
  canonStatus: CanonStatus;
  isSecret?: boolean;
  aliases?: string[];
  primaryDocId?: string;
}

const DOC_ALBERON_SESSOES = '1sFKuMhopxGv_Y-pNWn_8LgG6iKQXYpkQqpp2X9jv6vo';
const DOC_RACAS_DE_ALBERON = '1TgkVxp4SYbSADafq209Rgqq9t0geyvi2-roWX_uhqFU';
const DOC_PANTEAO_DE_ALBERON = '1mx5KL-NJ-gUtuPpQSX9PEGWPGASi3zl5tUeIzZzR_wA';
const DOC_IMPERIO_TALOSIANO = '1PVHS6kJZfj75IsKKcaD0qQ3r3KccCMMUuycFQfQjpvg';
const DOC_HISTORIA_DRACONIANA = '1m3BRoICLwVXygQWKzur64rhq23Pg5YlgWr1WpUyavpE';
const DOC_OS_ANOES = '1SpuyHwSpXLUp0p40SgRWAeGm9u1_o8HAKTvRqHNkbDA';
const DOC_FACCOES_E_POLITICAS = '1rm1bUcxZLxA2VryfSCAkozWY6n2l6o4vpg3kbBvPuQ4';

export const ALBERON_FACTIONS_AND_HOUSE_ENTITIES: SeedEntitySpec[] = [
  {
    slug: 'imperio-talosiano',
    name: 'Império Talosiano',
    type: 'faction',
    summary:
      'Regime imperial militarista fundado por Talos em 1 E.E. após o golpe contra Tylor Lavellan; controla o norte e o centro do continente e ocupa Stonehaven em 84 E.E.',
    canonStatus: 'CONFIRMADO',
    aliases: ['Império'],
    primaryDocId: DOC_IMPERIO_TALOSIANO,
  },
  {
    slug: 'hoste-de-zothar',
    name: 'Hoste de Zothar',
    type: 'faction',
    summary:
      'Coalizão militar dos reinos do sul em mobilização em 84 E.E. para retomar Stonehaven do Império Talosiano.',
    canonStatus: 'CONFIRMADO',
    aliases: ['Reinos do Sul', 'Hoste'],
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
  {
    slug: 'igreja-dos-nove-divinos',
    name: 'Igreja dos Nove Divinos',
    type: 'religion',
    summary:
      'Instituição religiosa centrada no Arquiteto e nos Nove Divinos; liderada em 84 E.E. pelo Supremo Sacerdote Vallorck Oatárm e pelo Arauto Gratanius Revicel, oficializou a Marcha da Luz.',
    canonStatus: 'CONFIRMADO',
    isSecret: false,
    aliases: ['Igreja dos Nove', 'Nove Divinos'],
    primaryDocId: DOC_PANTEAO_DE_ALBERON,
  },
  {
    slug: 'folha-de-prata',
    name: 'Folha de Prata',
    type: 'faction',
    summary:
      'Organização rebelde que rejeita tanto a Hoste quanto o Império (com prioridade atual contra o Império), acolhe perseguidos e atua a partir de Sino da Lua.',
    canonStatus: 'CONFIRMADO',
    isSecret: false,
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
  {
    slug: 'pentaculo-de-cairus',
    name: 'Pentáculo de Cairus',
    type: 'faction',
    summary:
      'Conselho das cinco famílias industriais que governam formalmente Cairus em 84 E.E. (De Vern, D\'Aubigne, Valcourt, Montclair e Rousseau), sob forte influência de Valerius Twinford.',
    canonStatus: 'CONFIRMADO',
    aliases: ['Pentáculo'],
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
  {
    slug: 'associacao-twinford',
    name: 'Associação Twinford',
    type: 'faction',
    summary:
      'Conglomerado mercantil e de inteligência dirigido por Valerius Twinford; concentra crédito, distribuição continental (inclusive para ambos os lados da guerra) e rede de espiões.',
    canonStatus: 'CONFIRMADO',
    aliases: ['Twinford'],
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
  {
    slug: 'culto-de-plaxus',
    name: 'Culto de Plaxus',
    type: 'faction',
    summary:
      'Culto fragmentado após a Guerra de Sangue: puristas servem ao Império Talosiano, enquanto remanescentes fundamentalistas cooperam secretamente com a cúpula da Folha de Prata.',
    canonStatus: 'CONFIRMADO',
    isSecret: true,
    aliases: ['Puristas de Plaxus'],
    primaryDocId: DOC_HISTORIA_DRACONIANA,
  },
  // Pentacle Houses
  {
    slug: 'casa-de-vern',
    name: 'De Vern',
    type: 'faction',
    summary:
      'Casa do Pentáculo de Cairus especializada em manufatura de luxo e tecidos encantados, liderada pelo patriarca Jean-Luca De Vern.',
    canonStatus: 'CAMPANHA',
    aliases: ['Casa De Vern'],
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
  {
    slug: 'casa-daubigne',
    name: "D'Aubigne",
    type: 'faction',
    summary:
      'Casa do Pentáculo de Cairus dedicada à metalurgia e siderurgia pesada; setor mais beligerante, favorável à repressão das greves.',
    canonStatus: 'CAMPANHA',
    aliases: ["Casa D'Aubigne"],
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
  {
    slug: 'casa-valcourt',
    name: 'Valcourt',
    type: 'faction',
    summary:
      'Casa do Pentáculo de Cairus responsável por geração de energia e mecanismos, comandada pelo patriarca Octave Valcourt.',
    canonStatus: 'CAMPANHA',
    aliases: ['Casa Valcourt'],
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
  {
    slug: 'casa-montclair',
    name: 'Montclair',
    type: 'faction',
    summary:
      'Casa do Pentáculo de Cairus que controla imprensa, propaganda e transportes portuários.',
    canonStatus: 'CAMPANHA',
    aliases: ['Casa Montclair'],
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
  {
    slug: 'casa-rousseau',
    name: 'Rousseau',
    type: 'faction',
    summary:
      'Casa do Pentáculo de Cairus voltada à agricultura, depósitos de alimentos e pesquisa agronômica discreta.',
    canonStatus: 'CAMPANHA',
    aliases: ['Casa Rousseau'],
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
  // Key characters for typed relations & questions
  {
    slug: 'valerius-twinford',
    name: 'Valerius Twinford',
    type: 'character',
    summary:
      'Diretor da Associação Twinford que exerce influência decisiva sobre o Pentáculo de Cairus e mantém rede de espiões no continente.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
  },
  {
    slug: 'jean-luca-de-vern',
    name: 'Jean-Luca De Vern',
    type: 'character',
    summary:
      'Patriarca da Casa De Vern com assento no Pentáculo; utiliza o discurso da pureza de linhagem e ordenou a captura da filha Lisolett.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
  },
  {
    slug: 'alfonse-de-vern',
    name: 'Alfonse De Vern',
    type: 'character',
    summary:
      'Filho fora do matrimônio de Jean-Luca De Vern; capturou sua meia-irmã Lisolett e a levou a Cairus em 84 E.E.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
  },
  {
    slug: 'lisolett-de-vern',
    name: 'Lisolett De Vern',
    type: 'character',
    summary:
      'Filha de Jean-Luca e Aveline, integrante da Folha de Prata sob o sobrenome falso Oatgrave; capturada por Alfonse e mantida em cativeiro em Cairus em 84 E.E.',
    canonStatus: 'CONFIRMADO',
    aliases: ['Lisolett Oatgrave'],
    primaryDocId: DOC_ALBERON_SESSOES,
  },
  {
    slug: 'litch',
    name: 'Litch',
    type: 'character',
    summary:
      'Tiefling mago de necromancia e magia de sangue na Folha de Prata; antigo protegido de Valerius Twinford e um dos dois únicos rebeldes cientes da aliança com o Culto de Plaxus.',
    canonStatus: 'CONFIRMADO',
    isSecret: true,
    primaryDocId: DOC_ALBERON_SESSOES,
  },
  // Dedicated secret lore topics (isSecret: true)
  {
    slug: 'ambicao-secreta-igreja-dos-nove',
    name: 'Ambição Secreta da Igreja dos Nove Divinos',
    type: 'lore_topic',
    summary:
      'Em segredo, a Igreja dos Nove Divinos busca apagar outras crenças e unificar Alberon sob uma única religião; para a instituição, a fé é uma arma e meio de controle continental.',
    canonStatus: 'CONFIRMADO',
    isSecret: true,
    primaryDocId: DOC_PANTEAO_DE_ALBERON,
  },
  {
    slug: 'alianca-secreta-folha-culto-plaxus',
    name: 'Aliança Secreta: Folha de Prata e Culto de Plaxus',
    type: 'lore_topic',
    summary:
      'Aliança clandestina entre a liderança da Folha de Prata e remanescentes do Culto de Plaxus: três cultistas atuam sob supervisão de Varis Liadon em um projeto de supersoldados, conhecida apenas por Varis e Litch.',
    canonStatus: 'CONFIRMADO',
    isSecret: true,
    primaryDocId: DOC_FACCOES_E_POLITICAS,
  },
];

export interface SeedMapLocationSpec {
  slug: string;
  name: string;
  entityType: 'settlement' | 'region';
  summary: string;
  canonStatus: CanonStatus;
  primaryDocId?: string;
  placementStatus: 'PLACED' | 'UNPLACED';
  xNorm: number | null;
  yNorm: number | null;
  iconType: 'capital' | 'fortress' | 'port' | 'ruin' | 'city' | 'region';
  preSessionColor: 'vermelho' | 'azul' | 'amarelo' | 'verde' | 'neutro';
  preSessionFactionSlug: string | null;
  preSessionLabel: string;
  session1Override?: {
    color: 'vermelho' | 'azul' | 'amarelo' | 'verde' | 'neutro';
    factionSlug: string | null;
    label: string;
    notes: string;
  };
  session7Override?: {
    color: 'vermelho' | 'azul' | 'amarelo' | 'verde' | 'neutro';
    factionSlug: string | null;
    label: string;
    notes: string;
  };
}

export const ALBERON_MAP_LOCATIONS: SeedMapLocationSpec[] = [
  // 19 PLACED illustrated locations on ALBERON 84 E.E. (1448x1086 -> 0..1000 normalized)
  {
    slug: 'frostfane',
    name: 'Frostfane',
    entityType: 'settlement',
    summary: 'Fortaleza setentrional do Império Talosiano nas montanhas nevadas do norte.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_IMPERIO_TALOSIANO,
    placementStatus: 'PLACED',
    xNorm: 410,
    yNorm: 45,
    iconType: 'fortress',
    preSessionColor: 'vermelho',
    preSessionFactionSlug: 'imperio-talosiano',
    preSessionLabel: 'Território do Império Talosiano',
  },
  {
    slug: 'eldoria',
    name: 'Eldoria',
    entityType: 'settlement',
    summary: 'Cidade conquistada pelo Império Talosiano em 15 E.E. com baixas mínimas antes da marcha contra Nova Ishvalda.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_IMPERIO_TALOSIANO,
    placementStatus: 'PLACED',
    xNorm: 700,
    yNorm: 95,
    iconType: 'city',
    preSessionColor: 'vermelho',
    preSessionFactionSlug: 'imperio-talosiano',
    preSessionLabel: 'Sob domínio do Império Talosiano desde 15 E.E.',
  },
  {
    slug: 'nartiria',
    name: 'Nartiria',
    entityType: 'settlement',
    summary: 'Capital imperial de Alberon, antigo reino de Tylor Lavellan e sede do golpe frustrado em 84 E.E.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_IMPERIO_TALOSIANO,
    placementStatus: 'PLACED',
    xNorm: 580,
    yNorm: 175,
    iconType: 'capital',
    preSessionColor: 'vermelho',
    preSessionFactionSlug: 'imperio-talosiano',
    preSessionLabel: 'Capital do Império Talosiano',
  },
  {
    slug: 'nova-ishvalda',
    name: 'Nova Ishvalda',
    entityType: 'settlement',
    summary: 'Metrópole restaurada sob autoridade imperial após o cerco de 15 E.E.; integra tieflings e refugiados.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_IMPERIO_TALOSIANO,
    placementStatus: 'PLACED',
    xNorm: 405,
    yNorm: 215,
    iconType: 'city',
    preSessionColor: 'vermelho',
    preSessionFactionSlug: 'imperio-talosiano',
    preSessionLabel: 'Conselho restaurado sob o Império Talosiano',
  },
  {
    slug: 'pearis',
    name: 'Pearis',
    entityType: 'settlement',
    summary: 'Cidade oriental conquistada pelo Império após a crise de sucessão (25–33 E.E.).',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_IMPERIO_TALOSIANO,
    placementStatus: 'PLACED',
    xNorm: 830,
    yNorm: 220,
    iconType: 'city',
    preSessionColor: 'vermelho',
    preSessionFactionSlug: 'imperio-talosiano',
    preSessionLabel: 'Sob domínio do Império Talosiano',
  },
  {
    slug: 'vollodir',
    name: 'Vollodir',
    entityType: 'settlement',
    summary: 'Antiga capital anã caída em 2 E.E. (inferido) na primeira grande investida do Império Talosiano.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_OS_ANOES,
    placementStatus: 'PLACED',
    xNorm: 690,
    yNorm: 330,
    iconType: 'fortress',
    preSessionColor: 'vermelho',
    preSessionFactionSlug: 'imperio-talosiano',
    preSessionLabel: 'Ocupada pelo Império Talosiano desde 2 E.E.',
  },
  {
    slug: 'porto-tempestade',
    name: 'Porto Tempestade',
    entityType: 'settlement',
    summary: 'Cidade portuária independente na costa leste com acordo comercial com o Império; local da morte de Gren.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_IMPERIO_TALOSIANO,
    placementStatus: 'PLACED',
    xNorm: 860,
    yNorm: 335,
    iconType: 'port',
    preSessionColor: 'verde',
    preSessionFactionSlug: null,
    preSessionLabel: 'Independente (acordo comercial com o Império)',
  },
  {
    slug: 'blackwood',
    name: 'Blackwood',
    entityType: 'region',
    summary: 'Reino do sul na costa oeste enfrentando crise política e ameaça de ataque imperial após a queda de Stonehaven.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'PLACED',
    xNorm: 335,
    yNorm: 350,
    iconType: 'port',
    preSessionColor: 'azul',
    preSessionFactionSlug: 'hoste-de-zothar',
    preSessionLabel: 'Reino do Sul / Hoste de Zothar',
    session7Override: {
      color: 'azul',
      factionSlug: 'hoste-de-zothar',
      label: 'Em crise sob pressão imperial (Turnarus e Oatgrave ocupadas)',
      notes: 'Monarquia enfrenta separação de condados e ameaça direta contra a capital.',
    },
  },
  {
    slug: 'stonehaven',
    name: 'Stonehaven',
    entityType: 'settlement',
    summary: 'Cidade central cuja queda na Sessão 1 (84 E.E.) desencadeou a mobilização da Hoste de Zothar e a Marcha da Luz.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'PLACED',
    xNorm: 560,
    yNorm: 390,
    iconType: 'capital',
    preSessionColor: 'azul',
    preSessionFactionSlug: 'hoste-de-zothar',
    preSessionLabel: 'Reino do Sul antes da queda (pré-Sessão 1)',
    session1Override: {
      color: 'vermelho',
      factionSlug: 'imperio-talosiano',
      label: 'Conquistada e ocupada pelo Império Talosiano (Sessão 1)',
      notes: 'Reven Nursk executou o rei de Stonehaven e iniciou a reconstrução imperial.',
    },
  },
  {
    slug: 'ironhold',
    name: 'Ironhold',
    entityType: 'settlement',
    summary: 'Fortaleza meridional ligada à Hoste de Zothar; forças convocadas em 84 E.E. para retomar Stonehaven.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'PLACED',
    xNorm: 395,
    yNorm: 460,
    iconType: 'fortress',
    preSessionColor: 'azul',
    preSessionFactionSlug: 'hoste-de-zothar',
    preSessionLabel: 'Reinos do Sul / Hoste de Zothar',
  },
  {
    slug: 'blackthorn',
    name: 'Blackthorn',
    entityType: 'settlement',
    summary: 'Cidade ao sul onde os aventureiros iniciaram ligados à Guilda Raposa Solar de Erich Bluebone.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'PLACED',
    xNorm: 615,
    yNorm: 490,
    iconType: 'city',
    preSessionColor: 'azul',
    preSessionFactionSlug: 'hoste-de-zothar',
    preSessionLabel: 'Reinos do Sul / Hoste de Zothar',
  },
  {
    slug: 'cairus',
    name: 'Cairus',
    entityType: 'settlement',
    summary: 'Maior cidade-estado de Alberon; plutocracia governada pelo Pentáculo das cinco famílias industriais sob influência da Associação Twinford.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'PLACED',
    xNorm: 475,
    yNorm: 580,
    iconType: 'capital',
    preSessionColor: 'azul',
    preSessionFactionSlug: 'pentaculo-de-cairus',
    preSessionLabel: 'Reino / Cidade-estado do Sul (Pentáculo de Cairus)',
  },
  {
    slug: 'asudor',
    name: 'Asudor',
    entityType: 'settlement',
    summary: 'Reino do sul erguido sobre o local da antiga capital draconata onde o corpo de Zargarun permanece selado.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_HISTORIA_DRACONIANA,
    placementStatus: 'PLACED',
    xNorm: 335,
    yNorm: 650,
    iconType: 'city',
    preSessionColor: 'azul',
    preSessionFactionSlug: 'hoste-de-zothar',
    preSessionLabel: 'Reino de Asudor / Hoste de Zothar',
  },
  {
    slug: 'shahira',
    name: 'Shahira',
    entityType: 'settlement',
    summary: 'Cidade no Deserto de Val-Thur/Shahira ligada ao refúgio de tieflings e aos povos neutros do deserto.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_RACAS_DE_ALBERON,
    placementStatus: 'PLACED',
    xNorm: 135,
    yNorm: 130,
    iconType: 'city',
    preSessionColor: 'amarelo',
    preSessionFactionSlug: null,
    preSessionLabel: 'Povo do Deserto (Neutro na guerra)',
  },
  {
    slug: 'shaican',
    name: 'Shaican',
    entityType: 'settlement',
    summary: 'Assentamento ocidental no deserto entre os povos neutros.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_RACAS_DE_ALBERON,
    placementStatus: 'PLACED',
    xNorm: 55,
    yNorm: 210,
    iconType: 'city',
    preSessionColor: 'amarelo',
    preSessionFactionSlug: null,
    preSessionLabel: 'Povo do Deserto (Neutro na guerra)',
  },
  {
    slug: 'mapia',
    name: 'Mapia',
    entityType: 'settlement',
    summary: 'Cidade portuária na baía ocidental alinhada aos povos neutros do deserto.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_RACAS_DE_ALBERON,
    placementStatus: 'PLACED',
    xNorm: 190,
    yNorm: 315,
    iconType: 'port',
    preSessionColor: 'amarelo',
    preSessionFactionSlug: null,
    preSessionLabel: 'Povo do Deserto (Neutro na guerra)',
  },
  {
    slug: 'deserto-de-val-thur',
    name: 'Deserto de Val-Thur',
    entityType: 'region',
    summary: 'Vasta região desértica a noroeste habitada pelos tabaxis e povos neutros na guerra continental.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_RACAS_DE_ALBERON,
    placementStatus: 'PLACED',
    xNorm: 115,
    yNorm: 60,
    iconType: 'region',
    preSessionColor: 'amarelo',
    preSessionFactionSlug: null,
    preSessionLabel: 'Região neutra (Povo do Deserto)',
  },
  {
    slug: 'floresta-dos-perdidos',
    name: 'Floresta dos Perdidos',
    entityType: 'region',
    summary: 'Mata densa entre Nartiria, Vollodir e Pearis atravessada na caçada imperial a Gren Redsteam.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'PLACED',
    xNorm: 720,
    yNorm: 235,
    iconType: 'region',
    preSessionColor: 'neutro',
    preSessionFactionSlug: null,
    preSessionLabel: 'Região florestal contestada',
  },
  {
    slug: 'esmeralda-negra',
    name: 'Esmeralda Negra',
    entityType: 'region',
    summary: 'Floresta ao sul de Blackthorn onde vivem os elfos Talêm (Keanelis) e ocorreram confrontos com gnolls.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'PLACED',
    xNorm: 655,
    yNorm: 525,
    iconType: 'region',
    preSessionColor: 'neutro',
    preSessionFactionSlug: null,
    preSessionLabel: 'Território dos elfos Talêm',
  },

  // 5 UNPLACED locations (tray "Posicionar no Mapa")
  {
    slug: 'arkha-dum',
    name: 'Arkha-Dum',
    entityType: 'settlement',
    summary: 'Prisão onde Thaeldan, o Libertário, e Leoros permanecem detidos em 84 E.E.; localização exata ainda não definida no mapa.',
    canonStatus: 'INCERTO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'UNPLACED',
    xNorm: null,
    yNorm: null,
    iconType: 'fortress',
    preSessionColor: 'neutro',
    preSessionFactionSlug: null,
    preSessionLabel: 'Localização no mapa a definir',
  },
  {
    slug: 'sino-da-lua',
    name: 'Sino da Lua',
    entityType: 'settlement',
    summary: 'Localidade em Blackwood próxima à base rebelde da Folha de Prata; ponto exato no mapa ainda não fixado.',
    canonStatus: 'INCERTO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'UNPLACED',
    xNorm: null,
    yNorm: null,
    iconType: 'city',
    preSessionColor: 'azul',
    preSessionFactionSlug: 'folha-de-prata',
    preSessionLabel: 'Base próxima à Folha de Prata em Blackwood',
  },
  {
    slug: 'norgum',
    name: 'Norgüm',
    entityType: 'settlement',
    summary: 'Localidade citada no mapa 84 E.E. cuja posição cartográfica exata permanece a definir.',
    canonStatus: 'INCERTO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'UNPLACED',
    xNorm: null,
    yNorm: null,
    iconType: 'city',
    preSessionColor: 'neutro',
    preSessionFactionSlug: null,
    preSessionLabel: 'Localização no mapa a definir',
  },
  {
    slug: 'turnarus',
    name: 'Turnarus',
    entityType: 'settlement',
    summary: 'Assentamento de Blackwood já sob controle imperial na Sétima Sessão (84 E.E.); posição cartográfica exata a definir.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'UNPLACED',
    xNorm: null,
    yNorm: null,
    iconType: 'city',
    preSessionColor: 'azul',
    preSessionFactionSlug: 'hoste-de-zothar',
    preSessionLabel: 'Assentamento de Blackwood (pré-Sessão 7)',
    session7Override: {
      color: 'vermelho',
      factionSlug: 'imperio-talosiano',
      label: 'Ocupada pelo Império Talosiano (Sessão 7)',
      notes: 'Controlada pelo Império na frente de Blackwood em 84 E.E.',
    },
  },
  {
    slug: 'oatgrave',
    name: 'Oatgrave',
    entityType: 'settlement',
    summary: 'Assentamento de Blackwood já sob controle imperial na Sétima Sessão (84 E.E.); posição cartográfica exata a definir.',
    canonStatus: 'CONFIRMADO',
    primaryDocId: DOC_ALBERON_SESSOES,
    placementStatus: 'UNPLACED',
    xNorm: null,
    yNorm: null,
    iconType: 'city',
    preSessionColor: 'azul',
    preSessionFactionSlug: 'hoste-de-zothar',
    preSessionLabel: 'Assentamento de Blackwood (pré-Sessão 7)',
    session7Override: {
      color: 'vermelho',
      factionSlug: 'imperio-talosiano',
      label: 'Ocupada pelo Império Talosiano (Sessão 7)',
      notes: 'Controlada pelo Império na frente de Blackwood em 84 E.E.',
    },
  },
];

export interface SeedRelationSpec {
  fromSlug: string;
  toSlug: string;
  relationType: string;
  metadata: Record<string, unknown>;
  canonStatus: CanonStatus;
  isSecret?: boolean;
}

export const ALBERON_ENTITY_RELATIONS: SeedRelationSpec[] = [
  // Pentacle houses & alliances
  {
    fromSlug: 'casa-de-vern',
    toSlug: 'pentaculo-de-cairus',
    relationType: 'member_of',
    metadata: { seat: 1, sector: 'Manufatura de luxo e tecidos encantados' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'casa-daubigne',
    toSlug: 'pentaculo-de-cairus',
    relationType: 'member_of',
    metadata: { seat: 2, sector: 'Metalurgia e siderurgia pesada' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'casa-valcourt',
    toSlug: 'pentaculo-de-cairus',
    relationType: 'member_of',
    metadata: { seat: 3, sector: 'Geração de energia' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'casa-montclair',
    toSlug: 'pentaculo-de-cairus',
    relationType: 'member_of',
    metadata: { seat: 4, sector: 'Imprensa, propaganda e transportes' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'casa-rousseau',
    toSlug: 'pentaculo-de-cairus',
    relationType: 'member_of',
    metadata: { seat: 5, sector: 'Agricultura e alimentos' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'associacao-twinford',
    toSlug: 'pentaculo-de-cairus',
    relationType: 'influences',
    metadata: { note: 'Valerius Twinford exerce influência decisiva sobre as cinco casas.' },
    canonStatus: 'CONFIRMADO',
  },
  // Cross-house marriages (§14.2 / §14.8)
  {
    fromSlug: 'casa-de-vern',
    toSlug: 'casa-rousseau',
    relationType: 'marriage_alliance',
    metadata: { union: 'Ysabeau De Vern × Lucien Rousseau', descendants: ['Bastien', 'Nadine', 'Camille'] },
    canonStatus: 'CAMPANHA',
  },
  {
    fromSlug: 'casa-de-vern',
    toSlug: 'casa-montclair',
    relationType: 'marriage_alliance',
    metadata: { union: 'Remme De Vern × Flore Montclair', descendants: ['Léonie De Vern'] },
    canonStatus: 'CAMPANHA',
  },
  {
    fromSlug: 'casa-daubigne',
    toSlug: 'casa-valcourt',
    relationType: 'marriage_alliance',
    metadata: { union: "Gaspard D'Aubigne × Ariane Valcourt", descendants: ["Émeric D'Aubigne"] },
    canonStatus: 'CAMPANHA',
  },
  {
    fromSlug: 'casa-rousseau',
    toSlug: 'casa-montclair',
    relationType: 'marriage_alliance',
    metadata: { union: 'Nadine Rousseau × Corentin Montclair', descendants: ['Alix Montclair'] },
    canonStatus: 'CAMPANHA',
  },
  // Key character relations
  {
    fromSlug: 'valerius-twinford',
    toSlug: 'associacao-twinford',
    relationType: 'leads',
    metadata: {},
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'jean-luca-de-vern',
    toSlug: 'casa-de-vern',
    relationType: 'leads',
    metadata: { role: 'Patriarca' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'jean-luca-de-vern',
    toSlug: 'lisolett-de-vern',
    relationType: 'parent_of',
    metadata: { mother: 'Aveline' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'jean-luca-de-vern',
    toSlug: 'alfonse-de-vern',
    relationType: 'parent_of',
    metadata: { mother: 'Mireille Sorn' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'alfonse-de-vern',
    toSlug: 'lisolett-de-vern',
    relationType: 'half_sibling',
    metadata: { note: 'Capturou Lisolett a mando de Jean-Luca em 84 E.E.' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'lisolett-de-vern',
    toSlug: 'folha-de-prata',
    relationType: 'member_of',
    metadata: { alias: 'Lisolett Oatgrave' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'litch',
    toSlug: 'folha-de-prata',
    relationType: 'member_of',
    metadata: { magic: 'Necromancia e magia de sangue' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'folha-de-prata',
    toSlug: 'culto-de-plaxus',
    relationType: 'secret_alliance',
    metadata: { knownOnlyBy: ['Varis Liadon', 'Litch'], activeCultists: 3 },
    canonStatus: 'CONFIRMADO',
    isSecret: true,
  },
  {
    fromSlug: 'igreja-dos-nove-divinos',
    toSlug: 'ambicao-secreta-igreja-dos-nove',
    relationType: 'secret_agenda',
    metadata: { source: 'Esclarecimento do autor, 25/09/2026' },
    canonStatus: 'CONFIRMADO',
    isSecret: true,
  },
  {
    fromSlug: 'folha-de-prata',
    toSlug: 'alianca-secreta-folha-culto-plaxus',
    relationType: 'secret_alliance',
    metadata: { knownOnlyBy: ['Varis Liadon', 'Litch'], activeCultists: 3 },
    canonStatus: 'CONFIRMADO',
    isSecret: true,
  },
  {
    fromSlug: 'alianca-secreta-folha-culto-plaxus',
    toSlug: 'culto-de-plaxus',
    relationType: 'involves_faction',
    metadata: { activeCultists: 3 },
    canonStatus: 'CONFIRMADO',
    isSecret: true,
  },
  {
    fromSlug: 'litch',
    toSlug: 'alianca-secreta-folha-culto-plaxus',
    relationType: 'knows_secret',
    metadata: {},
    canonStatus: 'CONFIRMADO',
    isSecret: true,
  },
  // Regional & settlement containment links
  {
    fromSlug: 'turnarus',
    toSlug: 'blackwood',
    relationType: 'located_in',
    metadata: { note: 'Assentamento de Blackwood' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'oatgrave',
    toSlug: 'blackwood',
    relationType: 'located_in',
    metadata: { note: 'Assentamento de Blackwood' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'sino-da-lua',
    toSlug: 'blackwood',
    relationType: 'located_in',
    metadata: { note: 'Localidade em Blackwood próxima à base da Folha de Prata' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'shahira',
    toSlug: 'deserto-de-val-thur',
    relationType: 'located_in',
    metadata: { note: 'Cidade no Deserto de Val-Thur' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'shaican',
    toSlug: 'deserto-de-val-thur',
    relationType: 'located_in',
    metadata: { note: 'Assentamento ocidental no Deserto de Val-Thur' },
    canonStatus: 'CONFIRMADO',
  },
  {
    fromSlug: 'pentaculo-de-cairus',
    toSlug: 'cairus',
    relationType: 'governs',
    metadata: { note: 'Governo formal da cidade-estado de Cairus' },
    canonStatus: 'CONFIRMADO',
  },
];

export interface SeedTimelineEventSpec {
  key: string;
  eraKey: 'ei' | 'ea' | 'efa' | 'ep' | 'ee';
  year: number | null;
  monthIndex: number | null;
  day: number | null;
  sequenceOrder: number;
  datePrecision: 'FULL' | 'CIVIL' | 'YEAR_ONLY' | 'ERA_ONLY' | 'UNDATED';
  dateDisplay: string;
  title: string;
  description: string;
  canonStatus: CanonStatus;
  isSecret?: boolean;
  linkedEntitySlugs: string[];
  sourceRef: string;
}

export const ALBERON_TIMELINE_EVENTS: SeedTimelineEventSpec[] = [
  {
    key: 'evt-dragoes-plaxus',
    eraKey: 'ei',
    year: null,
    monthIndex: null,
    day: null,
    sequenceOrder: 0,
    datePrecision: 'UNDATED',
    dateDisplay: 'Era dos Dragões (Sem data)',
    title: 'Nascimento de Plaxus e Criação do Cosmos',
    description:
      'No vazio absoluto surge Plaxus, o primeiro dragão. Yvrig, Zyrath, Aqualis, Venthyr e Nyxar dão forma às estrelas, mundos e ciclos; surgem os Elaris.',
    canonStatus: 'CONFIRMADO',
    linkedEntitySlugs: ['culto-de-plaxus'],
    sourceRef: 'A História Draconiana, pp. 1-3',
  },
  {
    key: 'evt-dragoes-eclipse',
    eraKey: 'ei',
    year: null,
    monthIndex: null,
    day: null,
    sequenceOrder: 1,
    datePrecision: 'UNDATED',
    dateDisplay: 'Era dos Dragões (Sem data)',
    title: 'Canto do Eclipse e Grande Guerra Draconiana',
    description:
      'Nyxar seduz Chronys, Lythra e Arkanum. Plaxus sacrifica sua essência para selar a linhagem dracônica no Éter; os Elaris tornam-se Dracovitae e firmam depois o Pacto do Crepúsculo.',
    canonStatus: 'CONFIRMADO',
    linkedEntitySlugs: [],
    sourceRef: 'A História Draconiana, pp. 4-5',
  },
  {
    key: 'evt-gariano-ei',
    eraKey: 'ei',
    year: 1,
    monthIndex: null,
    day: null,
    sequenceOrder: 0,
    datePrecision: 'YEAR_ONLY',
    dateDisplay: '1 E.I.',
    title: 'Criação do Calendário Gariano em Ishvalda',
    description:
      'Garius Metmor, professor, mago e astrônomo de Ishvalda, consolida o calendário de doze meses de trinta dias e cinco Dias da Concordância com correção de Metmor.',
    canonStatus: 'CONFIRMADO',
    linkedEntitySlugs: ['nova-ishvalda'],
    sourceRef: 'As Eras Futuras / Linha do Tempo §4.1',
  },
  {
    key: 'evt-coroacao-tylor',
    eraKey: 'ep',
    year: 1,
    monthIndex: null,
    day: null,
    sequenceOrder: 0,
    datePrecision: 'YEAR_ONLY',
    dateDisplay: '1 E.P.',
    title: 'Coroação de Tylor Lavellan em Nartiria',
    description:
      'Após sobreviver à Guerra de Sangue e à queda do Culto de Plaxus, Tylor Lavellan é coroado rei de Nartiria, inaugurando os dezesseis anos da Era da Paz.',
    canonStatus: 'CONFIRMADO',
    linkedEntitySlugs: ['nartiria'],
    sourceRef: 'O Império Talosiano, p. 1',
  },
  {
    key: 'evt-golpe-talos',
    eraKey: 'ee',
    year: 1,
    monthIndex: null,
    day: null,
    sequenceOrder: 0,
    datePrecision: 'YEAR_ONLY',
    dateDisplay: '1 E.E.',
    title: 'Golpe de Talos e Fundação do Império Talosiano',
    description:
      'Talos executa o golpe de Estado contra Tylor Lavellan, funda o Império Talosiano em Nartiria, liberta draconatos no território e inicia a Era dos Espinhos.',
    canonStatus: 'CONFIRMADO',
    linkedEntitySlugs: ['imperio-talosiano', 'nartiria'],
    sourceRef: 'O Império Talosiano, pp. 1-2',
  },
  {
    key: 'evt-morte-qiseris',
    eraKey: 'ee',
    year: 23,
    monthIndex: 6,
    day: 14,
    sequenceOrder: 0,
    datePrecision: 'FULL',
    dateDisplay: '14/06/23 E.E.',
    title: 'Morte de Qiseris Delzira',
    description:
      'Qiseris Delzira, líder dos Rapinantes após romper com a espionagem imperial em função de Porto Tempestade, é capturada e executada em Ofício, 14 de Ceifa de 23 E.E.',
    canonStatus: 'CONFIRMADO',
    linkedEntitySlugs: ['imperio-talosiano', 'porto-tempestade'],
    sourceRef: 'O Império Talosiano, p. 4 (14/06/23 E.E.)',
  },
  {
    key: 'evt-84ee-antes',
    eraKey: 'ee',
    year: 84,
    monthIndex: null,
    day: null,
    sequenceOrder: 0,
    datePrecision: 'YEAR_ONLY',
    dateDisplay: 'Antes de 84 E.E.',
    title: 'Antes de 84 E.E. (Pré-Sessão 1)',
    description:
      'Situação política continental imediatamente antes da queda de Stonehaven: o Império Talosiano domina o norte/centro enquanto Stonehaven e Blackwood integram os reinos do sul.',
    canonStatus: 'CONFIRMADO',
    linkedEntitySlugs: ['stonehaven', 'blackwood', 'imperio-talosiano'],
    sourceRef: 'ALBERON (SESSÕES), p. 1',
  },
  {
    key: 'evt-84ee-sessao-1',
    eraKey: 'ee',
    year: 84,
    monthIndex: null,
    day: null,
    sequenceOrder: 1,
    datePrecision: 'YEAR_ONLY',
    dateDisplay: '84 E.E. - Sessão 1',
    title: '84 E.E. - Sessão 1: Queda de Stonehaven',
    description:
      'O Império derrota Stonehaven; Reven Nursk manda decapitar o rei vencido e declara o início da ofensiva imperial sobre o sul.',
    canonStatus: 'CONFIRMADO',
    linkedEntitySlugs: ['stonehaven', 'imperio-talosiano', 'hoste-de-zothar'],
    sourceRef: 'ALBERON (SESSÕES), p. 1',
  },
  {
    key: 'evt-84ee-sessao-7',
    eraKey: 'ee',
    year: 84,
    monthIndex: null,
    day: null,
    sequenceOrder: 7,
    datePrecision: 'YEAR_ONLY',
    dateDisplay: '84 E.E. - Sessão 7',
    title: '84 E.E. - Sessão 7: Crise de Blackwood (Turnarus e Oatgrave)',
    description:
      'Cerca de três meses após a queda de Stonehaven, Turnarus e Oatgrave caem sob controle imperial enquanto a Hoste de Zothar se mobiliza e Alfonse leva Lisolett a Cairus.',
    canonStatus: 'CONFIRMADO',
    linkedEntitySlugs: ['blackwood', 'turnarus', 'oatgrave', 'cairus', 'lisolett-de-vern'],
    sourceRef: 'ALBERON (SESSÕES), pp. 13-15; Linha do Tempo §8.4',
  },
];
