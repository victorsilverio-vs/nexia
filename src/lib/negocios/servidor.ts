import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarClienteServico, servicoConfigurado } from "@/lib/supabase/servico";
import type { StatusNegocio } from "./regras";

export const BUCKET_NEGOCIOS = "negocios";

export type Negocio = {
  id: string;
  prestador_id: string;
  indicador_id: string | null;
  indicador_informado: string | null;
  registrado_por: string | null;
  indicado_em: string;
  cliente_nome: string;
  cliente_contato: string | null;
  servico: string;
  descricao: string | null;
  status: StatusNegocio;
  status_em: string;
  motivo_perda: string | null;
  valor_fechado: number | null;
  fechado_em: string | null;
  comprovante: string | null;
  percentual_manual: number | null;
  percentual_taxa: number | null;
  parte_indicador_pct: number | null;
  conferido_em: string | null;
  criado_em: string;
  reuniao_em: string | null;
  previsao_recebimento: string | null;
  recorrente: boolean;
  percentual_proposto: number | null;
  motivo_proposta: string | null;
  proposta_status: "pendente" | "aceita" | "recusada" | null;
  proposta_comentario: string | null;
  visto_prestador_em: string | null;
  cliente_membro_id: string | null;
  cliente_aceite: "pendente" | "aceito" | "recusado" | null;
};

const COLUNAS =
  "id, prestador_id, indicador_id, indicador_informado, registrado_por, indicado_em, cliente_nome, cliente_contato, servico, descricao, " +
  "status, status_em, motivo_perda, valor_fechado, fechado_em, comprovante, percentual_manual, percentual_taxa, parte_indicador_pct, conferido_em, criado_em, " +
  "reuniao_em, previsao_recebimento, recorrente, percentual_proposto, motivo_proposta, proposta_status, proposta_comentario, visto_prestador_em, " +
  "cliente_membro_id, cliente_aceite";

const numero = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function normalizar(l: Record<string, unknown>): Negocio {
  return {
    ...(l as unknown as Negocio),
    valor_fechado: numero(l.valor_fechado),
    percentual_manual: numero(l.percentual_manual),
    percentual_taxa: numero(l.percentual_taxa),
    parte_indicador_pct: numero(l.parte_indicador_pct),
    percentual_proposto: numero(l.percentual_proposto),
    recorrente: Boolean(l.recorrente),
  };
}

/** Negócios que a pessoa enxerga (o RLS filtra: prestador, indicador, quem registrou ou equipe). */
export async function listarNegocios(supabase: SupabaseClient): Promise<Negocio[]> {
  const { data } = await supabase.from("negocios").select(COLUNAS).order("status_em", { ascending: false }).limit(500);
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(normalizar);
}

export async function carregarNegocio(supabase: SupabaseClient, id: string): Promise<Negocio | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.from("negocios").select(COLUNAS).eq("id", id).maybeSingle();
  return data ? normalizar(data as unknown as Record<string, unknown>) : null;
}

/**
 * Nomes de quem aparece nos negócios que a pessoa já pode ver (os ids vêm de linhas filtradas pelo RLS).
 * Parceiro aparece pelo nome do Hub. Lido pelo servidor porque membro e parceiro não leem perfis alheios.
 */
export async function nomesDePessoas(ids: (string | null)[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter((i): i is string => Boolean(i)))];
  const nomes = new Map<string, string>();
  if (!unicos.length || !servicoConfigurado()) return nomes;
  const db = criarClienteServico();
  const [{ data: perfis }, { data: parceiros }] = await Promise.all([
    db.from("perfis").select("id, nome").in("id", unicos),
    db.from("parceiros").select("perfil_id, nome_publico").in("perfil_id", unicos),
  ]);
  for (const p of perfis ?? []) nomes.set(p.id, p.nome || "Sem nome");
  for (const p of parceiros ?? []) if (p.nome_publico?.trim()) nomes.set(p.perfil_id, p.nome_publico);
  return nomes;
}

/** E-mail e nome de uma pessoa, para avisos (só no servidor). */
export async function contatoDe(id: string): Promise<{ nome: string; email: string } | null> {
  if (!servicoConfigurado()) return null;
  const { data } = await criarClienteServico().from("perfis").select("nome, email").eq("id", id).maybeSingle();
  return data?.email ? { nome: data.nome ?? "", email: data.email } : null;
}

/** Serviços da Matriz Comercial aceita da própria pessoa (sugestões no formulário). */
export async function servicosDaMinhaMatriz(supabase: SupabaseClient, perfilId: string): Promise<string[]> {
  const { data } = await supabase
    .from("acordos_comerciais")
    .select("linhas")
    .eq("perfil_id", perfilId)
    .eq("status", "aceito")
    .order("versao", { ascending: false })
    .limit(1)
    .maybeSingle();
  const linhas = Array.isArray(data?.linhas) ? (data.linhas as { servico?: unknown }[]) : [];
  return linhas.map((l) => (typeof l.servico === "string" ? l.servico : "")).filter(Boolean);
}

/** Membros e parceiros para os campos da equipe (parceiro pelo nome do Hub). Só equipe/admin leem todos os perfis. */
export async function pessoasParaEquipe(supabase: SupabaseClient): Promise<{ id: string; nome: string }[]> {
  const [{ data: perfis }, { data: parceiros }] = await Promise.all([
    supabase.from("perfis").select("id, nome, papel").in("papel", ["membro", "parceiro"]),
    supabase.from("parceiros").select("perfil_id, nome_publico"),
  ]);
  const publico = new Map((parceiros ?? []).map((p) => [p.perfil_id, p.nome_publico?.trim()]));
  return (perfis ?? [])
    .map((p) => ({ id: p.id, nome: `${publico.get(p.id) || p.nome || "Sem nome"} (${p.papel})` }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Membros que podem ser indicados como cliente (só nomes). Chamar com o cliente de serviço. */
export async function membrosParaCliente(servico: SupabaseClient, excluir: string): Promise<{ id: string; nome: string }[]> {
  const { data } = await servico.from("perfis").select("id, nome").eq("papel", "membro").neq("id", excluir);
  return ((data ?? []) as { id: string; nome: string | null }[])
    .filter((p) => p.nome?.trim())
    .map((p) => ({ id: p.id, nome: p.nome!.trim() }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export type IndicacaoComoCliente = {
  id: string;
  servico: string;
  indicado_em: string;
  aceite: "aceito";
  indicador: string;
  prestador: string;
  status: string;
  /** Quando quem atende aceitou (a partir daí o membro acompanha). */
  aceito_em: string | null;
};

export type PassoComoCliente = { em: string; passo: string; reuniao_em: string | null };

/**
 * Indicações em que a pessoa é o cliente, já aceitas por quem atende, com os passos do negócio
 * (só o passo e a data: nada de valores ou comissão).
 */
export async function indicacoesComoCliente(
  supabase: SupabaseClient,
): Promise<(IndicacaoComoCliente & { passos: PassoComoCliente[] })[]> {
  const [{ data }, { data: passos }] = await Promise.all([
    supabase.rpc("indicacoes_como_cliente"),
    supabase.rpc("andamento_como_cliente"),
  ]);
  const porNegocio = new Map<string, PassoComoCliente[]>();
  for (const p of (passos ?? []) as (PassoComoCliente & { negocio_id: string })[]) {
    const l = porNegocio.get(p.negocio_id) ?? [];
    l.push({ em: p.em, passo: p.passo, reuniao_em: p.reuniao_em });
    porNegocio.set(p.negocio_id, l);
  }
  return ((data ?? []) as IndicacaoComoCliente[]).map((x) => ({ ...x, passos: porNegocio.get(x.id) ?? [] }));
}

export type RecebimentoLinha = { id: string; negocio_id: string; valor: number; recebido_em: string };

/** Recebimentos do cliente dos negócios dados (o RLS filtra pelo que a pessoa vê). */
export async function recebimentosDe(supabase: SupabaseClient, ids: string[]): Promise<Map<string, RecebimentoLinha[]>> {
  const mapa = new Map<string, RecebimentoLinha[]>();
  if (!ids.length) return mapa;
  const { data } = await supabase
    .from("negocios_recebimentos")
    .select("id, negocio_id, valor, recebido_em")
    .in("negocio_id", ids)
    .order("recebido_em");
  for (const l of (data ?? []) as { id: string; negocio_id: string; valor: unknown; recebido_em: string }[]) {
    const lista = mapa.get(l.negocio_id) ?? [];
    lista.push({ ...l, valor: Number(l.valor) });
    mapa.set(l.negocio_id, lista);
  }
  return mapa;
}

/** Soma dos Pix de comissão já registrados por negócio (o que a pessoa enxerga pelo RLS). */
export async function pagosDe(
  supabase: SupabaseClient,
  ids: string[],
): Promise<Map<string, { total: number; indicador: number }>> {
  const mapa = new Map<string, { total: number; indicador: number }>();
  if (!ids.length) return mapa;
  const { data } = await supabase.from("negocios_pagamentos").select("negocio_id, destino, valor").in("negocio_id", ids);
  for (const l of (data ?? []) as { negocio_id: string; destino: string; valor: unknown }[]) {
    const a = mapa.get(l.negocio_id) ?? { total: 0, indicador: 0 };
    a.total += Number(l.valor);
    if (l.destino === "indicador") a.indicador += Number(l.valor);
    mapa.set(l.negocio_id, a);
  }
  return mapa;
}

export type EventoLinha = { id: string; tipo: string; dados: Record<string, unknown>; autor_id: string | null; em: string };

/** Linha do tempo de um negócio (o RLS esconde de quem indicou a negociação de taxa). */
export async function linhaDoTempo(supabase: SupabaseClient, id: string): Promise<EventoLinha[]> {
  const { data } = await supabase
    .from("negocios_eventos")
    .select("id, tipo, dados, autor_id, em")
    .eq("negocio_id", id)
    .order("em", { ascending: false })
    .limit(200);
  return (data ?? []) as EventoLinha[];
}

/** Indicações que a pessoa recebeu e ainda não abriu (marca de "novo" no menu e no início). */
export async function contarIndicacoesNovas(supabase: SupabaseClient, perfilId: string): Promise<number> {
  const { count } = await supabase
    .from("negocios")
    .select("id", { count: "exact", head: true })
    .eq("prestador_id", perfilId)
    .is("visto_prestador_em", null)
    .neq("status", "perdido");
  return count ?? 0;
}

/** Perfil que representa a VS nos negócios (o admin mais antigo). */
export async function perfilVS(supabase: SupabaseClient): Promise<string | null> {
  const { data } = await supabase.rpc("perfil_vs");
  return typeof data === "string" ? data : null;
}
