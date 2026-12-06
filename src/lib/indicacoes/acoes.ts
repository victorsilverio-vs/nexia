"use server";

import { revalidatePath } from "next/cache";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ID = /^[0-9a-f-]{36}$/i;
type Resultado = { ok: boolean; erro?: string };

function revalidar(perfilId: string) {
  revalidatePath(`/equipe/membros/${perfilId}`);
  revalidatePath(`/equipe/parceiros/${perfilId}`);
}

/** Equipe/admin registram quem indicou a pessoa (substitui o registro anterior, se houver). */
export async function registrarIndicadoPor(perfilId: string, indicadorId: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeCadastrarMembros(usuario.papel)) return { ok: false, erro: "Só a equipe registra indicações." };
  if (!ID.test(perfilId) || !ID.test(indicadorId)) return { ok: false, erro: "Escolha quem indicou." };
  if (perfilId === indicadorId) return { ok: false, erro: "A pessoa não pode indicar a si mesma." };
  const supabase = await criarClienteServidor();
  await supabase.from("indicacoes_assinatura").delete().eq("indicado_id", perfilId);
  const { error } = await supabase.from("indicacoes_assinatura").insert({ indicado_id: perfilId, indicador_id: indicadorId });
  if (error) return { ok: false, erro: "Não conseguimos registrar. Confira se as duas pessoas são membros ou parceiros." };
  revalidar(perfilId);
  return { ok: true };
}

export async function removerIndicadoPor(perfilId: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeCadastrarMembros(usuario.papel)) return { ok: false, erro: "Só a equipe registra indicações." };
  if (!ID.test(perfilId)) return { ok: false, erro: "Pessoa inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("indicacoes_assinatura").delete().eq("indicado_id", perfilId);
  if (error) return { ok: false, erro: "Não conseguimos remover. Tente de novo." };
  revalidar(perfilId);
  return { ok: true };
}
