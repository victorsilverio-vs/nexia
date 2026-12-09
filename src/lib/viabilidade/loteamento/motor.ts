/**
 * Motor de viabilidade de loteamento — port fiel de `referencia/prototipo-viabilidade-loteamento.html`
 * (réplica da planilha EVF-LOT do Ecossistema VS, v2 de dez/2026: aprovação, INCC, tabela corrigida, juros por plano e gestão financeira). Horizonte de 300 meses, 27 cenários (venda × custo × preço).
 * NÃO altere a lógica sem atualizar o protótipo: tests/viabilidade/loteamento-motor.test.ts compara os dois.
 */

export const H = 300;

export const REF = {
  veg: { "Sem vegetação": 0, Capim: 0.4, "Mata rasteira": 0.8, "Mata fechada": 4.5 },
  topo: { Plana: 0.05, Ondulada: 0.15, Acidentada: 0.35 },
  chuva: { Baixa: 0.35, Média: 0.5, Alta: 0.75 },
  guia: { "Guia e sarjeta": 110, "Guia simples": 60, "Sem guia": 0 },
  pav: {
    "CBUQ (asfalto)": 150,
    "TSD (tratamento superficial)": 95,
    "Intertravado (paver)": 125,
    "Bloquete sextavado": 95,
    Paralelepípedo: 105,
    Concreto: 175,
    "Revestimento primário (cascalho)": 18,
  },
  elet: { Aérea: 320, Subterrânea: 1250 },
  fech: { "Muro de alvenaria": 450, Gradil: 380, Alambrado: 120 },
  LOC: 180,
  CAN: 40000,
  TER: 18,
  ATE: 45,
  GAL: 480,
  BLB: 3800,
  PVD: 4500,
  DIS: 35000,
  ESG: 160,
  LIE: 650,
  PVE: 3500,
  ETE: 4500,
  ELE: 450000,
  EXE: 220,
  AGU: 85,
  LIA: 450,
  POC: 280000,
  RES: 1.8,
  EXA: 120,
  SIN: 4,
  CAL: 75,
  EXT_EL: 220,
  PRA: 60000,
  PAR: 45000,
  QUA: 90000,
  JAR: 35,
  ARV: 180,
  POR: 4500,
  CLU: 3500,
  PIS: 180000,
  ACE: 120000,
  PURB: 1.2,
  PCOM: 1.5,
  PAMB: 0.6,
  PTOP: 0.3,
  PSON: 15000,
  PTAX: 0.3,
  PREG: 20000,
  PMAT: 150,
  PSPE: 8000,
  PJUR: 60000,
} as const;

export const GROUPS = ["PREL", "TERRA", "DREN", "ESG", "AGUA", "GUIA", "PAV", "ELET", "PAIS", "COND", "INDIR"] as const;
export type Grupo = (typeof GROUPS)[number];
export const GROUP_NAMES: Record<Grupo, string> = {
  PREL: "Serviços preliminares",
  TERRA: "Limpeza e terraplenagem",
  DREN: "Drenagem pluvial",
  ESG: "Esgoto sanitário",
  AGUA: "Abastecimento de água",
  GUIA: "Meio-fio e sarjeta",
  PAV: "Pavimentação, sinalização e calçadas",
  ELET: "Energia e iluminação pública",
  PAIS: "Áreas de lazer e paisagismo",
  COND: "Fechamento e áreas do condomínio",
  INDIR: "Administração de obra e contingência",
};

export const OPCOES = {
  cenVenda: ["Lento", "Base", "Rápido"],
  cenCusto: ["Base", "Otimista", "Pessimista"],
  cenPreco: ["Base", "Otimista", "Pessimista"],
  tipologia: ["Loteamento aberto", "Condomínio de lotes"],
  sistema: ["Progressiva", "Price", "SAC"],
  terrModalidade: ["Permuta financeira", "Permuta física", "Compra"],
  integraliza: ["Não", "Sim"],
  diferirTerr: ["Sim", "Não"],
  cessao: ["Não", "Sim"],
  metodo: ["Detalhado", "Paramétrico"],
  pavimento: Object.keys(REF.pav) as (keyof typeof REF.pav)[],
  guia: Object.keys(REF.guia) as (keyof typeof REF.guia)[],
  calcadas: ["Não", "Sim"],
  eletrica: ["Aérea", "Subterrânea"],
  esgoto: ["Rede pública", "ETE própria", "Fossa / biodigestor (comprador)"],
  agua: ["Concessionária", "Poço próprio"],
  chuva: ["Baixa", "Média", "Alta"],
  topografia: ["Plana", "Ondulada", "Acidentada"],
  vegetacao: Object.keys(REF.veg) as (keyof typeof REF.veg)[],
  fechamento: ["Muro de alvenaria", "Gradil", "Alambrado"],
} as const;
type Opcao<K extends keyof typeof OPCOES> = (typeof OPCOES)[K][number];
export type CampoOpcao = keyof typeof OPCOES;

export type LinhaLote = { nome: string; etapa: number; qtd: number; area: number; agio: number };
export type Plano = {
  nome: string;
  pct: number;
  entrada: number;
  n: number;
  desconto?: number;
  /** Juros próprios do plano (taxa mensal); ausente = juros geral. */
  juros?: number;
};

/** Premissas do loteamento (mesmas chaves do protótipo). Percentuais como fração (0,08 = 8%). */
export type EstudoLoteamento = {
  nome: string;
  local: string;
  cenVenda: Opcao<"cenVenda">;
  cenCusto: Opcao<"cenCusto">;
  cenPreco: Opcao<"cenPreco">;
  tipologia: Opcao<"tipologia">;
  mesesAteObra: number;
  durObra: number;
  etapas: number;
  intervalo: number;
  mesesTVO: number;
  durLento: number;
  durBase: number;
  durRapido: number;
  pctLanc: number;
  sistema: Opcao<"sistema">;
  juros: number;
  ipca: number;
  inad: number;
  planos: Plano[];
  comLotes: number;
  comDinheiro: number;
  impostos: number;
  cobranca: number;
  mkt: number;
  pctMktLanc: number;
  taxaAdm: number;
  manutencao: number;
  terrModalidade: Opcao<"terrModalidade">;
  terrFinPct: number;
  terrFisPct: number;
  compraValor: number;
  itbi: number;
  avaliacao: number;
  integraliza: Opcao<"integraliza">;
  comissaoTerreno: number;
  diferirTerr: Opcao<"diferirTerr">;
  caucao: number;
  mesesLibCaucao: number;
  invLotes: number;
  invDesc: number;
  aporteIncorpPre: number;
  /** v2: meses de aprovação antes do lançamento, INCC da obra, correção da tabela, ágios das etapas 2 e 3, gestão financeira. */
  aprovMeses: number;
  incc: number;
  ptab: number;
  agioE2: number;
  agioE3: number;
  gestao: number;
  scpJuros: number;
  scpCarencia: number;
  scpLimite: number;
  cessao: Opcao<"cessao">;
  cessaoMes: number;
  cessaoPct: number;
  cessaoTaxa: number;
  varPreco: number;
  custoOtim: number;
  custoPess: number;
  tma: number;
  gleba: number;
  app: number;
  faixas: number;
  remanescente: number;
  pInst: number;
  pVerde: number;
  pViario: number;
  viarioProj: number;
  comuns: number;
  minPub: number;
  largVia: number;
  largCalc: number;
  perimetro: number;
  frente: number;
  fundo: number;
  fatorForma: number;
  precoLento: number;
  precoBase: number;
  precoRapido: number;
  lotes: LinhaLote[];
  metodo: Opcao<"metodo">;
  custoParam: number;
  fatorRegional: number;
  pavimento: Opcao<"pavimento">;
  guia: Opcao<"guia">;
  calcadas: Opcao<"calcadas">;
  eletrica: Opcao<"eletrica">;
  extMT: number;
  esgoto: Opcao<"esgoto">;
  elevatorias: number;
  extEsgoto: number;
  agua: Opcao<"agua">;
  reservatorio: number;
  extAgua: number;
  chuva: Opcao<"chuva">;
  dissipadores: number;
  topografia: Opcao<"topografia">;
  vegetacao: Opcao<"vegetacao">;
  pctVeg: number;
  aterro: number;
  pracas: number;
  parquinhos: number;
  quadras: number;
  jardins: number;
  arvores: number;
  fechamento: Opcao<"fechamento">;
  portaria: number;
  clube: number;
  piscinas: number;
  pAdmObra: number;
  pContingencia: number;
  precoInf: Record<string, number>;
  qtdInf: Record<string, number>;
  curvaObra: Record<Grupo, [number, number]>;
  infraE1: number;
  infraE2: number;
  infraE3: number;
};

/** Estudo em branco (ESTIVA do protótipo): percentuais com os valores de referência do modelo. */
export function vazio(): EstudoLoteamento {
  return {
    nome: "",
    local: "",
    cenVenda: "Base",
    cenCusto: "Base",
    cenPreco: "Base",
    tipologia: "Loteamento aberto",
    mesesAteObra: 3,
    durObra: 24,
    etapas: 1,
    intervalo: 18,
    mesesTVO: 6,
    durLento: 36,
    durBase: 18,
    durRapido: 9,
    pctLanc: 0.4,
    sistema: "Progressiva",
    juros: 0.08,
    ipca: 0.045,
    inad: 0.03,
    planos: [
      { nome: "À vista", pct: 0, entrada: 1, n: 0, desconto: 0.1 },
      { nome: "Plano A", pct: 0, entrada: 0.1, n: 60 },
      { nome: "Plano B", pct: 1, entrada: 0.1, n: 120 },
      { nome: "Plano C", pct: 0, entrada: 0.1, n: 180 },
    ],
    comLotes: 0.02,
    comDinheiro: 0,
    impostos: 0.0673,
    cobranca: 0.01,
    mkt: 0.03,
    pctMktLanc: 0.6,
    taxaAdm: 0.02,
    manutencao: 0.02,
    terrModalidade: "Permuta financeira",
    terrFinPct: 0.4,
    terrFisPct: 0.35,
    compraValor: 0,
    itbi: 0.03,
    avaliacao: 0,
    integraliza: "Não",
    comissaoTerreno: 0,
    diferirTerr: "Não",
    caucao: 0,
    mesesLibCaucao: 12,
    invLotes: 0,
    invDesc: 0.25,
    aporteIncorpPre: 1,
    aprovMeses: 0,
    incc: 0,
    ptab: 0,
    agioE2: 0,
    agioE3: 0,
    gestao: 0,
    scpJuros: 0.02,
    scpCarencia: 24,
    scpLimite: 1500000,
    cessao: "Não",
    cessaoMes: 27,
    cessaoPct: 0.5,
    cessaoTaxa: 0.15,
    varPreco: 0.05,
    custoOtim: -0.05,
    custoPess: 0.07,
    tma: 0.18,
    gleba: 0,
    app: 0,
    faixas: 0,
    remanescente: 0,
    pInst: 0.08,
    pVerde: 0.07,
    pViario: 0.2,
    viarioProj: 0,
    comuns: 0,
    minPub: 0.35,
    largVia: 14,
    largCalc: 2.5,
    perimetro: 0,
    frente: 10,
    fundo: 25,
    fatorForma: 0.97,
    precoLento: 0,
    precoBase: 0,
    precoRapido: 0,
    lotes: [{ nome: "Lote padrão", etapa: 1, qtd: 0, area: 250, agio: 0 }],
    metodo: "Detalhado",
    custoParam: 85,
    fatorRegional: 1,
    pavimento: "CBUQ (asfalto)",
    guia: "Guia e sarjeta",
    calcadas: "Não",
    eletrica: "Aérea",
    extMT: 0,
    esgoto: "Rede pública",
    elevatorias: 0,
    extEsgoto: 0,
    agua: "Concessionária",
    reservatorio: 0,
    extAgua: 0,
    chuva: "Média",
    dissipadores: 1,
    topografia: "Ondulada",
    vegetacao: "Mata rasteira",
    pctVeg: 0.5,
    aterro: 0,
    pracas: 1,
    parquinhos: 1,
    quadras: 0,
    jardins: 500,
    arvores: 0,
    fechamento: "Muro de alvenaria",
    portaria: 40,
    clube: 300,
    piscinas: 1,
    pAdmObra: 0.08,
    pContingencia: 0.05,
    precoInf: {},
    qtdInf: {},
    curvaObra: {
      PREL: [0, 0.1],
      TERRA: [0, 0.35],
      DREN: [0.2, 0.6],
      ESG: [0.25, 0.65],
      AGUA: [0.3, 0.7],
      GUIA: [0.5, 0.8],
      PAV: [0.65, 0.95],
      ELET: [0.55, 0.95],
      PAIS: [0.75, 1],
      COND: [0.4, 1],
      INDIR: [0, 1],
    },
    infraE1: 1,
    infraE2: 0,
    infraE3: 0,
  };
}

const num = (v: unknown): number => (typeof v === "number" && isFinite(v) ? v : 0);
const pick = (ov: Record<string, number> | undefined, k: string, auto: number) =>
  ov && ov[k] != null && (ov[k] as unknown) !== "" && isFinite(ov[k]) ? Number(ov[k]) : auto;

export function areas(P: EstudoLoteamento) {
  const gleba = num(P.gleba);
  const loteavel = gleba - num(P.app) - num(P.faixas) - num(P.remanescente);
  const inst = num(P.pInst) * loteavel;
  const verde = num(P.pVerde) * loteavel;
  const viarioEst = num(P.pViario) * loteavel;
  const viario = num(P.viarioProj) > 0 ? num(P.viarioProj) : viarioEst;
  const comuns = num(P.comuns);
  const lotes = loteavel - inst - verde - viario - comuns;
  const pctPub = loteavel ? (inst + verde + viario + comuns) / loteavel : 0;
  const pubOK = pctPub >= num(P.minPub);
  const ext = P.largVia ? viario / P.largVia : 0;
  const pav = ext * (num(P.largVia) - 2 * num(P.largCalc));
  const calc = ext * 2 * num(P.largCalc);
  const perim = num(P.perimetro) > 0 ? P.perimetro : 4 * Math.sqrt(gleba) * 1.15;
  const lotePadrao = num(P.frente) * num(P.fundo);
  const lotesGeo = lotePadrao ? Math.floor((lotes * num(P.fatorForma)) / lotePadrao) : 0;
  return {
    gleba,
    loteavel,
    inst,
    verde,
    viarioEst,
    viario,
    comuns,
    lotes,
    pctPub,
    pubOK,
    ext,
    pav,
    calc,
    perim,
    lotePadrao,
    lotesGeo,
  };
}
export type Areas = ReturnType<typeof areas>;

type Etapa = { C: number; D: number; E: number; F: number; G: number };

function tabela(P: Preparado, mult: number) {
  const rows = (P.lotes || []).filter((r) => num(r.qtd) > 0);
  const linhas: (LinhaLote & { preco: number; valor: number; total: number; area_t: number; eq: number })[] = [];
  const etapas: Etapa[] = [];
  let C21 = 0;
  let H21 = 0;
  let I21 = 0;
  let J21 = 0;
  for (const r of rows) {
    const F = mult * (1 + num(r.agio));
    const G = num(r.area) * F;
    const o = {
      ...r,
      preco: F,
      valor: G,
      total: num(r.qtd) * G,
      area_t: num(r.qtd) * num(r.area),
      eq: num(r.qtd) * num(r.area) * (1 + num(r.agio)),
    };
    linhas.push(o);
    C21 += num(r.qtd);
    H21 += o.total;
    I21 += o.area_t;
    J21 += o.eq;
  }
  const red = 1 - num(P.terrFisPct_eff) - num(P.comLotes);
  let G28 = 0;
  for (let e = 1; e <= 3; e++) {
    const er = linhas.filter((r) => Number(r.etapa) === e);
    const C = er.reduce((s, r) => s + num(r.qtd), 0);
    const D = er.reduce((s, r) => s + r.area_t, 0);
    const E = er.reduce((s, r) => s + r.eq, 0);
    etapas.push({ C, D, E, F: 0, G: 0 });
  }
  const E25 = etapas[0].E;
  const C25 = etapas[0].C;
  const E30 = C25 === 0 ? 0 : (num(P.invLotes) * E25) / C25;
  for (let e = 0; e < 3; e++) {
    const et = etapas[e];
    et.F = et.C * red - (e === 0 ? num(P.invLotes) : 0);
    et.G = et.E * red - (e === 0 ? E30 : 0);
    G28 += et.G;
  }
  const F28 = etapas.reduce((s, e) => s + e.F, 0);
  const E31 = G28 + E30;
  const E34 = etapas.reduce((s, e) => s + e.E, 0) * num(P.terrFisPct_eff);
  return { rows: linhas, etapas, C21, H21, I21, J21, E30, F28, G28, E31, E34 };
}
export type Tabela = ReturnType<typeof tabela>;

export type ItemOrcamento = {
  g: Grupo;
  code: string;
  nome: string;
  un: string;
  qAuto: number;
  q: number;
  pRef: number;
  p: number;
  total: number;
};
export type ItemPreObra = {
  cat: string;
  code: string;
  nome: string;
  un: string;
  qAuto: number;
  q: number;
  pRef: number;
  p: number;
  total: number;
};

function orcamento(P: Preparado, A: Areas, lotesTot: number) {
  const fr = num(P.fatorRegional) || 1;
  const ov = P.precoInf || {};
  const qv = P.qtdInf || {};
  const items: ItemOrcamento[] = [];
  const add = (g: Grupo, code: string, nome: string, un: string, qAuto: number, pRef: number) => {
    const q = pick(qv, code, qAuto);
    const pr = pick(ov, code, pRef * fr);
    items.push({ g, code, nome, un, qAuto, q, pRef, p: pr, total: q * pr });
  };
  const esgFossa = P.esgoto === "Fossa / biodigestor (comprador)";
  const cond = P.tipologia === "Condomínio de lotes";
  const ref = <T extends Record<string, number>>(tab: T, k: string) => (tab as Record<string, number>)[k] || 0;
  add("PREL", "LOC", "Locação e marcação de lotes e quadras", "lote", lotesTot, REF.LOC);
  add("PREL", "CAN", "Canteiro, mobilização e placas", "vb", 1, REF.CAN);
  add("TERRA", "VEG", "Limpeza / supressão de vegetação", "m²", A.loteavel * num(P.pctVeg), ref(REF.veg, P.vegetacao));
  add("TERRA", "TER", "Terraplenagem — corte e aterro compensado", "m³", A.loteavel * ref(REF.topo, P.topografia), REF.TER);
  add("TERRA", "ATE", "Aterro importado", "m³", num(P.aterro), REF.ATE);
  const gal = A.ext * ref(REF.chuva, P.chuva);
  add("DREN", "GAL", "Galeria de águas pluviais", "ml", gal, REF.GAL);
  const galQ = pick(qv, "GAL", gal);
  add("DREN", "BLB", "Bocas de lobo", "un", Math.ceil(galQ / 30 - 1e-9), REF.BLB);
  add("DREN", "PVD", "Poços de visita de drenagem", "un", Math.ceil(galQ / 60 - 1e-9), REF.PVD);
  add("DREN", "DIS", "Dissipadores de energia", "un", num(P.dissipadores), REF.DIS);
  const esg = esgFossa ? 0 : A.ext;
  add("ESG", "ESG", "Rede coletora de esgoto", "ml", esg, REF.ESG);
  add("ESG", "LIE", "Ligações prediais de esgoto", "un", esgFossa ? 0 : lotesTot, REF.LIE);
  add("ESG", "PVE", "Poços de visita de esgoto", "un", Math.ceil(pick(qv, "ESG", esg) / 80 - 1e-9), REF.PVE);
  add("ESG", "ETE", "Estação de tratamento de esgoto (por lote)", "lote", P.esgoto === "ETE própria" ? lotesTot : 0, REF.ETE);
  add("ESG", "ELE", "Estações elevatórias de esgoto", "un", num(P.elevatorias), REF.ELE);
  add("ESG", "EXE", "Extensão de rede de esgoto externa", "ml", num(P.extEsgoto), REF.EXE);
  add("AGUA", "AGU", "Rede de distribuição de água", "ml", A.ext, REF.AGU);
  add("AGUA", "LIA", "Ligações prediais de água", "un", lotesTot, REF.LIA);
  add("AGUA", "POC", "Poço tubular com tratamento", "un", P.agua === "Poço próprio" ? 1 : 0, REF.POC);
  add("AGUA", "RES", "Reservatório", "litro", num(P.reservatorio), REF.RES);
  add("AGUA", "EXA", "Extensão de rede de água externa", "ml", num(P.extAgua), REF.EXA);
  add("GUIA", "GUI", "Meio-fio e sarjeta (dois lados)", "ml", 2 * A.ext, ref(REF.guia, P.guia));
  add("PAV", "PAV", "Pavimentação da caixa de rolamento", "m²", A.pav, ref(REF.pav, P.pavimento));
  add("PAV", "SIN", "Sinalização viária", "m²", A.pav, REF.SIN);
  add("PAV", "CAL", "Calçadas", "m²", P.calcadas === "Sim" ? A.calc : 0, REF.CAL);
  add("ELET", "ELT", "Rede elétrica e iluminação pública", "ml", A.ext, ref(REF.elet, P.eletrica));
  add("ELET", "EXT_EL", "Extensão de rede de média tensão externa", "ml", num(P.extMT), REF.EXT_EL);
  add("PAIS", "PRA", "Praças", "un", num(P.pracas), REF.PRA);
  add("PAIS", "PAR", "Parquinhos / playgrounds", "un", num(P.parquinhos), REF.PAR);
  add("PAIS", "QUA", "Quadras esportivas", "un", num(P.quadras), REF.QUA);
  add("PAIS", "JAR", "Jardins e paisagismo", "m²", num(P.jardins), REF.JAR);
  add("PAIS", "ARV", "Arborização viária", "un", num(P.arvores) > 0 ? num(P.arvores) : lotesTot, REF.ARV);
  add("COND", "FEC", "Fechamento perimetral", "ml", cond ? A.perim : 0, ref(REF.fech, P.fechamento));
  add("COND", "POR", "Portaria / guarita", "m²", cond ? num(P.portaria) : 0, REF.POR);
  add("COND", "CLU", "Clube / edificações de lazer", "m²", cond ? num(P.clube) : 0, REF.CLU);
  add("COND", "PIS", "Piscinas", "un", cond ? num(P.piscinas) : 0, REF.PIS);
  add("COND", "ACE", "Controle de acesso e CFTV", "vb", cond ? 1 : 0, REF.ACE);
  const direto = items.reduce((s, i) => s + i.total, 0);
  const adm = direto * num(P.pAdmObra);
  const cont = direto * num(P.pContingencia);
  const detalhado = direto + adm + cont;
  const parametrico = num(P.custoParam) * A.loteavel * fr;
  const adotado = P.metodo === "Paramétrico" ? parametrico : detalhado;
  const groups = {} as Record<Grupo, number>;
  for (const g of GROUPS) groups[g] = 0;
  for (const i of items) groups[i.g] += i.total;
  groups.INDIR = adm + cont;
  const gAdj = {} as Record<Grupo, number>;
  for (const g of GROUPS) gAdj[g] = detalhado ? (groups[g] / detalhado) * adotado : 0;
  // pré-obra
  const pre: ItemPreObra[] = [];
  const addP = (cat: string, code: string, nome: string, un: string, qAuto: number, pRef: number) => {
    const q = pick(qv, code, qAuto);
    const pr = pick(ov, code, pRef);
    pre.push({ cat, code, nome, un, qAuto, q, pRef, p: pr, total: q * pr });
  };
  addP("Projetos e estudos", "PURB", "Projeto urbanístico", "m²", A.loteavel, REF.PURB);
  addP(
    "Projetos e estudos",
    "PCOM",
    "Projetos complementares (água, esgoto, drenagem, pavimentação, elétrica)",
    "m²",
    A.loteavel,
    REF.PCOM,
  );
  addP("Projetos e estudos", "PAMB", "Estudos e licenciamento ambiental", "m²", A.gleba, REF.PAMB);
  addP("Projetos e estudos", "PTOP", "Levantamento planialtimétrico e georreferenciamento", "m²", A.gleba, REF.PTOP);
  addP("Projetos e estudos", "PSON", "Sondagens e estudos geotécnicos", "vb", 1, REF.PSON);
  addP("Taxas e registro", "PTAX", "Taxas de aprovação municipal", "m²", A.gleba, REF.PTAX);
  addP("Taxas e registro", "PREG", "Registro do loteamento em cartório", "vb", 1, REF.PREG);
  addP("Taxas e registro", "PMAT", "Abertura de matrículas", "lote", lotesTot, REF.PMAT);
  addP("Taxas e registro", "PSPE", "Constituição de SPE e contabilidade inicial", "vb", 1, REF.PSPE);
  addP("Assessoria jurídica", "PJUR", "Assessoria jurídica", "vb", 1, REF.PJUR);
  return {
    items,
    direto,
    adm,
    cont,
    detalhado,
    parametrico,
    adotado,
    groups: gAdj,
    pre,
    preTotal: pre.reduce((s, i) => s + i.total, 0),
  };
}
export type Orcamento = ReturnType<typeof orcamento>;

function planos(P: EstudoLoteamento) {
  const jmG = Math.pow(1 + num(P.juros), 1 / 12) - 1;
  return (P.planos || []).map((pl) => {
    const proprio = pl.juros != null && isFinite(pl.juros);
    const jm = proprio ? Number(pl.juros) : jmG;
    const jy = proprio ? Math.pow(1 + jm, 12) - 1 : num(P.juros);
    const n = num(pl.n);
    const sist = P.sistema;
    let a = 0;
    let b = 0;
    if (n > 0) {
      if (sist === "Price") a = jm === 0 ? 1 / n : jm / (1 - Math.pow(1 + jm, -n));
      else if (sist === "SAC") {
        a = 1 / n + jm;
        b = jm / n;
      } else a = 1 / n;
    }
    const fator = sist === "Progressiva" ? (1 + num(P.ipca)) * (1 + jy) : 1 + num(P.ipca);
    return { ...pl, a, b, fator };
  });
}

function curvaVenda(P: EstudoLoteamento, s: number) {
  const D = [P.durLento, P.durBase, P.durRapido][s];
  const L = num(P.pctLanc);
  const w: number[] = [];
  for (let a = 1; a <= 60; a++) {
    let v = 0;
    if (a <= D)
      v =
        s === 0
          ? Math.pow(a, 1.5) * Math.pow(D - a + 1, 0.6)
          : s === 1
            ? a * (D - a + 1)
            : Math.pow(a, 0.6) * Math.pow(D - a + 1, 1.5);
    w.push(v);
  }
  const sw = w.reduce((x, y) => x + y, 0);
  const pct = w.map((v, i) => (sw === 0 ? 0 : (i === 0 ? L : 0) + ((1 - L) * v) / sw));
  const cum: number[] = [];
  let c = 0;
  for (const p of pct) {
    c += p;
    cum.push(c);
  }
  return { pct, cum };
}

function obraCurve(P: EstudoLoteamento, og: Record<Grupo, number>) {
  const n = num(P.durObra);
  const out = [0];
  const tot = GROUPS.reduce((s, g) => s + og[g], 0);
  for (let m = 1; m <= 60; m++) {
    let v = 0;
    if (m <= n)
      for (const g of GROUPS) {
        const c = (P.curvaObra || ({} as Record<Grupo, [number, number]>))[g] || [0, 1];
        const ini = c[0];
        const fim = c[1];
        if (fim <= ini || !tot) continue;
        v += ((og[g] / tot) * Math.max(0, Math.min(m / n, fim) - Math.max((m - 1) / n, ini))) / (fim - ini);
      }
    out.push(v);
  }
  return out;
}

export function irr(cf: number[]): number | null {
  const f = (r: number) => {
    let s = 0;
    let d = 1;
    for (let i = 0; i < cf.length; i++) {
      s += cf[i] / d;
      d *= 1 + r;
    }
    return s;
  };
  let lo = -0.99;
  let hi = 1;
  let flo = f(lo);
  let fhi = f(hi);
  if (!cf.some((v) => v < 0) || !cf.some((v) => v > 0)) return null;
  let k = 0;
  while (flo * fhi > 0 && k < 60) {
    hi *= 2;
    fhi = f(hi);
    k++;
  }
  if (flo * fhi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const m = (lo + hi) / 2;
    const fm = f(m);
    if (flo * fm <= 0) {
      hi = m;
      fhi = fm;
    } else {
      lo = m;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

export function npv(r: number, cf: number[]): number {
  let s = 0;
  for (let i = 1; i < cf.length; i++) s += cf[i] / Math.pow(1 + r, i);
  return s + cf[0];
}

function mirr(cf: number[], fr: number, rr: number): number | null {
  const n = cf.length - 1;
  let pv = 0;
  let fv = 0;
  for (let i = 0; i <= n; i++) {
    if (cf[i] < 0) pv += cf[i] / Math.pow(1 + fr, i);
    else fv += cf[i] * Math.pow(1 + rr, n - i);
  }
  if (pv === 0 || fv === 0) return null;
  return Math.pow(fv / -pv, 1 / n) - 1;
}

function prepare(P: EstudoLoteamento) {
  const pl = planos(P);
  const aprov = Math.max(0, Math.round(num(P.aprovMeses)));
  const entregaE1 = aprov + num(P.mesesAteObra) + num(P.durObra);
  return {
    ...P,
    aprov,
    terrFinPct_eff: P.terrModalidade === "Permuta financeira" ? num(P.terrFinPct) : 0,
    terrFisPct_eff: P.terrModalidade === "Permuta física" ? num(P.terrFisPct) : 0,
    entregaE1,
    entregaUlt: entregaE1 + (num(P.etapas) - 1) * num(P.intervalo),
    cessaoAtiva: P.cessao === "Sim" ? 1 : 0,
    descMes: Math.pow(1 + num(P.cessaoTaxa), 1 / 12) - 1,
    tmaMes: Math.pow(1 + num(P.tma), 1 / 12) - 1,
    pl,
    fatorEntrada: pl.reduce((s, p) => s + num(p.pct) * (p.n > 0 ? num(p.entrada) : 1 - num(p.desconto)), 0),
  };
}
export type Preparado = ReturnType<typeof prepare>;

export function build(P0: EstudoLoteamento) {
  const P = prepare(P0);
  const A = areas(P);
  const Tunit = tabela(P, 1); // por m² (multiplicador 1)
  const O = orcamento(P, A, Tunit.C21);
  const og = O.groups;
  const obraCv = obraCurve(P, og);
  const N = num(P.etapas);
  const I = num(P.intervalo);
  const share = [num(P.infraE1), num(P.infraE2), num(P.infraE3)];
  // calendários
  const cal = { mkt: [0], adm: [0], obra: [0], man: [0], incc: [1], tab: [1] };
  const agio = [0, num(P.agioE2), num(P.agioE3)];
  const T = Tunit;
  for (let t = 1; t <= H; t++) {
    let mk = 0;
    let ob = 0;
    let mn = 0;
    for (let e = 1; e <= 3; e++) {
      if (e > N) continue;
      const off = P.aprov + (e - 1) * I;
      const g = (T.etapas[e - 1].G + (e === 1 ? T.E30 : 0)) / Math.max(1, T.E31);
      mk +=
        g *
        (num(P.pctMktLanc) * (t === off + 1 ? 1 : 0) + ((1 - num(P.pctMktLanc)) / 12) * (t >= off + 2 && t <= off + 13 ? 1 : 0));
      const m = t - off - num(P.mesesAteObra);
      if (m >= 1 && m <= num(P.durObra)) ob += share[e - 1] * (obraCv[Math.max(1, m)] || 0);
      const ent = (e - 1) * I + P.entregaE1;
      const tv = Math.max(1, num(P.mesesTVO));
      if (t > ent && t <= ent + tv) mn += share[e - 1] / tv;
    }
    cal.mkt.push(mk);
    cal.adm.push(t <= P.entregaUlt ? 1 / P.entregaUlt : 0);
    cal.obra.push(ob);
    cal.man.push(mn);
    cal.incc.push(Math.pow(1 + num(P.incc), t / 12));
    cal.tab.push(Math.pow(1 + num(P.ptab), (t - 1) / 12));
  }
  // receitas por cenário de venda (por R$/m² equivalente)
  const rec = [0, 1, 2].map((s) => {
    const cv = curvaVenda(P, s);
    const cum: number[][] = [[], [], []];
    for (let e = 1; e <= 3; e++) {
      cum[e - 1].push(0);
      for (let t = 1; t <= H; t++) {
        let v = 0;
        if (e <= N) {
          const k = t - P.aprov - (e - 1) * I;
          const c1 = k < 1 ? 0 : k > 60 ? 1 : cv.cum[Math.max(1, k) - 1];
          const lib = (e - 1) * I + P.entregaE1 + num(P.mesesTVO);
          const c2 =
            num(P.caucao) === 0
              ? 1
              : t <= lib
                ? 1 - num(P.caucao)
                : Math.min(1, 1 - num(P.caucao) + (num(P.caucao) * (t - lib)) / Math.max(1, num(P.mesesLibCaucao)));
          v = Math.min(c1, c2);
        }
        cum[e - 1].push(v);
      }
    }
    const m2 = [0];
    const lots = [0];
    for (let t = 1; t <= H; t++) {
      let a = 0;
      let b = 0;
      for (let e = 0; e < 3; e++) {
        const d = cum[e][t] - cum[e][t - 1];
        a += d * T.etapas[e].G * (1 + agio[e]);
        b += d * T.etapas[e].F;
      }
      m2.push(a * cal.tab[t]);
      lots.push(b);
    }
    const ent = m2.map((v) => v * P.fatorEntrada);
    const parc = new Array<number>(H + 1).fill(0);
    const parcC = new Array<number>(H + 1).fill(0);
    for (const p of P.pl) {
      if (!(p.n > 0) || !num(p.pct)) continue;
      const k0 = num(p.pct) * (1 - num(p.entrada));
      for (let tau = 1; tau <= H; tau++) {
        if (!m2[tau]) continue;
        for (let k = 1; k <= p.n && tau + k <= H; k++) {
          const v = k0 * m2[tau] * (p.a - p.b * (k - 1)) * Math.pow(p.fator, Math.floor((k - 1) / 12));
          parc[tau + k] += v;
          if (tau <= num(P.cessaoMes)) parcC[tau + k] += v;
        }
      }
    }
    const vp = new Array<number>(H + 2).fill(0);
    const cart = new Array<number>(H + 2).fill(0);
    for (let t = H - 1; t >= 0; t--) {
      vp[t] = (parcC[t + 1] + vp[t + 1]) / (1 + P.descMes);
      cart[t] = parc[t + 1] + cart[t + 1];
    }
    cart[H] = 0;
    const vgv = m2.reduce((x, y) => x + y, 0) + T.E30;
    return { cv, cum, m2, lots, ent, parc, parcC, vp, cart, vgv };
  });
  return { P, A, T: Tunit, O, cal, rec, obraCv };
}
export type Base = ReturnType<typeof build>;

export function preObra(P: Preparado, O: Orcamento) {
  const compra = P.terrModalidade === "Compra" ? num(P.compraValor) : 0;
  const itbi =
    num(P.itbi) * (P.terrModalidade === "Compra" ? num(P.compraValor) : P.integraliza === "Sim" ? num(P.avaliacao) : 0);
  return { total: O.preTotal + num(P.comissaoTerreno) + compra + itbi, compra, itbi };
}

export type LinhaFluxo = {
  gest: number;
  t: number;
  vendasR: number;
  lotes: number;
  ent: number;
  parc: number;
  inv: number;
  receita: number;
  incorp: number;
  cessao: number;
  imp: number;
  cob: number;
  com: number;
  mkt: number;
  adm: number;
  obra: number;
  manut: number;
  pre: number;
  fluxo: number;
  acum: number;
  expo: number;
  juros: number;
  aporteSCP: number;
  saldoSCP: number;
  amort: number;
  aporteInc: number;
  distrib: number;
  caixa: number;
  fluxoInc: number;
  terrDevido: number;
  terrPago: number;
  terrSaldo: number;
  inad: number;
  carteira: number;
};

function scenario(B: Base, s: number, ci: number, pi: number, keep: boolean) {
  const { P, T, O, cal, rec } = B;
  const pf = [1, 1 + num(P.varPreco), 1 - num(P.varPreco)][pi];
  const cf = [1, 1 + num(P.custoOtim), 1 + num(P.custoPess)][ci];
  const PB = num([P.precoLento, P.precoBase, P.precoRapido][s]) || num(P.precoBase);
  const mult = num(PB) * pf;
  const R = rec[s];
  const infra = O.adotado * cf;
  const pre = preObra(P, O).total;
  const c58 = P.terrFinPct_eff;
  const c30 = num(P.inad);
  const defer = P.diferirTerr === "Sim";
  const rows: LinhaFluxo[] = [];
  const ap = num(P.aporteIncorpPre);
  const nA = Math.max(1, P.aprov);
  let Q = -pre * ap;
  let Vp = 0;
  let AAp = 0;
  let AGp = 0;
  const AB = [-pre * ap];
  const AE = [-num(P.avaliacao) + (P.terrModalidade === "Compra" ? num(P.compraValor) : 0)];
  const Qs = [Q];
  const Rs = [Math.max(0, -Q)];
  const S = {
    gest: 0,
    vgvNom: 0,
    capX: 0,
    scp: 0,
    cessao: 0,
    juros: 0,
    cedidasNom: 0,
    obra: 0,
    imp: 0,
    com: 0,
    mktadm: 0,
    cob: 0,
    inad: 0,
    repasse: 0,
    manut: 0,
    carteira: 0,
    renda: 0,
  };
  for (let t = 1; t <= H; t++) {
    const Bv = mult * R.ent[t];
    const Cv = mult * R.parc[t];
    const Dv = t === P.aprov + 1 ? (num(P.invLotes) > 0 ? 1 : 0) * T.E30 * mult * (1 - num(P.invDesc)) : 0;
    const Ev = Bv + Cv + Dv;
    const ced = P.cessaoAtiva && t > num(P.cessaoMes) ? num(P.cessaoPct) * mult * R.parcC[t] : 0;
    const F = (1 - c58) * (Bv + Dv + (Cv - ced) * (1 - c30));
    const G = P.cessaoAtiva && t === num(P.cessaoMes) ? num(P.cessaoPct) * (1 - c58) * (1 - c30) * mult * R.vp[t] : 0;
    const Hh = num(P.impostos) * (F + G);
    const Ii = num(P.cobranca) * (1 - c58) * (Cv - ced) * (1 - c30);
    const J = num(P.comDinheiro) * mult * R.m2[t];
    const K = num(P.mkt) * (mult * R.vgv) * cal.mkt[t];
    const L = num(P.taxaAdm) * (mult * R.vgv) * cal.adm[t];
    const M = infra * cal.obra[t] * cal.incc[t];
    const Nn = num(P.manutencao) * infra * cal.man[t] * cal.incc[t];
    const Oo = t >= 1 && t <= nA ? (pre * (1 - ap)) / nA : 0;
    const Gs = num(P.gestao) * (Bv + Dv + (Cv - ced) * (1 - c30));
    const AD = c58 * (Bv + Dv + Cv * (1 - c30));
    const Pbase = F + G - Hh - Ii - J - K - L - M - Nn - Oo - Gs;
    const AH = defer ? (t >= P.entregaUlt ? Math.min(AGp + AD, Math.max(0, AAp + Pbase + AD)) : 0) : AD;
    const Pp = Pbase + (defer ? AD - AH : 0);
    const AG = AGp + AD - AH;
    Q = Q + Pp;
    const Rr = Math.max(0, -Q);
    const Sj = Vp * num(P.scpJuros);
    const Tt = AAp + Pp;
    const U = Math.min(Math.max(0, -Tt), Math.max(0, num(P.scpLimite) - Vp - Sj));
    const W = t >= num(P.scpCarencia) ? Math.min(Math.max(0, Tt), Vp + Sj) : 0;
    const V = Vp + Sj + U - W;
    const X = Math.max(0, -Tt) - U;
    const Y = Tt + U + X - W;
    const Z = t === H || (V < 0.5 && t >= P.entregaUlt) ? Math.max(0, Y) : 0;
    const AA = Y - Z;
    AB.push(Z - X);
    const AEv = AH + (t === P.entregaE1 && P.terrModalidade === "Permuta física" ? T.E34 * mult : 0);
    AE.push(AEv);
    const AC = (1 - c58) * ced * (1 - c30);
    S.gest += Gs;
    S.vgvNom += Ev;
    S.capX += X;
    S.scp += U;
    S.cessao += G;
    S.juros += Sj;
    S.cedidasNom += AC;
    S.obra += M;
    S.imp += Hh;
    S.com += J;
    S.mktadm += K + L;
    S.cob += Ii;
    S.inad += Cv * c30;
    S.repasse += AH;
    S.manut += Nn;
    if (t > P.entregaUlt) S.carteira += Cv;
    if (t > P.entregaUlt && t <= P.entregaUlt + 12) S.renda += Pp / 12;
    Qs.push(Q);
    Rs.push(Rr);
    if (keep)
      rows.push({
        t,
        gest: Gs,
        vendasR: mult * R.m2[t],
        lotes: R.lots[t],
        ent: Bv,
        parc: Cv,
        inv: Dv,
        receita: Ev,
        incorp: F,
        cessao: G,
        imp: Hh,
        cob: Ii,
        com: J,
        mkt: K,
        adm: L,
        obra: M,
        manut: Nn,
        pre: Oo,
        fluxo: Pp,
        acum: Q,
        expo: Rr,
        juros: Sj,
        aporteSCP: U,
        saldoSCP: V,
        amort: W,
        aporteInc: X,
        distrib: Z,
        caixa: AA,
        fluxoInc: Z - X,
        terrDevido: AD,
        terrPago: AH,
        terrSaldo: AG,
        inad: Cv * c30,
        carteira: mult * R.cart[t],
      });
    Vp = V;
    AAp = AA;
    AGp = AG;
  }
  const lucro = AB.reduce((a, b) => a + b, 0);
  let expo = 0;
  let pico = 0;
  for (let t = 0; t <= H; t++) if (Rs[t] > expo) expo = Rs[t];
  for (let t = 0; t <= H; t++)
    if (Rs[t] >= expo - 0.01) {
      pico = t;
      break;
    }
  let be: number | null;
  if (Qs[H] < 0) be = null;
  else {
    let mx = 0;
    for (let t = 0; t <= H; t++) if (Qs[t] < 0) mx = t;
    be = mx + 1;
  }
  const im = irr(AB);
  const mm = mirr(AB, P.tmaMes, P.tmaMes);
  const ti = irr(AE);
  const cap = pre * ap + S.capX;
  return {
    s,
    ci,
    pi,
    mult,
    gest: S.gest,
    vgvVista: mult * R.vgv,
    vgvNom: S.vgvNom,
    cap,
    scp: S.scp,
    cessao: S.cessao,
    juros: S.juros,
    desagio: S.cedidasNom - S.cessao,
    obra: S.obra,
    imp: S.imp,
    com: S.com,
    mktadm: S.mktadm,
    cob: S.cob,
    inad: S.inad,
    repasse: S.repasse,
    manut: S.manut,
    pre,
    lucro,
    margem: S.vgvNom ? lucro / S.vgvNom : 0,
    margemVista: mult * R.vgv ? lucro / (mult * R.vgv) : 0,
    retorno: cap ? lucro / cap : null,
    tirM: im,
    tirA: im == null ? null : Math.pow(1 + im, 12) - 1,
    vpl: npv(P.tmaMes, AB),
    mtirA: mm == null ? null : Math.pow(1 + mm, 12) - 1,
    expo,
    pico,
    be,
    carteira: S.carteira,
    renda: S.renda,
    scpResidual: Vp,
    terrVPL: npv(P.tmaMes, AE),
    terrTIR: ti == null ? null : Math.pow(1 + ti, 12) - 1,
    terrAE: AE,
    rows,
    AB,
    terrRecebido: 0,
  };
}
export type CenarioLot = ReturnType<typeof scenario>;

export const NOMES_VENDA = OPCOES.cenVenda;
export const NOMES_VARIACAO = OPCOES.cenCusto;

export function run(P0: EstudoLoteamento) {
  const B = build(P0);
  const sIdx: Record<string, number> = { Lento: 0, Base: 1, Rápido: 2 };
  const cIdx: Record<string, number> = { Base: 0, Otimista: 1, Pessimista: 2 };
  const all: CenarioLot[] = [];
  for (let s = 0; s < 3; s++)
    for (let c = 0; c < 3; c++)
      for (let p = 0; p < 3; p++) {
        const r = scenario(B, s, c, p, false);
        r.terrRecebido = r.terrAE.reduce((a, b) => a + b, 0) + num(B.P.avaliacao);
        all.push(r);
      }
  const as = sIdx[B.P.cenVenda] ?? 1;
  const ac = cIdx[B.P.cenCusto] ?? 0;
  const ap = cIdx[B.P.cenPreco] ?? 0;
  const active = scenario(B, as, ac, ap, true);
  active.terrRecebido = active.terrAE.reduce((a, b) => a + b, 0) + num(B.P.avaliacao);
  const find = (s: number, c: number, p: number) => all[s * 9 + c * 3 + p];
  return { B, all, find, active, A: B.A, T: B.T, O: B.O, pre: preObra(B.P, B.O) };
}
export type ResultadoLot = ReturnType<typeof run>;
