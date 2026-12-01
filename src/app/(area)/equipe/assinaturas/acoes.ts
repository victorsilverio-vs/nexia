"use server";

import { revalidatePath } from "next/cache";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { reprocessarEvento } from "@/lib/asaas/processar";
import { origemDoSite } from "@/lib/site";

export type ResultadoReprocessar = { ok: boolean; mensagem: string };

export async function reprocessar(eventoId: string): Promise<ResultadoReprocessar> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeCadastrarMembros(usuario.papel)) return { ok: false, mensagem: "Seu perfil não pode fazer isso." };
  if (typeof eventoId !== "string" || !eventoId || eventoId.length > 200) return { ok: false, mensagem: "Aviso inválido." };

  const r = await reprocessarEvento(eventoId, `${await origemDoSite()}/entrar`);
  revalidatePath("/equipe/assinaturas");
  revalidatePath("/equipe");
  return { ok: r.ok, mensagem: r.resultado };
}
