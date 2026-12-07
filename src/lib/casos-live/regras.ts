/**
 * Casos para a Live (regras puras, testadas). O membro candidata; o admin decide na Mesa.
 */
import { dataBrasilia } from "@/lib/assinatura/virada";

export const EXPOSICAO = {
  com_nome: "Pode mostrar com o meu nome",
  sem_identificar: "Pode mostrar, sem me identificar nem o empreendimento",
  so_victor: "Só para o Victor (não mostrar aos outros membros)",
} as const;
export type Exposicao = keyof typeof EXPOSICAO;

export const STATUS_CASO = {
  enviado: "Em análise",
  agendado: "Vai para a Live",
  depois: "Fica para uma próxima",
  recusado: "Não cabe na Live",
  apresentado: "Apresentado",
} as const;
export type StatusCaso = keyof typeof STATUS_CASO;

/** Decisões que o admin toma sobre um pedido. */
export const DECISOES: StatusCaso[] = ["agendado", "depois", "recusado", "apresentado"];

export type CasoLive = {
  id: string;
  membro_id: string;
  empreendimento_id: string | null;
  titulo: string;
  pedido: string;
  duvida: string;
  exposicao: Exposicao;
  status: StatusCaso;
  data_live: string | null;
  resposta: string | null;
  criado_em: string;
};

export type NovoCaso =
  | { ok: true; titulo: string; pedido: string; duvida: string; exposicao: Exposicao; empreendimento_id: string | null }
  | { ok: false; erro: string };

export function lerCaso(c: {
  titulo: string;
  pedido: string;
  duvida: string;
  exposicao: string;
  empreendimento: string;
}): NovoCaso {
  const titulo = c.titulo.trim();
  const pedido = c.pedido.trim();
  const duvida = c.duvida.trim();
  if (titulo.length < 3 || titulo.length > 150) return { ok: false, erro: "Dê um título ao caso (3 a 150 caracteres)." };
  if (pedido.length < 10 || pedido.length > 3000)
    return { ok: false, erro: "Conte o caso: o que é, onde está e em que pé está (10 a 3.000 caracteres)." };
  if (duvida.length < 5 || duvida.length > 1000) return { ok: false, erro: "Escreva a dúvida principal (5 a 1.000 caracteres)." };
  if (!(c.exposicao in EXPOSICAO)) return { ok: false, erro: "Escolha como o caso pode aparecer na Live." };
  const emp = c.empreendimento.trim();
  if (emp && !/^[0-9a-f-]{36}$/i.test(emp)) return { ok: false, erro: "Empreendimento inválido." };
  return { ok: true, titulo, pedido, duvida, exposicao: c.exposicao as Exposicao, empreendimento_id: emp || null };
}

export type Decisao =
  | { ok: true; status: StatusCaso; data_live: string | null; resposta: string | null }
  | { ok: false; erro: string };

/** Confere a decisão do admin. Agendado precisa de data da Live a partir de hoje. */
export function lerDecisao(c: { status: string; data: string; resposta: string }, agora = new Date()): Decisao {
  const status = c.status as StatusCaso;
  if (!DECISOES.includes(status)) return { ok: false, erro: "Escolha a decisão." };
  const resposta = c.resposta.trim();
  if (resposta.length > 2000) return { ok: false, erro: "Resposta com até 2.000 caracteres." };
  if (status === "agendado") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.data)) return { ok: false, erro: "Escolha a data da Live." };
    if (c.data < dataBrasilia(agora)) return { ok: false, erro: "A data da Live já passou." };
    return { ok: true, status, data_live: c.data, resposta: resposta || null };
  }
  if (status !== "apresentado" && !resposta) return { ok: false, erro: "Escreva uma resposta curta para o membro." };
  return { ok: true, status, data_live: status === "apresentado" ? c.data || null : null, resposta: resposta || null };
}

/** Frase da decisão para o membro (tela e e-mail). */
export function fraseDecisao(status: StatusCaso, dataLive: string | null): string {
  const data = dataLive ? dataLive.split("-").reverse().join("/") : null;
  if (status === "agendado") return `Seu caso vai para a Live${data ? ` de ${data.slice(0, 5)}` : ""}, quarta às 18h.`;
  if (status === "depois") return "Seu caso fica para uma próxima Live.";
  if (status === "recusado") return "Seu caso não cabe na Live desta vez.";
  if (status === "apresentado") return "Seu caso foi apresentado na Live.";
  return "Seu pedido está em análise.";
}
