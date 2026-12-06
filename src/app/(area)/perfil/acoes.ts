"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { BUCKET_LOGO, paraLinha, validarPerfilParceiro } from "@/lib/parceiros/perfil";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type EstadoPerfil = { ok: true } | { ok: false; erro: string; erros?: Record<string, string> } | null;

/** O parceiro salva o próprio perfil do Hub. A visibilidade quem decide é a equipe. */
export async function salvarPerfilParceiro(_anterior: EstadoPerfil, fd: FormData): Promise<EstadoPerfil> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "parceiro") return { ok: false, erro: "Seu perfil não pode fazer isso." };

  const r = validarPerfilParceiro(fd);
  if (!r.ok) return { ok: false, erro: "Confira os campos destacados.", erros: r.erros };

  const supabase = await criarClienteServidor();
  const campos = paraLinha(r.perfil);
  const { data: atualizados, error: erroUpdate } = await supabase
    .from("parceiros")
    .update(campos)
    .eq("perfil_id", usuario.id)
    .select("perfil_id");
  const { error } = atualizados?.length
    ? { error: erroUpdate }
    : await supabase.from("parceiros").insert({ perfil_id: usuario.id, ...campos });
  if (error) {
    console.error("[parceiros] falha ao salvar perfil", { codigo: error.code });
    return { ok: false, erro: "Não conseguimos salvar agora. Tente de novo." };
  }
  revalidatePath("/perfil");
  revalidatePath("/parceiros");
  revalidatePath("/");
  return { ok: true };
}

export type ResultadoLogo = { ok: true } | { ok: false; erro: string };

/**
 * Guarda a logo já enviada ao Storage (ou tira, com `caminho` nulo) e apaga a anterior. A pasta é conferida aqui
 * e no banco. Sem perfil no Hub ainda, cria a linha só com a logo.
 */
export async function salvarLogoParceiro(caminho: string | null): Promise<ResultadoLogo> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "parceiro") return { ok: false, erro: "Seu perfil não pode fazer isso." };
  if (caminho !== null && (!caminho.startsWith(`${usuario.id}/logo-`) || caminho.length > 300 || caminho.includes("..")))
    return { ok: false, erro: "Arquivo inválido." };

  const supabase = await criarClienteServidor();
  const { data: atual } = await supabase.from("parceiros").select("logo").eq("perfil_id", usuario.id).maybeSingle();
  const { error } = atual
    ? await supabase.from("parceiros").update({ logo: caminho }).eq("perfil_id", usuario.id)
    : await supabase.from("parceiros").insert({ perfil_id: usuario.id, logo: caminho });
  if (error) {
    if (caminho) await supabase.storage.from(BUCKET_LOGO).remove([caminho]);
    console.error("[parceiros] falha ao salvar logo", { codigo: error.code });
    return { ok: false, erro: "Não conseguimos salvar a logo. Tente de novo." };
  }
  if (atual?.logo && atual.logo !== caminho) await supabase.storage.from(BUCKET_LOGO).remove([atual.logo]);
  revalidatePath("/perfil");
  revalidatePath("/parceiros");
  return { ok: true };
}
