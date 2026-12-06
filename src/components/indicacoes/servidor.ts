import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Pessoa = { id: string; nome: string; papel: string };
export type DadosIndicacao = {
  indicadoPor: (Pessoa & { origem: string; em: string }) | null;
  indicou: Pessoa[];
  candidatos: Pessoa[];
};

/** Indicação de assinatura vista da ficha (equipe/admin): quem indicou a pessoa e quem ela indicou. */
export async function carregarIndicacao(supabase: SupabaseClient, perfilId: string): Promise<DadosIndicacao> {
  const [{ data: dela }, { data: feitas }, { data: pessoas }] = await Promise.all([
    supabase
      .from("indicacoes_assinatura")
      .select("indicador_id, origem, registrado_em")
      .eq("indicado_id", perfilId)
      .maybeSingle(),
    supabase.from("indicacoes_assinatura").select("indicado_id").eq("indicador_id", perfilId),
    supabase.from("perfis").select("id, nome, email, papel").in("papel", ["membro", "parceiro"]).order("nome").limit(2000),
  ]);
  const todos = (pessoas ?? []).map((p) => ({
    id: p.id as string,
    nome: (p.nome || p.email || "Sem nome") as string,
    papel: p.papel as string,
  }));
  const porId = new Map(todos.map((p) => [p.id, p]));
  const indicador = dela ? porId.get(dela.indicador_id) : undefined;
  return {
    indicadoPor: dela && indicador ? { ...indicador, origem: dela.origem, em: dela.registrado_em } : null,
    indicou: (feitas ?? []).flatMap((f) => (porId.get(f.indicado_id) ? [porId.get(f.indicado_id)!] : [])),
    candidatos: todos.filter((p) => p.id !== perfilId),
  };
}
