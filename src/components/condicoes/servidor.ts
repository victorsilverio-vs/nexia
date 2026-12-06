import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CondicaoNaFicha } from "./quadro";

/** Condições da mensalidade de uma pessoa, mais novas primeiro, com o nome de quem lançou. */
export async function carregarCondicoes(supabase: SupabaseClient, perfilId: string): Promise<CondicaoNaFicha[]> {
  const { data } = await supabase
    .from("condicoes_mensalidade")
    .select(
      "id, tipo, percentual, valor, desde, ate, motivo, criado_em, cancelada_em, aplicada_em, erro, criador:perfis!condicoes_mensalidade_criado_por_fkey(nome)",
    )
    .eq("perfil_id", perfilId)
    .order("criado_em", { ascending: false });
  return (data ?? []).map((c) => {
    const criador = c.criador as unknown as { nome: string | null } | { nome: string | null }[] | null;
    const um = Array.isArray(criador) ? criador[0] : criador;
    return {
      ...(c as unknown as CondicaoNaFicha),
      percentual: c.percentual === null ? null : Number(c.percentual),
      valor: c.valor === null ? null : Number(c.valor),
      criador: um?.nome ?? null,
    };
  });
}
