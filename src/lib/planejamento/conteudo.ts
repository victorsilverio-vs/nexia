/** Formato do planejamento estratégico (texto). Os números ficam nas premissas/trajetória. */

/** Atividade do plano de ação. Sem prazo: o ritmo é combinado com o Victor (prazos antigos são ignorados). */
export type ItemAcao = { id: string; etapa: number; acao: string; responsavel: string };

export type Conteudo = {
  quemE: string;
  padraoVida: string;
  missao: string;
  visao: string;
  posicionamento: string;
  terrenos: string[];
  forcas: string[];
  fraquezas: string[];
  oportunidades: string[];
  ameacas: string[];
  leituraMeta: string;
  planoAcao: ItemAcao[];
  kpis: string[];
  monitoramento: string[];
};

export const CONTEUDO_VAZIO: Conteudo = {
  quemE: "",
  padraoVida: "",
  missao: "",
  visao: "",
  posicionamento: "",
  terrenos: [],
  forcas: [],
  fraquezas: [],
  oportunidades: [],
  ameacas: [],
  leituraMeta: "",
  planoAcao: [],
  kpis: [],
  monitoramento: [],
};

export const CAMPOS_TEXTO = ["quemE", "padraoVida", "missao", "visao", "posicionamento", "leituraMeta"] as const;
export const CAMPOS_LISTA = ["terrenos", "forcas", "fraquezas", "oportunidades", "ameacas", "kpis", "monitoramento"] as const;

const texto = (v: unknown, max = 4000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lista = (v: unknown) =>
  Array.isArray(v)
    ? v
        .map((x) => texto(x, 600))
        .filter(Boolean)
        .slice(0, 30)
    : typeof v === "string"
      ? linhas(v)
      : [];

/** Uma linha por item (para os campos de lista no editor). */
export function linhas(v: string): string[] {
  return v
    .split("\n")
    .map((l) => l.replace(/^\s*[-•●*]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 30);
}

let contador = 0;
export function novoIdItem(): string {
  contador = (contador + 1) % 1000;
  return `a${Date.now().toString(36)}${contador.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Aceita qualquer coisa (banco, IA, formulário) e devolve um conteúdo válido. */
export function normalizarConteudo(entrada: unknown): Conteudo {
  const e = (entrada && typeof entrada === "object" ? entrada : {}) as Record<string, unknown>;
  const c: Conteudo = { ...CONTEUDO_VAZIO };
  for (const k of CAMPOS_TEXTO) c[k] = texto(e[k]);
  for (const k of CAMPOS_LISTA) c[k] = lista(e[k]);
  const ids = new Set<string>();
  c.planoAcao = (Array.isArray(e.planoAcao) ? e.planoAcao : [])
    .map((i): ItemAcao | null => {
      const o = (i && typeof i === "object" ? i : {}) as Record<string, unknown>;
      const acao = texto(o.acao, 600);
      if (!acao) return null;
      const etapa = Math.round(Number(o.etapa));
      let id = typeof o.id === "string" && /^[a-z0-9-]{4,40}$/i.test(o.id) ? o.id : novoIdItem();
      if (ids.has(id)) id = novoIdItem();
      ids.add(id);
      return {
        id,
        etapa: etapa >= 1 && etapa <= 7 ? etapa : 1,
        acao,
        responsavel: texto(o.responsavel, 120),
      };
    })
    .filter((i): i is ItemAcao => i !== null)
    .slice(0, 40);
  return c;
}

export function conteudoVazio(c: Conteudo): boolean {
  return CAMPOS_TEXTO.every((k) => !c[k]) && CAMPOS_LISTA.every((k) => !c[k].length) && !c.planoAcao.length;
}
