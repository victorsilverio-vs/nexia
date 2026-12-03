/**
 * Estudo de viabilidade do edifício: dados que a pessoa preenche (Estudo), conversão para as premissas do motor,
 * pendências e veredito. Port fiel das funções `exemplo`, `vazio`, `norm`, `tot`, `custoBase`, `params`,
 * `pendencias` e `veredito` de `referencia/prototipo-viabilidade.html`.
 */
import type { Cenario, Premissas, Resultado } from "./motor";
import { brl, mi, pc } from "../formato";

export type Tipologia = { n: string; u: number; a: number; p: number; perm: number };

export type Estudo = {
  nome: string;
  local: string;
  mesBase: string;
  resp: string;
  exemplo: boolean;
  tip: Tipologia[];
  terreno: {
    forma: "permuta" | "compra" | "mista";
    compra: number;
    itbi: number;
    outorga: number;
    comissao: number;
    vp: number;
    perm: { tipo: "fisica" | "financeira"; modo: "unidades" | "pct"; pct: number; desc: "sim" | "nao" };
  };
  area: { modo: "total" | "comum"; total: number; comum: number };
  obra: { custoPriv: number; custoComum: number; extra: number; prazo: number; lanc: number; varOt: number; varPe: number };
  custos: {
    projetos: number;
    taxas: number;
    taxasPct: number;
    infra: number;
    mkt: number;
    mktLanc: number;
    taxaAdm: number;
    admObra: number;
    corret: number;
    imp: number;
    fundoPos: number;
  };
  vendas: {
    durLento: number;
    durBase: number;
    durRapido: number;
    varPreco: number;
    entrada: number;
    parcelas: number;
    reforcos: number;
    chaves: number;
    pos: number;
    posMeses: number;
    ipca: number;
    atualiz: number;
  };
  capital: {
    aporteEf: number;
    scpJuros: number;
    scpPrazo: number;
    scpContagem: "1o" | "cada";
    quitar: "sim" | "nao";
    scpCarencia: number;
    fundoJuros: number;
    fundoLimite: number;
    pctFundo: number;
    fundoCarencia: number;
    tma: number;
  };
  sel: Cenario;
};

/** Dados de exemplo: mesmos números da planilha ECO-EVF-09. */
export function exemplo(): Estudo {
  return {
    nome: "Exemplo — Edifício ECO",
    local: "Brasília - DF",
    mesBase: "2026-11",
    resp: "",
    exemplo: true,
    tip: [
      { n: "Apto 2 quartos", u: 16, a: 77.03, p: 11000, perm: 2 },
      { n: "Apto 3 quartos", u: 16, a: 94.72, p: 11000, perm: 2 },
    ],
    terreno: {
      forma: "permuta",
      compra: 0,
      itbi: 33000,
      outorga: 0,
      comissao: 0,
      vp: 1000000,
      perm: { tipo: "fisica", modo: "unidades", pct: 0.125, desc: "nao" },
    },
    area: { modo: "total", total: 4776.95, comum: 2028.95 },
    obra: { custoPriv: 3000, custoComum: 3000, extra: 0, prazo: 24, lanc: 6, varOt: -0.05, varPe: 0.07 },
    custos: {
      projetos: 200000,
      taxas: 150000,
      taxasPct: 0,
      infra: 0,
      mkt: 0.02,
      mktLanc: 0.8,
      taxaAdm: 0.02,
      admObra: 0.1,
      corret: 0.06,
      imp: 0.04,
      fundoPos: 0.02,
    },
    vendas: {
      durLento: 24,
      durBase: 16,
      durRapido: 8,
      varPreco: 0.05,
      entrada: 0.1,
      parcelas: 0.2,
      reforcos: 0.1,
      chaves: 0.6,
      pos: 0,
      posMeses: 0,
      ipca: 0.0035,
      atualiz: 0.0069,
    },
    capital: {
      aporteEf: 1,
      scpJuros: 0.02,
      scpPrazo: 24,
      scpContagem: "1o",
      quitar: "nao",
      scpCarencia: 24,
      fundoJuros: 0.016,
      fundoLimite: 35000000,
      pctFundo: 0.3,
      fundoCarencia: 1,
      tma: 0.18,
    },
    sel: { venda: "base", custo: "base", preco: "base" },
  };
}

export function vazio(): Estudo {
  return {
    nome: "Novo estudo",
    local: "",
    mesBase: "2026-11",
    resp: "",
    exemplo: false,
    tip: [{ n: "Tipologia 1", u: 0, a: 0, p: 0, perm: 0 }],
    terreno: {
      forma: "compra",
      compra: 0,
      itbi: 0,
      outorga: 0,
      comissao: 0,
      vp: 0,
      perm: { tipo: "fisica", modo: "unidades", pct: 0.1, desc: "nao" },
    },
    area: { modo: "total", total: 0, comum: 0 },
    obra: { custoPriv: 0, custoComum: 0, extra: 0, prazo: 24, lanc: 6, varOt: -0.05, varPe: 0.07 },
    custos: {
      projetos: 0,
      taxas: 0,
      taxasPct: 0.01,
      infra: 0,
      mkt: 0.02,
      mktLanc: 0.8,
      taxaAdm: 0.02,
      admObra: 0.1,
      corret: 0.05,
      imp: 0.04,
      fundoPos: 0.02,
    },
    vendas: {
      durLento: 24,
      durBase: 16,
      durRapido: 8,
      varPreco: 0.05,
      entrada: 0.1,
      parcelas: 0.2,
      reforcos: 0.1,
      chaves: 0.6,
      pos: 0,
      posMeses: 0,
      ipca: 0.0035,
      atualiz: 0.0069,
    },
    capital: {
      aporteEf: 1,
      scpJuros: 0.02,
      scpPrazo: 24,
      scpContagem: "1o",
      quitar: "nao",
      scpCarencia: 24,
      fundoJuros: 0.016,
      fundoLimite: 30000000,
      pctFundo: 0.3,
      fundoCarencia: 1,
      tma: 0.18,
    },
    sel: { venda: "base", custo: "base", preco: "base" },
  };
}

const ehObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const numero = (x: unknown, padrao: number) => (typeof x === "number" && isFinite(x) ? x : padrao);
const texto = (x: unknown, padrao: string, max = 200) => (typeof x === "string" ? x.slice(0, max) : padrao);
const opcao = <T extends string>(x: unknown, opcoes: readonly T[], padrao: T): T => (opcoes.includes(x as T) ? (x as T) : padrao);

/**
 * Valida e completa um estudo vindo do banco ou do navegador. Campos ausentes ou de tipo errado recebem o valor de
 * um estudo em branco; formatos antigos do protótipo são convertidos como em `norm`.
 */
export function normalizar(bruto: unknown): Estudo {
  const base = vazio();
  if (!ehObj(bruto)) return base;
  const o = structuredClone(bruto) as Record<string, unknown>;
  // Formatos antigos do protótipo (igual a `norm`).
  if (ehObj(o.custos) && o.custos.taxasPct == null) o.custos.taxasPct = 0;
  if (ehObj(o.obra) && !o.area) {
    o.area = { modo: "total", total: o.obra.areaConst || 0, comum: 0 };
    o.obra.custoPriv = o.obra.custoM2 || 0;
    o.obra.custoComum = o.obra.custoM2 || 0;
    o.obra.extra = 0;
  }
  if (ehObj(o.terreno) && !o.terreno.perm) o.terreno.perm = { tipo: "fisica", modo: "unidades", pct: 0.1, desc: "nao" };

  const nums = <K extends string>(alvo: Record<K, number>, fonte: unknown) => {
    const f = ehObj(fonte) ? fonte : {};
    for (const k of Object.keys(alvo) as K[]) alvo[k] = numero(f[k], alvo[k]);
  };
  const e = base;
  e.nome = texto(o.nome, e.nome);
  e.local = texto(o.local, e.local);
  e.mesBase = /^\d{4}-\d{2}$/.test(String(o.mesBase)) ? String(o.mesBase) : e.mesBase;
  e.resp = texto(o.resp, e.resp);
  e.exemplo = o.exemplo === true;
  if (Array.isArray(o.tip) && o.tip.length) {
    e.tip = o.tip.slice(0, 50).map((r: unknown) => {
      const x = ehObj(r) ? r : {};
      return { n: texto(x.n, "Tipologia", 80), u: numero(x.u, 0), a: numero(x.a, 0), p: numero(x.p, 0), perm: numero(x.perm, 0) };
    });
  }
  const te = ehObj(o.terreno) ? o.terreno : {};
  e.terreno.forma = opcao(te.forma, ["permuta", "compra", "mista"] as const, e.terreno.forma);
  for (const c of ["compra", "itbi", "outorga", "comissao", "vp"] as const) e.terreno[c] = numero(te[c], e.terreno[c]);
  const pm = ehObj(te.perm) ? te.perm : {};
  e.terreno.perm = {
    tipo: opcao(pm.tipo, ["fisica", "financeira"] as const, "fisica"),
    modo: opcao(pm.modo, ["unidades", "pct"] as const, "unidades"),
    pct: numero(pm.pct, 0.1),
    desc: opcao(pm.desc, ["sim", "nao"] as const, "nao"),
  };
  const ar = ehObj(o.area) ? o.area : {};
  e.area = { modo: opcao(ar.modo, ["total", "comum"] as const, "total"), total: numero(ar.total, 0), comum: numero(ar.comum, 0) };
  nums(e.obra, o.obra);
  nums(e.custos, o.custos);
  nums(e.vendas, o.vendas);
  const k = ehObj(o.capital) ? o.capital : {};
  for (const c of [
    "aporteEf",
    "scpJuros",
    "scpPrazo",
    "scpCarencia",
    "fundoJuros",
    "fundoLimite",
    "pctFundo",
    "fundoCarencia",
    "tma",
  ] as const)
    e.capital[c] = numero(k[c], e.capital[c]);
  e.capital.scpContagem = opcao(k.scpContagem, ["1o", "cada"] as const, "1o");
  e.capital.quitar = opcao(k.quitar, ["sim", "nao"] as const, "nao");
  const s = ehObj(o.sel) ? o.sel : {};
  e.sel = {
    venda: opcao(s.venda, ["lento", "base", "rapido"] as const, "base"),
    custo: opcao(s.custo, ["base", "ot", "pe"] as const, "base"),
    preco: opcao(s.preco, ["base", "ot", "pe"] as const, "base"),
  };
  return e;
}

type PermEf = { tipo: "nenhuma" } | { tipo: "fisica" | "financeira"; modo: "unidades" | "pct"; pct: number; desc: "sim" | "nao" };

export function permEf(S: Estudo): PermEf {
  const te = S.terreno;
  const pm = te.perm;
  if (te.forma === "compra") return { tipo: "nenhuma" };
  return { tipo: pm.tipo, modo: pm.modo, pct: Math.max(0, Math.min(1, pm.pct || 0)), desc: pm.desc };
}

export type Totais = ReturnType<typeof totais>;

export function totais(S: Estudo) {
  const t = {
    areaTot: 0,
    areaPerm: 0,
    vgvBruto: 0,
    vgvPerm: 0,
    un: 0,
    perm: 0,
    pF: 0,
    pctPerm: 0,
    areaConst: 0,
    areaComum: 0,
    aprov: 0,
    areaVenda: 0,
    vgvLiq: 0,
    preco: 0,
  };
  const pe = permEf(S);
  S.tip.forEach((r) => {
    const u = r.u || 0;
    const a = r.a || 0;
    const p = r.p || 0;
    const pm = pe.tipo === "fisica" && pe.modo === "unidades" ? Math.min(r.perm || 0, u) : 0;
    t.un += u;
    t.perm += pm;
    t.areaTot += u * a;
    t.areaPerm += pm * a;
    t.vgvBruto += u * a * p;
    t.vgvPerm += pm * a * p;
  });
  if (pe.tipo === "fisica" && pe.modo === "pct") {
    t.vgvPerm = t.vgvBruto * pe.pct;
    t.areaPerm = t.areaTot * pe.pct;
    t.perm = t.un * pe.pct;
  }
  if (pe.tipo === "financeira") t.pF = pe.pct;
  t.pctPerm = t.vgvBruto ? (t.pF > 0 ? t.pF : t.vgvPerm / t.vgvBruto) : 0;
  const ar = S.area;
  t.areaConst = ar.modo === "comum" ? t.areaTot + (ar.comum || 0) : ar.total || 0;
  t.areaComum = t.areaConst - t.areaTot;
  t.aprov = t.areaConst > 0 ? t.areaTot / t.areaConst : 0;
  t.areaVenda = t.areaTot - t.areaPerm;
  t.vgvLiq = t.vgvBruto - t.vgvPerm;
  t.preco = t.areaVenda ? t.vgvLiq / t.areaVenda : 0;
  return t;
}

export function custoBase(S: Estudo, t: Totais): number {
  const o = S.obra;
  return t.areaTot * (o.custoPriv || 0) + Math.max(0, t.areaComum) * (o.custoComum || 0) + (o.extra || 0);
}

/** Premissas do motor a partir do estudo (igual a `params` do protótipo). */
export function premissas(S: Estudo): Premissas {
  const t = totais(S);
  const o = S.obra;
  const c = S.custos;
  const v = S.vendas;
  const k = S.capital;
  const te = S.terreno;
  const compra = te.forma === "permuta" ? 0 : te.compra;
  const pe = permEf(S);
  return {
    areaVenda: t.areaVenda,
    preco: t.preco,
    custoObraBase: custoBase(S, t),
    varCustoOt: o.varOt,
    varCustoPe: o.varPe,
    varPreco: v.varPreco,
    lanc: Math.max(0, Math.round(o.lanc)),
    obra: Math.max(1, Math.round(o.prazo)),
    durLento: v.durLento,
    durBase: v.durBase,
    durRapido: v.durRapido,
    entrada: v.entrada,
    parcelas: v.parcelas,
    reforcos: v.reforcos,
    chaves: v.chaves,
    pos: v.pos,
    posMeses: Math.round(v.posMeses),
    ipca: v.ipca,
    atualiz: v.atualiz,
    pctFundo: k.pctFundo,
    fundoJuros: k.fundoJuros,
    fundoLimite: k.fundoLimite,
    fundoCarencia: k.fundoCarencia,
    scpJuros: k.scpJuros,
    scpCarencia: k.scpCarencia,
    scpPrazo: k.scpPrazo,
    scpPrimeiro: 1,
    scpContagem: k.scpContagem,
    quitarFundo: k.quitar === "sim",
    mktLanc: c.mktLanc,
    mkt: c.mkt,
    taxaAdm: c.taxaAdm,
    taxasPct: c.taxasPct || 0,
    aporteEf: k.aporteEf,
    tmaAA: k.tma,
    preObra: c.taxas + c.projetos + compra + te.itbi + te.outorga + te.comissao,
    infra: c.infra,
    admObra: c.admObra,
    impostos: c.imp,
    corretagem: c.corret,
    fundoPos: c.fundoPos,
    permutaFin: t.pF,
    descTaxa: pe.tipo === "financeira" && pe.desc === "sim",
    vpTerreno: te.vp,
  };
}

/** Etapas do estudo: 0 Projeto, 1 Produto, 2 Terreno, 3 Obra e custos, 4 Vendas, 5 Capital, 6 Resultado. */
export const ETAPAS = ["Projeto", "Produto", "Terreno", "Obra e custos", "Vendas", "Capital", "Resultado"] as const;

export type Pendencia = { st: number; sev: "imp" | "obs"; m: string };

export function pendencias(S: Estudo): Pendencia[] {
  let L: Pendencia[] = [];
  const t = totais(S);
  const o = S.obra;
  const v = S.vendas;
  const k = S.capital;
  const te = S.terreno;
  const c = S.custos;
  const I = (st: number, m: string) => L.push({ st, sev: "imp", m });
  const O = (st: number, m: string) => L.push({ st, sev: "obs", m });
  if (t.areaTot > 0 && S.area.modo === "total" && !(S.area.total > 0))
    I(1, "Informe a área total construída (ou troque para informar a área comum).");
  else if (t.areaTot > 0 && t.areaComum < -0.005)
    I(1, "A área total construída é menor que a área privativa. Confira os números.");
  if (!(t.areaVenda > 0)) I(1, "Mix de produto vazio ou sem unidades à venda — sem VGV não há o que analisar.");
  else if (!(t.preco > 0)) I(1, "Informe o preço por m² de cada tipologia.");
  const pe = permEf(S);
  if (pe.tipo === "fisica" && pe.modo === "unidades" && S.tip.some((r) => (r.perm || 0) > (r.u || 0)))
    I(2, "Há mais unidades permutadas do que unidades na tipologia.");
  if (te.forma === "permuta" || te.forma === "mista") {
    if (pe.tipo === "fisica" && pe.modo === "unidades" && !(t.vgvPerm > 0))
      I(2, "Marque quantas unidades vão para o dono do terreno — ou informe a permuta em porcentagem.");
    if (pe.tipo !== "nenhuma" && (pe.modo === "pct" || pe.tipo === "financeira") && !(pe.pct > 0))
      I(2, "Informe a porcentagem da permuta.");
    if (pe.tipo !== "nenhuma" && (pe.modo === "pct" || pe.tipo === "financeira") && (S.terreno.perm.pct || 0) >= 1)
      I(2, "A permuta precisa ficar abaixo de 100% do VGV.");
    if ((t.vgvPerm > 0 || t.pF > 0) && !(te.vp > 0))
      O(2, "Sem o valor de mercado do terreno não dá para calcular o retorno do terrenista.");
  }
  if (te.forma !== "permuta" && !(te.compra > 0)) I(2, "Terreno sem valor de compra informado.");
  if (!(o.prazo >= 1)) I(3, "Prazo de obra não informado.");
  if (!(o.lanc >= 1)) I(3, "Informe a duração do lançamento (pelo menos 1 mês).");
  if (!(custoBase(S, t) > 0)) I(3, "Custo de obra zerado — informe o custo por m² da área privativa e da área comum.");
  if (t.areaComum > 0 && !(o.custoComum > 0)) O(3, "Há área comum, mas o custo por m² dela está zerado.");
  if (!(c.taxaAdm > 0)) O(3, "Taxa de administração/incorporação não informada.");
  if (!(c.mkt > 0)) O(3, "Marketing não informado.");
  if (!(c.corret > 0)) O(3, "Corretagem não informada.");
  const soma = v.entrada + v.parcelas + v.reforcos + v.chaves + v.pos;
  if (Math.abs(soma - 1) > 0.0005) I(4, "A política de pagamento soma " + pc(soma, 1) + " — precisa fechar 100%.");
  if (v.pos > 0 && !(v.posMeses >= 1)) I(4, "Pós-chaves informado, mas sem o número de parcelas.");
  [v.durLento, v.durBase, v.durRapido].forEach((d) => {
    if (!(d >= 1 && d <= 60)) I(4, "A duração das vendas precisa ficar entre 1 e 60 meses.");
  });
  if (!(k.tma > 0)) I(5, "TMA não informada — sem taxa mínima de atratividade o VPL não tem significado.");
  if (!(k.scpPrazo >= 1)) I(5, "Informe o prazo do investidor SCP.");
  if (!(k.fundoLimite > 0)) O(5, "Sem limite do Fundo/banco: o motor não consegue refinanciar o SCP.");
  const visto = new Set<string>();
  L = L.filter((x) => {
    const kk = x.st + x.m;
    if (visto.has(kk)) return false;
    visto.add(kk);
    return true;
  });
  return L;
}

export type Veredito = { c: "good" | "warn" | "bad"; h: string; t: string };

export function veredito(S: Estudo, r: Resultado | null, bloqueado: boolean): Veredito {
  const tma = S.capital.tma;
  if (bloqueado)
    return {
      c: "warn",
      h: "Ainda não dá para concluir",
      t: "Há pendências que impedem a conclusão. Resolva as marcadas em vermelho abaixo e os números passam a valer.",
    };
  if (!r) return { c: "warn", h: "Sem resultado", t: "Preencha as telas anteriores." };
  if (r.lucro <= 0)
    return {
      c: "bad",
      h: "Não é viável nessas premissas",
      t:
        "O lucro do estudo fica em " +
        brl(r.lucro) +
        ": a receita não cobre custos e juros. Teste um preço maior, custo de obra menor ou venda mais rápida.",
    };
  if (r.vpl < 0 || (r.mtirA != null && r.mtirA < tma))
    return {
      c: "warn",
      h: "Dá lucro, mas não remunera a sua TMA",
      t:
        "O estudo termina com " +
        brl(r.lucro) +
        " de lucro (" +
        pc(r.margem, 1) +
        " da receita), porém o retorno do capital do incorporador fica abaixo dos " +
        pc(tma, 1) +
        " ao ano que você exige. Pelo critério da TMA, o dinheiro renderia mais em outra aplicação.",
    };
  return {
    c: "good",
    h: "Viável nessas premissas",
    t:
      "Lucro de " +
      brl(r.lucro) +
      " (" +
      pc(r.margem, 1) +
      " da receita), acima da TMA de " +
      pc(tma, 1) +
      " ao ano. O incorporador coloca " +
      brl(r.I17) +
      " e a maior dívida acumulada chega a " +
      mi(r.picoExp) +
      ".",
  };
}
