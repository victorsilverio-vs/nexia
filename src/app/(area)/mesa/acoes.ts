"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };
const ID = /^[0-9a-f-]{36}$/i;

function revalidar() {
  revalidatePath("/mesa");
  revalidatePath("/equipe/pendencias");
  revalidatePath("/");
}

/** Resolver ou recusar. Admin: qualquer pendência; equipe: só as delegadas a ela (o RLS confere). */
export async function concluirPendencia(
  id: string,
  status: "resolvida" | "recusada" | "aberta",
  resposta: string,
): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel === "membro") return { ok: false, erro: "Seu perfil não pode fazer isso." };
  if (!ID.test(id) || !["resolvida", "recusada", "aberta"].includes(status)) return { ok: false, erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("pendencias")
    .update({ status, resposta: resposta.trim().slice(0, 2000) || null })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. A pendência ainda está com você?" };
  revalidar();
  return { ok: true, mensagem: status === "aberta" ? "Reaberta." : status === "resolvida" ? "Resolvida." : "Recusada." };
}

/** Delegar a alguém da equipe (ou trazer de volta para o admin, com null). Só o admin (o banco confere). */
export async function delegarPendencia(id: string, para: string | null): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "admin") return { ok: false, erro: "Só o admin delega." };
  if (!ID.test(id) || (para !== null && !ID.test(para))) return { ok: false, erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  if (para) {
    const { data: destino } = await supabase.from("perfis").select("papel").eq("id", para).maybeSingle();
    if (destino?.papel !== "equipe" && destino?.papel !== "admin") return { ok: false, erro: "Escolha alguém da equipe." };
  }
  const { data, error } = await supabase.from("pendencias").update({ atribuida_a: para }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos delegar." };
  revalidar();
  return { ok: true, mensagem: para ? "Delegada." : "Voltou para a sua Mesa." };
}
