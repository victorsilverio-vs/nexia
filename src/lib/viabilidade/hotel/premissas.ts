/** Estudo de hotel: exemplo, estudo em branco, validação, pendências, veredito e testes de estresse (port do protótipo). */
import { num, pc } from "../formato";
import {
  calcular,
  derivar,
  indicadores,
  npvXL,
  type CenarioHotel,
  type Derivados,
  type EstudoHotel,
  type IdCenario,
  type Indicadores,
  type ResultadoHotel,
} from "./motor";

const copia = <T>(o: T): T => JSON.parse(JSON.stringify(o));

/** Exemplo do protótipo: resort Fazenda Poço Velho (CE). */
export function exemplo(): EstudoHotel {
  return {
    nome: "Exemplo — Resort Fazenda Poço Velho",
    local: "Itapipoca/Amontada - CE",
    resp: "",
    exemplo: true,
    macro: {
      ano1: 2027,
      impl: 4,
      fx0: 5.2,
      ipca: 0.04,
      infUS: 0.025,
      desv: 0,
      moedaInv: "usd",
      irRem: 0.1,
      irGC: 0.15,
      capRate: 0.09,
      taxaDesc: 0.1,
    },
    terreno: { preco: 200000000, parcelas: 1, intervalo: 1, edificavel: 920000 },
    cub: 2400,
    chaves: 300,
    tip: [
      { n: "Hotel — estúdios (2 pavimentos)", mix: 0.5, a: 50, fab: 1.3, fcub: 2.2, ffe: 110000, diaria: 1700 },
      { n: "Cabanas no mato", mix: 0.25, a: 75, fab: 1.15, fcub: 2.6, ffe: 160000, diaria: 2600 },
      { n: "Bangalôs na lagoa artificial", mix: 0.15, a: 85, fab: 1.15, fcub: 3.0, ffe: 200000, diaria: 3600 },
      { n: "Vilas 3 suítes c/ piscina", mix: 0.1, a: 180, fab: 1.1, fcub: 2.8, ffe: 300000, diaria: 6200 },
    ],
    comuns: [
      { n: "Chegada, lobby, recepção e lobby bar", area: 1400, fcub: 2.4 },
      { n: "Centro gastronômico (restaurantes, bar, café)", area: 2800, fcub: 2.5 },
      { n: "Centro de eventos e casamentos", area: 1500, fcub: 2.2 },
      { n: "Spa e wellness", area: 1600, fcub: 2.6 },
      { n: "Kids club e teen club", area: 700, fcub: 2.2 },
      { n: "Centro de kite, vela e SUP", area: 900, fcub: 1.8 },
      { n: "Clube de praia", area: 600, fcub: 2.0 },
      { n: "Back-of-house (lavanderia, manutenção)", area: 3200, fcub: 1.5 },
      { n: "Alojamento e refeitório de funcionários", area: 2400, fcub: 1.2 },
    ],
    infra: [
      { n: "Piscina-laguna artificial + bangalôs na borda", v: 18000000 },
      { n: "Água, ETE com reúso, energia e fotovoltaico", v: 15000000 },
      { n: "Vias internas, ciclovias, drenagem e paisagismo", v: 12000000 },
      { n: "Pavimentação do acesso", v: 4000000 },
      { n: "Quadras esportivas", v: 4500000 },
      { n: "Parque aquático infantil", v: 4000000 },
      { n: "Trilhas, mirantes e deck", v: 1500000 },
    ],
    capex: {
      ffeComum: 14000000,
      proj: 0.08,
      preAb: 45000,
      taxaTec: 20000,
      cont: 0.07,
      crono: [
        [0.45, 0.3, 0.15, 0.1, 0],
        [0, 0.2, 0.45, 0.35, 0],
        [0, 0, 0.3, 0.7, 0],
        [0, 0, 0, 1, 0],
      ],
    },
    op: {
      occ: [0.62, 0.7],
      fat: [1, 1.12],
      ab: [0.45, 0.5],
      out: [0.12, 0.14],
      custos: [0.594, 0.548],
      ramp1: 0.75,
      ramp2: 0.9,
      dias: 365,
      b1: 0.03,
      b2: 0.08,
      ffe: 0.04,
      seg: 0.004,
      irpj: 0.34,
      dep1: 0.04,
      dep2: 0.1,
    },
    trib: { cbs: 0.088, ibs: 0.177, red: 0.4, iss: 0.05, compras: 0.3, credCapex: 0.06, ini: 2029, pleno: 2033, ret: 0.04 },
    mp: {
      on: true,
      cotas: 26,
      preco: [85000, 140000, 180000, 320000],
      pA: [1, 1, 1, 1],
      pB: [0, 1, 1, 1],
      com: 0.12,
      mkt: 0.08,
      dist: 0.06,
      ent: 0.2,
      prazo: 4,
      juros: 0.06,
      clube: 900,
      curva: [0, 0.15, 0.25, 0.25, 0.2, 0.15, 0, 0],
    },
    exp: {
      on: true,
      areaResort: 300000,
      comuns: 0.4,
      urb: 140,
      proj: 0.06,
      cont: 0.07,
      com: 0.05,
      mkt: 0.03,
      ret: 0.04,
      dist: 0.05,
      ent: 0.2,
      prazo: 4,
      juros: 0.06,
      lotes: [
        { n: "Premium: frente para lagoa ou dunas", area: 2000, qtd: 50, preco: 900 },
        { n: "Padrão", area: 1200, qtd: 140, preco: 700 },
        { n: "Compacto", area: 800, qtd: 140, preco: 600 },
      ],
      vendas: [0, 0.2, 0.25, 0.25, 0.2, 0.1, 0, 0],
      obra: [0.05, 0.3, 0.4, 0.25, 0, 0, 0, 0],
      casasPct: 0,
      casaArea: [400, 300, 250],
      casaPreco: 6000,
      casaCusto: 3800,
      casaProj: 0.1,
      casaMkt: 0.02,
      resOn: 0,
      resN: 500,
      resArea: 120,
      resPreco: 10500,
      resFator: 1.35,
      resCusto: 4500,
      resProj: 0.11,
      resCom: 0.05,
      resMkt: 0.04,
      resTrib: 0.08,
      resDist: 0.05,
      resVendas: [0, 0, 0, 0.15, 0.25, 0.25, 0.2, 0.15],
      resObra: [0, 0, 0, 0.05, 0.3, 0.4, 0.25, 0],
    },
    div: { pct: 0.425, juros: 0.1, car: 2, ultimo: 4, prazo: 10, cap: 1, sweep: 0.6, fee: 0.05, gu: 0.15, moeda: "usd" },
    sel: { cen: "c1b", exp: true, div: true },
  };
}

/** Estudo em branco do protótipo. O ano 1 é o ano que vem (o protótipo usa o relógio do navegador). */
export function vazio(anoAtual = new Date().getFullYear()): EstudoHotel {
  const e = exemplo();
  const ex = copia(e.exp);
  ex.on = false;
  ex.areaResort = 0;
  ex.lotes.forEach((l) => {
    l.qtd = 0;
    l.preco = 0;
  });
  return {
    nome: "Novo estudo hoteleiro",
    local: "",
    resp: "",
    exemplo: false,
    macro: {
      ano1: anoAtual + 1,
      impl: 4,
      fx0: 5.2,
      ipca: 0.04,
      infUS: 0.025,
      desv: 0,
      moedaInv: "brl",
      irRem: 0.1,
      irGC: 0.15,
      capRate: 0.09,
      taxaDesc: 0.12,
    },
    terreno: { preco: 0, parcelas: 1, intervalo: 1, edificavel: 0 },
    cub: 0,
    chaves: 0,
    tip: [{ n: "Tipologia 1", mix: 1, a: 0, fab: 1.3, fcub: 2.2, ffe: 0, diaria: 0 }],
    comuns: [
      { n: "Recepção e lobby", area: 0, fcub: 2.2 },
      { n: "Restaurante e bar", area: 0, fcub: 2.4 },
      { n: "Apoio (lavanderia, manutenção)", area: 0, fcub: 1.5 },
    ],
    infra: [
      { n: "Água, esgoto e energia", v: 0 },
      { n: "Vias, estacionamento e paisagismo", v: 0 },
    ],
    capex: { ffeComum: 0, proj: 0.08, preAb: 0, taxaTec: 0, cont: 0.07, crono: copia(e.capex.crono) },
    op: copia(e.op),
    trib: copia(e.trib),
    mp: {
      on: false,
      cotas: 26,
      preco: [0],
      pA: [1],
      pB: [0],
      com: 0.12,
      mkt: 0.08,
      dist: 0.06,
      ent: 0.2,
      prazo: 4,
      juros: 0.06,
      clube: 0,
      curva: copia(e.mp.curva),
    },
    exp: ex,
    div: { pct: 0, juros: 0.12, car: 2, ultimo: 4, prazo: 10, cap: 1, sweep: 0, fee: 0.02, gu: 0, moeda: "brl" },
    sel: { cen: "c1b", exp: false, div: false },
  };
}

/** Mantém preço e % vendido das cotas com uma posição por tipologia (syncMp do protótipo). */
export function syncMp(S: EstudoHotel): EstudoHotel {
  const n = S.tip.length;
  const p = { ...S.mp, preco: [...S.mp.preco], pA: [...S.mp.pA], pB: [...S.mp.pB] };
  for (const k of ["preco", "pA", "pB"] as const) {
    while (p[k].length < n) p[k].push(k === "preco" ? 0 : k === "pA" ? 1 : 0);
    p[k].length = n;
  }
  return { ...S, mp: p };
}

/* ---------- validação dos dados salvos ---------- */
const ehObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Copia do bruto só o que tem o mesmo tipo do modelo; listas de números mantêm o tamanho do modelo. */
function mesclar<T>(modelo: T, bruto: unknown): T {
  if (typeof modelo === "number") return (typeof bruto === "number" && isFinite(bruto) ? bruto : modelo) as T;
  if (typeof modelo === "string") return (typeof bruto === "string" ? bruto.slice(0, 200) : modelo) as T;
  if (typeof modelo === "boolean") return (typeof bruto === "boolean" ? bruto : modelo) as T;
  if (Array.isArray(modelo)) {
    const b = Array.isArray(bruto) ? bruto : [];
    return modelo.map((m, i) => mesclar(m, b[i])) as T;
  }
  if (ehObj(modelo)) {
    const b = ehObj(bruto) ? bruto : {};
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(modelo)) o[k] = mesclar(modelo[k], b[k]);
    return o as T;
  }
  return modelo;
}

/** Lista de tamanho variável (tipologias, áreas comuns, infraestrutura): de 1 a `max` itens, cada um no formato do modelo. */
function lista<T>(bruto: unknown, item: T, padrao: T[], max: number): T[] {
  if (!Array.isArray(bruto) || !bruto.length) return padrao;
  return bruto.slice(0, max).map((x) => mesclar(item, x));
}

function numeros(bruto: unknown, n: number, padrao: number): number[] {
  const b = Array.isArray(bruto) ? bruto : [];
  const o: number[] = [];
  for (let i = 0; i < n; i++) o.push(typeof b[i] === "number" && isFinite(b[i]) ? b[i] : padrao);
  return o;
}

/** Valida e completa um estudo vindo do banco ou do navegador. Chaves desconhecidas são descartadas. */
export function normalizar(bruto: unknown): EstudoHotel {
  const modelo = vazio();
  const e = mesclar(modelo, bruto);
  const o = ehObj(bruto) ? bruto : {};
  e.tip = lista(o.tip, { n: "", mix: 0, a: 0, fab: 1.3, fcub: 2.2, ffe: 0, diaria: 0 }, modelo.tip, 20);
  e.comuns = lista(o.comuns, { n: "", area: 0, fcub: 2 }, modelo.comuns, 40);
  e.infra = lista(o.infra, { n: "", v: 0 }, modelo.infra, 40);
  const mp = ehObj(o.mp) ? o.mp : {};
  e.mp.preco = numeros(mp.preco, e.tip.length, 0);
  e.mp.pA = numeros(mp.pA, e.tip.length, 1);
  e.mp.pB = numeros(mp.pB, e.tip.length, 0);
  if (!["brl", "usd"].includes(e.macro.moedaInv)) e.macro.moedaInv = "brl";
  if (!["brl", "usd"].includes(e.div.moeda)) e.div.moeda = "brl";
  if (!["c1b", "c1s", "c2a", "c2b"].includes(e.sel.cen)) e.sel.cen = "c1b";
  e.exp.resOn = e.exp.resOn ? 1 : 0;
  e.div.cap = e.div.cap ? 1 : 0;
  return ajustarSelecao(e);
}

/** Cenário escolhido coerente com o que está ligado (como no `recompute` do protótipo). */
export function ajustarSelecao(S: EstudoHotel): EstudoHotel {
  const s = { ...S.sel };
  if (!S.mp.on && (s.cen === "c2a" || s.cen === "c2b")) s.cen = "c1b";
  if (!S.exp.on) s.exp = false;
  if (!(S.div.pct > 0)) s.div = false;
  return s.cen === S.sel.cen && s.exp === S.sel.exp && s.div === S.sel.div ? S : { ...S, sel: s };
}

/* ---------- etapas, pendências e veredito ---------- */
export const ETAPAS = [
  "Projeto",
  "Hospedagem",
  "Terreno e áreas comuns",
  "Investimento",
  "Operação",
  "Multipropriedade",
  "Expansão",
  "Financiamento",
  "Resultado",
] as const;

export const NOMES_CENARIO: Record<IdCenario, string> = {
  c1b: "Renda — Base",
  c1s: "Renda — Superior",
  c2a: "2A — 100% cotas",
  c2b: "2B — Híbrido",
};

export type Pendencia = { st: number; sev: "imp" | "obs"; m: string };

export function pendencias(S: EstudoHotel, d: Derivados, r: ResultadoHotel | null): Pendencia[] {
  const L: Pendencia[] = [];
  const c = S.capex;
  const o = S.op;
  const m = S.macro;
  const I = (st: number, t: string) => L.push({ st, sev: "imp", m: t });
  const O = (st: number, t: string) => L.push({ st, sev: "obs", m: t });
  if (!(m.impl >= 2 && m.impl <= 5))
    I(0, "A implantação precisa ficar entre 2 e 5 anos (o cronograma do investimento cobre 5 anos).");
  if (!(m.capRate > 0)) I(0, "Informe o cap rate de saída — ele define o valor de venda do hotel no último ano.");
  if (!(S.chaves > 0)) I(1, "Informe o número de chaves (unidades de hospedagem).");
  if (Math.abs(d.mix - 1) > 0.0005) I(1, "O mix das tipologias soma " + pc(d.mix, 1) + " — precisa fechar 100%.");
  if (S.tip.some((t) => (t.mix || 0) > 0 && !(t.diaria > 0))) I(1, "Há tipologia sem diária-base.");
  if (S.tip.some((t) => (t.mix || 0) > 0 && !(t.a > 0))) I(1, "Há tipologia sem área privativa.");
  if (!(S.cub > 0)) I(1, "Informe o CUB de referência — ele é a base do custo de obra.");
  if (!(S.terreno.edificavel > 0)) O(2, "Sem a área edificável não dá para conferir o aproveitamento do terreno.");
  else if (d.ocupTerreno > 1) I(2, "A área construída passa da área edificável informada.");
  if (!(S.terreno.preco > 0)) O(2, "Terreno sem preço: o estudo considera o terreno sem custo.");
  const nm = ["Projetos, licenças e taxa técnica", "Obra, infraestrutura e contingência", "FF&E", "Pré-abertura"];
  c.crono.forEach((row, i) => {
    const s = row.reduce((a, b) => a + (b || 0), 0);
    if (Math.abs(s - 1) > 0.0005) I(3, 'Cronograma do investimento — "' + nm[i] + '" soma ' + pc(s, 0) + "; precisa dar 100%.");
  });
  if (!(o.occ[0] > 0)) I(4, "Informe a ocupação estabilizada do cenário Base.");
  if (S.mp.on) {
    const sv = S.mp.curva.reduce((a, b) => a + (b || 0), 0);
    if (Math.abs(sv - 1) > 0.0005) I(5, "A curva de vendas das cotas soma " + pc(sv, 0) + "; precisa dar 100%.");
    if (!S.mp.preco.some((p) => p > 0)) I(5, "Informe o preço das cotas.");
  }
  if (S.exp.on) {
    const E = S.exp;
    const a = E.vendas.reduce((x, y) => x + (y || 0), 0);
    const b = E.obra.reduce((x, y) => x + (y || 0), 0);
    if (Math.abs(a - 1) > 0.0005) I(6, "A curva de vendas dos lotes soma " + pc(a, 0) + "; precisa dar 100%.");
    if (Math.abs(b - 1) > 0.0005) I(6, "A curva de obra da urbanização soma " + pc(b, 0) + "; precisa dar 100%.");
    if (!(r && r.exp.areaBruta > 0))
      I(6, "A área da expansão está zerada: a área edificável precisa ser maior que a área do resort.");
    else {
      const ar = E.lotes.reduce((s, l) => s + (l.qtd || 0) * (l.area || 0), 0);
      if (ar > r.exp.areaVend * 1.0001)
        O(6, "A área dos lotes (" + num(ar) + " m²) passa da área vendável (" + num(r.exp.areaVend) + " m²).");
    }
  }
  if (S.div.pct > 0 && S.div.pct >= 1) I(7, "A parcela financiada precisa ficar abaixo de 100%.");
  if (S.div.pct > 0 && !(S.div.ultimo >= 1 && S.div.ultimo <= m.impl))
    O(7, "O último ano de desembolso costuma coincidir com o fim da implantação (ano " + m.impl + ").");
  return L;
}

/** Tudo o que a tela e a lista precisam, calculado pelo motor. Se o motor falhar, `r` fica nulo. */
export function analisar(S: EstudoHotel) {
  const d = derivar(S);
  let r: ResultadoHotel | null = null;
  try {
    r = calcular(S);
  } catch {
    r = null;
  }
  const pend = pendencias(S, d, r);
  return { d, r, pend, bloqueado: pend.some((x) => x.sev === "imp") };
}
export type Analise = ReturnType<typeof analisar>;

export type Ativo = { sc: CenarioHotel; ind: Indicadores & { tirProj: number | null; capMax: number; vpl: number } };

/** Cenário escolhido, com ou sem expansão e dívida. */
export function ativo(S: EstudoHotel, r: ResultadoHotel): Ativo {
  const sc = r.sc[S.sel.cen];
  const ind = indicadores(sc, S.sel.exp && S.exp.on, S.sel.div && S.div.pct > 0);
  const base = S.sel.exp && S.exp.on ? sc.com : sc.sem;
  const vpl = ind.vpl == null ? npvXL(S.macro.taxaDesc, ind.fluxo.slice(1)) : ind.vpl;
  const cum = ind.cum.slice(1);
  const capMax = -Math.min(0, Math.min(...cum));
  return { sc, ind: { ...ind, tirProj: base.tirProj, vpl, capMax } };
}

export type VereditoHotel = { c: "good" | "warn" | "bad"; h: string; t: string };

const xx = (v: number | null) => (v == null || !isFinite(v) ? "—" : num(v, 2) + "×");

export function veredito(S: EstudoHotel, a: Analise): VereditoHotel {
  if (!a.r) return { c: "warn", h: "Sem resultado", t: "Preencha as telas anteriores." };
  if (a.bloqueado)
    return {
      c: "warn",
      h: "Ainda não dá para concluir",
      t: "Há pendências que impedem a conclusão. Resolva as marcadas em vermelho abaixo e os números passam a valer.",
    };
  const { ind } = ativo(S, a.r);
  const tma = S.macro.taxaDesc;
  const u = S.macro.moedaInv === "usd";
  const moeda = u ? "em dólar" : "em reais";
  if (ind.tir == null || ind.lucro <= 0)
    return {
      c: "bad",
      h: "Não se paga nessas premissas",
      t: "O investidor não recupera o capital no horizonte do estudo. Reveja diária, ocupação, custo de obra ou a estrutura do negócio.",
    };
  if (ind.tir < tma)
    return {
      c: "warn",
      h: "Dá retorno, mas abaixo da taxa mínima",
      t:
        "A TIR do investidor fica em " +
        pc(ind.tir, 1) +
        " ao ano " +
        moeda +
        ", abaixo dos " +
        pc(tma, 1) +
        " que você exige. O capital volta " +
        xx(ind.mult) +
        ", mas renderia mais em outra aplicação.",
    };
  return {
    c: "good",
    h: "Viável nessas premissas",
    t:
      "TIR do investidor de " +
      pc(ind.tir, 1) +
      " ao ano " +
      moeda +
      ", acima da taxa mínima de " +
      pc(tma, 1) +
      ". Cada " +
      (u ? "dólar" : "real") +
      " investido volta " +
      xx(ind.mult) +
      " no horizonte de " +
      (S.macro.impl + 10) +
      " anos.",
  };
}

/* ---------- testes de estresse e câmbio (cada linha recalcula o estudo inteiro) ---------- */
export const ESTRESSES: [string, (s: EstudoHotel) => void][] = [
  ["Caso-base", () => {}],
  [
    "Diária média 15% menor",
    (s) => {
      s.tip.forEach((t) => {
        t.diaria *= 0.85;
      });
    },
  ],
  [
    "Ocupação estabilizada 10 pontos menor",
    (s) => {
      s.op.occ[0] = Math.max(0, s.op.occ[0] - 0.1);
    },
  ],
  [
    "Custo de obra 15% maior",
    (s) => {
      s.cub *= 1.15;
    },
  ],
  [
    "Real perde 2% a.a. a mais",
    (s) => {
      s.macro.desv += 0.02;
    },
  ],
  [
    "Juros da dívida +2 pontos",
    (s) => {
      s.div.juros += 0.02;
    },
  ],
  [
    "Combinado: diária −10%, ocupação −6 pontos, obra +10%, câmbio +2% a.a.",
    (s) => {
      s.tip.forEach((t) => {
        t.diaria *= 0.9;
      });
      s.op.occ[0] = Math.max(0, s.op.occ[0] - 0.06);
      s.cub *= 1.1;
      s.macro.desv += 0.02;
    },
  ],
];

export type TabelaNumeros = { colunas: string[]; linhas: { rotulo: string; valores: string[] }[] };

export function estresse(S: EstudoHotel): TabelaNumeros {
  const u = S.macro.moedaInv === "usd";
  const dv = S.div.pct > 0;
  const mp = S.mp.on;
  const cx = S.exp.on && S.sel.exp;
  const rows = ESTRESSES.filter((_, i) => (u || i !== 4) && (dv || i !== 5));
  const cols: [string, (r: ResultadoHotel) => string][] = [
    [
      "TIR investidor — renda base",
      (r) => {
        const c = r.sc.c1b;
        return pc((cx ? c.com : c.sem).tirInv, 1);
      },
    ],
  ];
  if (dv)
    cols.push(
      ["TIR com dívida", (r) => pc(r.sc.c1b.div.tir, 1)],
      ["DSCR mín.", (r) => xx(r.sc.c1b.div.dscrMin)],
      ["DSCR só do hotel", (r) => xx(r.sc.c1b.div.dscrHotel)],
    );
  if (mp)
    cols.push(
      [
        "2A — TIR" + (dv ? " com dívida" : ""),
        (r) => {
          const c = r.sc.c2a;
          return pc(dv ? c.div.tir : (cx ? c.com : c.sem).tirInv, 1);
        },
      ],
      [
        "2B — TIR" + (dv ? " com dívida" : ""),
        (r) => {
          const c = r.sc.c2b;
          return pc(dv ? c.div.tir : (cx ? c.com : c.sem).tirInv, 1);
        },
      ],
    );
  const linhas: TabelaNumeros["linhas"] = [];
  for (const [rotulo, choque] of rows) {
    const s = copia(S);
    choque(s);
    let r: ResultadoHotel;
    try {
      r = calcular(s);
    } catch {
      continue;
    }
    linhas.push({ rotulo, valores: cols.map(([, f]) => f(r)) });
  }
  return { colunas: cols.map(([c]) => c), linhas };
}

export const DESVALORIZACOES = [-0.02, 0, 0.02, 0.04];

/** TIR do investidor em dólar com mais ou menos desvalorização do real (só investidor estrangeiro). */
export function sensibilidadeCambio(S: EstudoHotel): TabelaNumeros {
  const cens: IdCenario[] = ["c1b", "c1s", ...(S.mp.on ? (["c2a", "c2b"] as IdCenario[]) : [])];
  const cx = S.exp.on && S.sel.exp;
  const rs = DESVALORIZACOES.map((v) => {
    const s = copia(S);
    s.macro.desv = S.macro.desv + v;
    return calcular(s);
  });
  return {
    colunas: DESVALORIZACOES.map((v) => (v > 0 ? "+" : "") + pc(v, 0)),
    linhas: [
      ...cens.map((k) => ({
        rotulo: NOMES_CENARIO[k],
        valores: rs.map((r) => {
          const c = r.sc[k];
          return pc((cx ? c.com : c.sem).tirInv, 1);
        }),
      })),
      { rotulo: "Câmbio no último ano (R$/US$)", valores: rs.map((r) => num(r.fx[r.H], 2)) },
    ],
  };
}
