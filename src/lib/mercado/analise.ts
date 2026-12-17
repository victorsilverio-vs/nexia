/**
 * Análise de mercado feita pela IA: ela pesquisa e, onde não acha dado, estima, sempre dizendo o que é
 * pesquisa e o que é estimativa. Nada fica sem resposta. O membro afina respondendo às perguntas da IA
 * (ou dizendo que não sabe) e pede a análise de novo. Os números da IA só chegam à viabilidade depois que
 * o membro os leva para a conclusão e conclui o estudo (a VS não valida).
 */
import { TIPOLOGIAS_MERCADO, novoId, type TipologiaMercado } from "./estudo";

export const NIVEIS = { alta: "Alta", media: "Média", baixa: "Baixa" } as const;
export type Nivel = keyof typeof NIVEIS;

export const BASES = { pesquisa: "Pesquisa", estimativa: "Estimativa da IA" } as const;
export type Base = keyof typeof BASES;

export const VEREDITOS = {
  sustenta: "O preço se sustenta",
  acima: "Acima do que a região paga",
  abaixo: "Abaixo do que a região paga",
  sem_preco: "Sem preço informado",
} as const;
export type Veredito = keyof typeof VEREDITOS;

/** Leitura da IA para uma tipologia na região. Preços em R$/m² privativo; vendas em unidades por mês por empreendimento. */
export type LeituraTipologia = {
  tipologia: TipologiaMercado;
  precoM2Min: number | null;
  precoM2Max: number | null;
  precoM2Provavel: number | null;
  areaMin: number | null;
  areaMax: number | null;
  ticketMin: number | null;
  ticketMax: number | null;
  vendasMes: number | null;
  oferta: Nivel | "";
  demanda: Nivel | "";
  base: Base;
  confianca: Nivel;
  comentario: string;
};

/** O produto que o membro imaginou, confrontado com o mercado. */
export type Confronto = {
  produto: string;
  precoPensadoM2: number | null;
  faixaMin: number | null;
  faixaMax: number | null;
  veredito: Veredito;
  comentario: string;
};

export type Alternativa = { produto: string; porque: string; sugestao: string };

export type RecomendacaoIA = {
  tipologia: TipologiaMercado | "";
  area: number | null;
  precoM2: number | null;
  vendasMes: number | null;
  /** Frações do preço (0,1 = 10%). */
  pagamento: {
    entrada: number | null;
    mensais: number | null;
    reforcos: number | null;
    chaves: number | null;
    pos: number | null;
  };
  porque: string;
};

export type Analise = {
  /** Data e hora em que a IA terminou (ISO). */
  geradaEm: string;
  resumo: string;
  publico: string;
  demanda: string;
  mercado: LeituraTipologia[];
  seuProduto: Confronto[];
  alternativas: Alternativa[];
  recomendacao: RecomendacaoIA | null;
  fontes: string[];
  /** Quantas respostas às perguntas de afinação a IA levou em conta. */
  respostasUsadas: number;
};

/** Pergunta da IA para afinar a análise. Resposta vazia = ainda não respondeu; naoSei = a IA segue com estimativa. */
export type Afinacao = { id: string; pergunta: string; porque: string; resposta: string; naoSei: boolean };

export const MAX_AFINACAO = 20;

// ---------- validação (resposta da IA e dado salvo no banco) ----------

const ehObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const txt = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const pos = (x: unknown, max = 1e10): number | null => (typeof x === "number" && isFinite(x) && x > 0 && x <= max ? x : null);
const fracao = (x: unknown): number | null => (typeof x === "number" && isFinite(x) && x >= 0 && x <= 1 ? x : null);
const de = <T extends string>(x: unknown, o: Record<T, string>): T | "" => (typeof x === "string" && x in o ? (x as T) : "");
const lista = (x: unknown, max: number) => (Array.isArray(x) ? x.slice(0, max) : []);
const tipologia = (x: unknown) => de(x, TIPOLOGIAS_MERCADO);

/** Garante mínimo ≤ provável ≤ máximo quando os três existem (a IA às vezes inverte). */
function ordenar(min: number | null, max: number | null): [number | null, number | null] {
  return min !== null && max !== null && min > max ? [max, min] : [min, max];
}

function leitura(x: unknown): LeituraTipologia | null {
  if (!ehObj(x)) return null;
  const t = tipologia(x.tipologia);
  if (!t) return null;
  const [precoM2Min, precoM2Max] = ordenar(pos(x.precoM2Min, 1e6), pos(x.precoM2Max, 1e6));
  const [areaMin, areaMax] = ordenar(pos(x.areaMin, 1e6), pos(x.areaMax, 1e6));
  const [ticketMin, ticketMax] = ordenar(pos(x.ticketMin), pos(x.ticketMax));
  return {
    tipologia: t,
    precoM2Min,
    precoM2Max,
    precoM2Provavel: pos(x.precoM2Provavel, 1e6),
    areaMin,
    areaMax,
    ticketMin,
    ticketMax,
    vendasMes: pos(x.vendasMes, 1e4),
    oferta: de(x.oferta, NIVEIS),
    demanda: de(x.demanda, NIVEIS),
    base: de(x.base, BASES) || "estimativa",
    confianca: de(x.confianca, NIVEIS) || "baixa",
    comentario: txt(x.comentario, 800),
  };
}

function confronto(x: unknown): Confronto | null {
  if (!ehObj(x)) return null;
  const produto = txt(x.produto, 200);
  if (!produto) return null;
  const [faixaMin, faixaMax] = ordenar(pos(x.faixaMin, 1e6), pos(x.faixaMax, 1e6));
  return {
    produto,
    precoPensadoM2: pos(x.precoPensadoM2, 1e6),
    faixaMin,
    faixaMax,
    veredito: de(x.veredito, VEREDITOS) || "sem_preco",
    comentario: txt(x.comentario, 800),
  };
}

function alternativa(x: unknown): Alternativa | null {
  if (!ehObj(x)) return null;
  const produto = txt(x.produto, 200);
  return produto ? { produto, porque: txt(x.porque, 800), sugestao: txt(x.sugestao, 400) } : null;
}

function recomendacao(x: unknown): RecomendacaoIA | null {
  if (!ehObj(x)) return null;
  const p = ehObj(x.pagamento) ? x.pagamento : {};
  const r: RecomendacaoIA = {
    tipologia: tipologia(x.tipologia),
    area: pos(x.area, 1e6),
    precoM2: pos(x.precoM2, 1e6),
    vendasMes: pos(x.vendasMes, 1e4),
    pagamento: {
      entrada: fracao(p.entrada),
      mensais: fracao(p.mensais),
      reforcos: fracao(p.reforcos),
      chaves: fracao(p.chaves),
      pos: fracao(p.pos),
    },
    porque: txt(x.porque, 1000),
  };
  return r.tipologia || r.precoM2 ? r : null;
}

const notNull = <T>(v: T | null): v is T => v !== null;

export function normalizarAnalise(x: unknown): Analise | null {
  if (!ehObj(x)) return null;
  const geradaEm = typeof x.geradaEm === "string" && !isNaN(Date.parse(x.geradaEm)) ? x.geradaEm : "";
  const mercado = lista(x.mercado, 12).map(leitura).filter(notNull);
  const resumo = txt(x.resumo, 3000);
  if (!geradaEm || (!resumo && !mercado.length)) return null;
  return {
    geradaEm,
    resumo,
    publico: txt(x.publico, 2000),
    demanda: txt(x.demanda, 2000),
    mercado,
    seuProduto: lista(x.seuProduto, 12).map(confronto).filter(notNull),
    alternativas: lista(x.alternativas, 6).map(alternativa).filter(notNull),
    recomendacao: recomendacao(x.recomendacao),
    fontes: lista(x.fontes, 30)
      .map((f) => txt(f, 500))
      .filter((f) => /^https?:\/\//i.test(f)),
    respostasUsadas: typeof x.respostasUsadas === "number" && x.respostasUsadas >= 0 ? Math.floor(x.respostasUsadas) : 0,
  };
}

export function normalizarAfinacao(x: unknown): Afinacao[] {
  return lista(x, MAX_AFINACAO)
    .map((q): Afinacao | null => {
      if (!ehObj(q)) return null;
      const pergunta = txt(q.pergunta, 400);
      if (!pergunta) return null;
      return {
        id: typeof q.id === "string" && /^[\w-]{1,40}$/.test(q.id) ? q.id : novoId(),
        pergunta,
        porque: txt(q.porque, 400),
        resposta: txt(q.resposta, 2000),
        naoSei: q.naoSei === true,
      };
    })
    .filter(notNull);
}

/** Pergunta já tratada pelo membro: respondeu ou disse que não sabe. */
export const tratada = (q: Afinacao) => q.naoSei || q.resposta.trim() !== "";

/**
 * Junta as perguntas novas da IA às que o membro já tratou. As não tratadas saem (a IA refaz a lista a
 * cada análise) e as repetidas não entram de novo.
 */
export function juntarAfinacao(atuais: Afinacao[], novas: { pergunta: string; porque: string }[]): Afinacao[] {
  const feitas = atuais.filter(tratada);
  const vistas = new Set(feitas.map((q) => q.pergunta.toLowerCase()));
  const extras = novas
    .filter((q) => q.pergunta.trim() && !vistas.has(q.pergunta.trim().toLowerCase()))
    .map((q) => ({
      id: novoId(),
      pergunta: q.pergunta.trim().slice(0, 400),
      porque: q.porque.trim().slice(0, 400),
      resposta: "",
      naoSei: false,
    }));
  return [...feitas, ...extras].slice(-MAX_AFINACAO);
}

/** A leitura da IA para uma tipologia, se houver. */
export const leituraDe = (a: Analise | null, t: TipologiaMercado | "") =>
  a && t ? a.mercado.find((m) => m.tipologia === t) : undefined;

const arred = (v: number) => Math.round(v * 100) / 100;

/**
 * Forma de pagamento da IA em frações que somam exatamente 1 (a conclusão exige 100%). Se a IA não trouxe
 * nada ou trouxe algo muito longe de 100%, devolve nulo e o membro preenche.
 */
export function pagamentoFechado(p: RecomendacaoIA["pagamento"]): RecomendacaoIA["pagamento"] | null {
  const chaves = ["entrada", "mensais", "reforcos", "chaves", "pos"] as const;
  const soma = chaves.reduce((t, k) => t + (p[k] ?? 0), 0);
  if (soma < 0.8 || soma > 1.2) return null;
  const r = Object.fromEntries(
    chaves.map((k) => [k, p[k] === null ? null : arred((p[k] as number) / soma)]),
  ) as RecomendacaoIA["pagamento"];
  const maior = chaves.reduce((a, k) => ((r[k] ?? 0) > (r[a] ?? 0) ? k : a), chaves[0]);
  const resto = arred(1 - chaves.reduce((t, k) => t + (r[k] ?? 0), 0));
  r[maior] = arred((r[maior] ?? 0) + resto);
  return r;
}

/** Rascunho da conclusão a partir da análise: o membro revisa e conclui. */
export function conclusaoDaAnalise(a: Analise): {
  produto: { tipologia: TipologiaMercado | ""; area: number | null; precoM2: number | null } | null;
  pagamento: RecomendacaoIA["pagamento"] | null;
  velocidade: number | null;
  texto: string;
} {
  const r = a.recomendacao;
  return {
    produto:
      r && r.tipologia
        ? { tipologia: r.tipologia, area: r.area ? arred(r.area) : null, precoM2: r.precoM2 ? Math.round(r.precoM2) : null }
        : null,
    pagamento: r ? pagamentoFechado(r.pagamento) : null,
    velocidade: r?.vendasMes ? Math.round(r.vendasMes * 10) / 10 : null,
    texto: [a.resumo, r?.porque].filter(Boolean).join("\n\n").slice(0, 6000),
  };
}
