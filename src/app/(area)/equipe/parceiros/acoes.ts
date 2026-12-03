"use server";

import { revalidatePath } from "next/cache";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { perfilCompleto, type LinhaParceiro } from "@/lib/parceiros/perfil";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type ResultadoHub = { ok: true; mensagem: string } | { ok: false; erro: string };

/** Equipe ou admin publica (ou tira) o perfil do parceiro na vitrine dos membros. */
export async function definirVisivel(perfilId: string, visivel: boolean): Promise<ResultadoHub> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeCadastrarMembros(usuario.papel)) return { ok: false, erro: "Seu perfil não pode fazer isso." };
  if (!/^[0-9a-f-]{36}$/i.test(perfilId)) return { ok: false, erro: "Parceiro inválido." };

  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("parceiros").select("*").eq("perfil_id", perfilId).maybeSingle();
  if (!data) return { ok: false, erro: "O parceiro ainda não preencheu o perfil." };
  if (visivel && !perfilCompleto(data as LinhaParceiro)) {
    return { ok: false, erro: "O perfil está incompleto (serviços, região, descrição e um contato). Peça ao parceiro para completar." };
  }
  const { error } = await supabase.from("parceiros").update({ visivel }).eq("perfil_id", perfilId);
  if (error) {
    console.error("[parceiros] falha ao mudar visibilidade", { codigo: error.code });
    return { ok: false, erro: "Não conseguimos salvar agora. Tente de novo." };
  }
  revalidatePath(`/equipe/parceiros/${perfilId}`);
  revalidatePath("/equipe/parceiros");
  revalidatePath("/parceiros");
  return { ok: true, mensagem: visivel ? "Publicado no Hub: os membros já veem este parceiro." : "Retirado do Hub." };
}
