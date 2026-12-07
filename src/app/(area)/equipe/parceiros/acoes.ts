"use server";

import { revalidatePath } from "next/cache";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { separarEmails } from "@/lib/parceiros/esperados";
import { perfilCompleto, type LinhaParceiro } from "@/lib/parceiros/perfil";
import { criarClienteServico } from "@/lib/supabase/servico";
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
    return {
      ok: false,
      erro: "O perfil está incompleto (serviços, região, descrição e um contato). Peça ao parceiro para completar.",
    };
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

export type ResultadoEsperados = { ok: true; mensagem: string } | { ok: false; erro: string };

/** Anota e-mails de parceiros que vão pagar o link da turma fundadora (sem criar conta nem mandar convite). */
export async function anotarEsperados(_a: ResultadoEsperados | null, fd: FormData): Promise<ResultadoEsperados> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeCadastrarMembros(usuario.papel)) return { ok: false, erro: "Seu perfil não pode fazer isso." };
  const { validos, invalidos } = separarEmails(String(fd.get("emails") ?? "").slice(0, 20000));
  if (!validos.length)
    return {
      ok: false,
      erro: invalidos.length ? `E-mail inválido: ${invalidos.slice(0, 3).join(", ")}` : "Cole pelo menos um e-mail.",
    };
  if (validos.length > 200) return { ok: false, erro: "No máximo 200 e-mails por vez." };
  const supabase = await criarClienteServidor();
  const { data: contas } = await supabase.from("perfis").select("email, papel").in("email", validos);
  const comConta = new Map((contas ?? []).map((c) => [String(c.email).toLowerCase(), c.papel]));
  const novos = validos.filter((e) => !comConta.has(e));
  if (novos.length) {
    const { error } = await supabase.from("parceiros_esperados").upsert(
      novos.map((email) => ({ email })),
      { onConflict: "email", ignoreDuplicates: true },
    );
    if (error) {
      console.error("[parceiros] falha ao anotar esperados", { codigo: error.code });
      return { ok: false, erro: "Não conseguimos salvar agora. Tente de novo." };
    }
  }
  revalidatePath("/equipe/parceiros");
  const partes = [`${novos.length} e-mail(s) anotado(s).`];
  const jaMembros = [...comConta].filter(([, p]) => p !== "parceiro").map(([e]) => e);
  if (jaMembros.length) partes.push(`Já têm conta como membro (mude o papel na ficha): ${jaMembros.join(", ")}.`);
  if (comConta.size - jaMembros.length) partes.push(`${comConta.size - jaMembros.length} já é(são) parceiro(s).`);
  if (invalidos.length) partes.push(`Ignorados por formato inválido: ${invalidos.join(", ")}.`);
  return { ok: true, mensagem: partes.join(" ") };
}

export async function removerEsperado(email: string): Promise<ResultadoEsperados> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeCadastrarMembros(usuario.papel)) return { ok: false, erro: "Seu perfil não pode fazer isso." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("parceiros_esperados").delete().eq("email", email);
  if (error) return { ok: false, erro: "Não conseguimos remover agora." };
  revalidatePath("/equipe/parceiros");
  return { ok: true, mensagem: "Removido." };
}

/**
 * Só o admin: quem entrou como parceiro por engano (ex.: pagou o link de parceiro isento) passa a ser membro.
 * A assinatura fica como está (sem cobrança): para cobrar, lance "começar a cobrança" na ficha de membro.
 * Parceiro visível no Hub precisa sair do Hub antes.
 */
export async function tornarMembro(perfilId: string): Promise<ResultadoHub> {
  const usuario = await obterUsuarioAtual();
  if (usuario?.papel !== "admin") return { ok: false, erro: "Só o admin muda o papel." };
  if (!/^[0-9a-f-]{36}$/i.test(perfilId)) return { ok: false, erro: "Parceiro inválido." };
  const supabase = await criarClienteServidor();
  const { data: perfil } = await supabase.from("perfis").select("papel").eq("id", perfilId).maybeSingle();
  if (perfil?.papel !== "parceiro") return { ok: false, erro: "Esta pessoa não é parceiro." };
  const { data: hub } = await supabase.from("parceiros").select("visivel").eq("perfil_id", perfilId).maybeSingle();
  if (hub?.visivel) return { ok: false, erro: "Tire do Hub antes de mudar para membro." };

  const { error } = await supabase.from("perfis").update({ papel: "membro" }).eq("id", perfilId);
  if (error) {
    console.error("[parceiros] falha ao mudar para membro", { codigo: error.code });
    return { ok: false, erro: "Não conseguimos mudar agora. Tente de novo." };
  }
  // Perfil do Hub ainda não publicado deixa de fazer sentido.
  if (hub) await criarClienteServico().from("parceiros").delete().eq("perfil_id", perfilId);
  revalidatePath("/equipe/parceiros");
  revalidatePath("/equipe");
  return { ok: true, mensagem: "Agora é membro." };
}
