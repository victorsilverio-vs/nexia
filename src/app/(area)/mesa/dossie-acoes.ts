"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { limparSecao, type Respostas } from "@/lib/dossie/validacao";
import { criarEmpreendimentosDoDossie } from "@/lib/empreendimentos/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type ResultadoAcao = { ok: true } | { ok: false; erro: string };
const ID = /^[0-9a-f-]{36}$/i;

/** O admin edita uma seção do dossiê de um membro (inclusive enviado), na reunião de onboarding. */
export async function salvarSecaoComoAdmin(membroId: string, secaoId: string, valores: unknown): Promise<ResultadoAcao> {
  const usuario = await obterUsuarioAtual();
  if (usuario?.papel !== "admin") return { ok: false, erro: "Só o admin edita o dossiê de um membro." };
  if (!ID.test(membroId)) return { ok: false, erro: "Membro inválido." };

  let limpos;
  try {
    limpos = limparSecao(secaoId, valores, membroId);
  } catch {
    return { ok: false, erro: "Seção inválida." };
  }

  const supabase = await criarClienteServidor();
  const { data: dossie } = await supabase.from("dossies").select("respostas, status").eq("membro_id", membroId).maybeSingle();
  if (!dossie) return { ok: false, erro: "Dossiê não encontrado." };
  const respostas: Respostas = { ...((dossie.respostas as Respostas) ?? {}), [secaoId]: limpos };
  const { data, error } = await supabase.from("dossies").update({ respostas }).eq("membro_id", membroId).select("membro_id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. Tentaremos de novo." };

  // Empreendimento novo informado na reunião já vira empreendimento na plataforma.
  if (secaoId === "empreendimentos" && dossie.status === "enviado") {
    const { data: perfil } = await supabase.from("perfis").select("nome").eq("id", membroId).maybeSingle();
    await criarEmpreendimentosDoDossie(membroId, perfil?.nome ?? "", respostas).catch(() =>
      console.error("[dossiê] falha ao criar empreendimentos na edição do admin"),
    );
  }
  revalidatePath(`/equipe/membros/${membroId}`);
  return { ok: true };
}
