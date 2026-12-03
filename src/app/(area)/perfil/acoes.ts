"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { paraLinha, validarPerfilParceiro } from "@/lib/parceiros/perfil";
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
