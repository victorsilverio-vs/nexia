import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Pessoa = { id: string; nome: string; papel: string };
export type Indicado = {
  perfilId: string | null;
  nome: string;
  papel: string | null;
  origem: string;
  desde: string;
  situacao: "contando" | "sem_pagamento_em_dia" | "aguardando_pagamento";
};
export type DadosIndicacao = {
  indicadoPor: (Pessoa & { origem: string; em: string }) | null;
  indicados: Indicado[];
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
    supabase.rpc("indicados_de", { p_perfil: perfilId }),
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
    indicados: ((feitas ?? []) as Record<string, string | null>[]).map((f) => ({
      perfilId: f.perfil_id,
      nome: f.nome ?? "Sem nome",
      papel: f.papel,
      origem: f.origem ?? "equipe",
      desde: f.desde ?? "",
      situacao: f.situacao as Indicado["situacao"],
    })),
    candidatos: todos.filter((p) => p.id !== perfilId),
  };
}
