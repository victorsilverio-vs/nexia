import dados from "./municipios.json";

/**
 * Municípios brasileiros por estado (5.570, lista do IBGE via pacote "estados-cidades", licença MIT).
 * Usada no dossiê para a cidade sair escrita sempre do mesmo jeito.
 */
const MUNICIPIOS = dados as Record<string, string[]>;

export function cidadesDe(uf: unknown): string[] {
  return typeof uf === "string" ? (MUNICIPIOS[uf] ?? []) : [];
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Acha na lista a cidade correspondente a um texto digitado à mão ("brasilia" → "Brasília"). */
export function cidadeDaLista(uf: unknown, texto: unknown): string | undefined {
  if (typeof texto !== "string" || !texto.trim()) return undefined;
  const alvo = semAcento(texto);
  return cidadesDe(uf).find((c) => semAcento(c) === alvo);
}

const TODAS = new Set(Object.values(MUNICIPIOS).flat());

/**
 * Valor final da cidade, conferido com o estado: a da lista quando há correspondência; vazio quando é
 * cidade de outro estado (o membro trocou o estado); o texto antigo quando foi digitado à mão.
 */
export function ajustarCidade(uf: unknown, valor: unknown): string | undefined {
  if (typeof valor !== "string" || !valor.trim()) return undefined;
  const lista = cidadesDe(uf);
  if (lista.includes(valor)) return valor;
  const correspondente = cidadeDaLista(uf, valor);
  if (correspondente) return correspondente;
  if (TODAS.has(valor)) return undefined;
  return valor;
}
