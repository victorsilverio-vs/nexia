/** Regras e rótulos da execução do plano de ação (puros, testáveis). */

export const STATUS_ITEM = ["a_fazer", "feito_membro", "confirmado", "devolvido"] as const;
export type StatusItem = (typeof STATUS_ITEM)[number];

export const ROTULO_STATUS: Record<StatusItem, string> = {
  a_fazer: "A fazer",
  feito_membro: "Aguardando confirmação",
  confirmado: "Confirmado",
  devolvido: "Devolvido para ajuste",
};

export const TIPOS_NOTA = ["observacao", "duvida", "necessidade"] as const;
export type TipoNota = (typeof TIPOS_NOTA)[number];

export const ROTULO_NOTA: Record<TipoNota, string> = {
  observacao: "Observação",
  duvida: "Dúvida",
  necessidade: "Necessidade",
};

export function ehStatus(v: unknown): v is StatusItem {
  return typeof v === "string" && (STATUS_ITEM as readonly string[]).includes(v);
}

export function ehTipoNota(v: unknown): v is TipoNota {
  return typeof v === "string" && (TIPOS_NOTA as readonly string[]).includes(v);
}

/** O membro pode marcar "concluí"? (não depois de confirmado, nem se já está aguardando) */
export function podeConcluir(s: StatusItem): boolean {
  return s === "a_fazer" || s === "devolvido";
}

/** O membro pode desfazer o "concluí"? Só enquanto ninguém revisou. */
export function podeDesfazer(s: StatusItem): boolean {
  return s === "feito_membro";
}

/** Evidências e notas novas: liberadas até a confirmação. */
export function aceitaEvidencia(s: StatusItem): boolean {
  return s !== "confirmado";
}

export type Progresso = { total: number; confirmados: number; aguardando: number; devolvidos: number; pct: number };

export function progresso(status: StatusItem[]): Progresso {
  const total = status.length;
  const confirmados = status.filter((s) => s === "confirmado").length;
  return {
    total,
    confirmados,
    aguardando: status.filter((s) => s === "feito_membro").length,
    devolvidos: status.filter((s) => s === "devolvido").length,
    pct: total ? Math.round((confirmados / total) * 100) : 0,
  };
}

/** Link de evidência: só http(s), com tamanho limitado. Devolve null se inválido. */
export function limparUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t.length > 1000) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export const ID_ITEM = /^[a-z0-9-]{4,40}$/i;

export function dataCurta(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
