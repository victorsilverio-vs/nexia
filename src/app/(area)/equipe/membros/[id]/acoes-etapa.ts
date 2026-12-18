"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ID = /^[0-9a-f-]{36}$/i;

/** Admin define a etapa da jornada do membro (nula = automática, pela etapa dos empreendimentos). */
export async function definirEtapaDoMembro(
  membroId: string,
  etapa: number | null,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "admin") return { ok: false, erro: "Só o admin define a etapa do membro." };
  if (!ID.test(membroId) || (etapa !== null && (!Number.isInteger(etapa) || etapa < 1 || etapa > 7)))
    return { ok: false, erro: "Etapa inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("definir_etapa_do_membro", { p_membro: membroId, p_etapa: etapa });
  if (error) return { ok: false, erro: "Não conseguimos mudar a etapa. Tente de novo." };
  revalidatePath(`/equipe/membros/${membroId}`);
  return { ok: true };
}
