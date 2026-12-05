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
};

const COLUNAS =
  "id, prestador_id, indicador_id, indicador_informado, registrado_por, indicado_em, cliente_nome, cliente_contato, servico, descricao, " +
  "status, status_em, motivo_perda, valor_fechado, fechado_em, comprovante, percentual_manual, percentual_taxa, parte_indicador_pct, conferido_em, criado_em";

const numero = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function normalizar(l: Record<string, unknown>): Negocio {
  return {
    ...(l as unknown as Negocio),
    valor_fechado: numero(l.valor_fechado),
    percentual_manual: numero(l.percentual_manual),
    percentual_taxa: numero(l.percentual_taxa),
    parte_indicador_pct: numero(l.parte_indicador_pct),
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
