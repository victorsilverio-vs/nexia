"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailConviteEmpreendimento, emailRespostaConviteEmpreendimento } from "@/lib/email/modelos";
import { origemDoSite } from "@/lib/site";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { Resultado } from "./acoes";

// Quem pode o quê é o banco que decide (RLS e funções): o dono e a equipe convidam e removem;
// o convidado responde; quem participa sai e comenta. Aqui só validamos a entrada e avisamos por e-mail.

const ID = /^[0-9a-f-]{36}$/i;
const PAPEIS = ["socio", "parceiro_projeto", "titular"] as const;

async function contato(id: string | null) {
  if (!id) return null;
  const { data } = await criarClienteServico().from("perfis").select("nome, email").eq("id", id).maybeSingle();
  return data;
}

export async function convidarParticipante(
  empreendimentoId: string,
  convidadoId: string,
  papelBruto: string,
  mensagemBruta: string,
): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (!ID.test(empreendimentoId) || !ID.test(convidadoId)) return { ok: false, erro: "Escolha um nome da lista." };
  const papel = PAPEIS.includes(papelBruto as (typeof PAPEIS)[number]) ? papelBruto : "socio";
  const mensagem =
    String(mensagemBruta ?? "")
      .trim()
      .slice(0, 500) || null;

  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("empreendimentos_convites").insert({
    empreendimento_id: empreendimentoId,
    convidado_id: convidadoId,
    convidado_por: usuario.id,
    papel,
    mensagem,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, erro: "Esta pessoa já participa ou já tem um convite esperando resposta." };
    if (error.code === "23514") return { ok: false, erro: error.message };
    return { ok: false, erro: "Só quem criou o empreendimento convida participantes." };
  }

  const { data: emp } = await supabase.from("empreendimentos").select("nome").eq("id", empreendimentoId).maybeSingle();
  const pessoa = await contato(convidadoId);
  if (pessoa?.email && emp) {
    const { assunto, html } = emailConviteEmpreendimento(
      pessoa.nome ?? "",
      usuario.nome || "Um membro da NEXIA",
      emp.nome,
      `${await origemDoSite()}/#convites`,
    );
    after(() => enviarEmail(pessoa.email, assunto, html));
  }
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  return { ok: true, mensagem: "Convite enviado. A pessoa recebe um e-mail e responde na plataforma." };
}

export async function cancelarConvite(empreendimentoId: string, conviteId: string): Promise<Resultado> {
  if (!ID.test(empreendimentoId) || !ID.test(conviteId)) return { ok: false, erro: "Convite inválido." };
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("empreendimentos_convites").delete().eq("id", conviteId).select("id");
  if (!data?.length) return { ok: false, erro: "Não conseguimos cancelar." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  return { ok: true };
}

export async function responderConvite(conviteId: string, aceitar: boolean): Promise<Resultado & { empreendimentoId?: string }> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (!ID.test(conviteId)) return { ok: false, erro: "Convite inválido." };
  const supabase = await criarClienteServidor();
  const { data: empreendimentoId, error } = await supabase.rpc("responder_convite_empreendimento", {
    p_convite: conviteId,
    p_aceitar: aceitar,
  });
  if (error || !empreendimentoId) return { ok: false, erro: "Este convite não está mais disponível." };

  const db = criarClienteServico();
  const [{ data: convite }, { data: emp }] = await Promise.all([
    db.from("empreendimentos_convites").select("convidado_por").eq("id", conviteId).maybeSingle(),
    db.from("empreendimentos").select("nome").eq("id", empreendimentoId).maybeSingle(),
  ]);
  const quem = await contato(convite?.convidado_por ?? null);
  if (quem?.email && emp) {
    const { assunto, html } = emailRespostaConviteEmpreendimento(
      quem.nome ?? "",
      usuario.nome || "A pessoa convidada",
      emp.nome,
      aceitar,
      `${await origemDoSite()}/empreendimentos/${empreendimentoId}`,
    );
    after(() => enviarEmail(quem.email, assunto, html));
  }
  revalidatePath("/");
  revalidatePath("/empreendimentos");
  return aceitar
    ? { ok: true, mensagem: "Pronto: você agora participa deste empreendimento.", empreendimentoId }
    : { ok: true, mensagem: "Convite recusado." };
}

/** Remove um participante (o dono e a equipe) ou sai do empreendimento (a própria pessoa). */
export async function removerDoEmpreendimento(empreendimentoId: string, membroId: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (!ID.test(empreendimentoId) || !ID.test(membroId)) return { ok: false, erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("participacoes")
    .delete()
    .eq("empreendimento_id", empreendimentoId)
    .eq("membro_id", membroId)
    .select("membro_id");
  if (!data?.length) return { ok: false, erro: "Não conseguimos remover. Quem criou o empreendimento não sai dele." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  revalidatePath("/empreendimentos");
  return { ok: true };
}

export async function comentar(empreendimentoId: string, textoBruto: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  const texto = String(textoBruto ?? "")
    .trim()
    .slice(0, 2000);
  if (!ID.test(empreendimentoId) || !texto) return { ok: false, erro: "Escreva o comentário." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("empreendimentos_comentarios")
    .insert({ empreendimento_id: empreendimentoId, autor_id: usuario.id, texto });
  if (error) return { ok: false, erro: "Não conseguimos salvar o comentário." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  return { ok: true };
}

export async function apagarComentario(empreendimentoId: string, comentarioId: string): Promise<Resultado> {
  if (!ID.test(empreendimentoId) || !ID.test(comentarioId)) return { ok: false, erro: "Comentário inválido." };
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("empreendimentos_comentarios").delete().eq("id", comentarioId).select("id");
  if (!data?.length) return { ok: false, erro: "Não conseguimos apagar." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  return { ok: true };
}

/** Só o admin troca o dono, e só para quem já participa (o banco confere). */
export async function definirDono(empreendimentoId: string, membroId: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (usuario?.papel !== "admin") return { ok: false, erro: "Só o admin troca o dono." };
  if (!ID.test(empreendimentoId) || !ID.test(membroId)) return { ok: false, erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("empreendimentos")
    .update({ dono_id: membroId })
    .eq("id", empreendimentoId)
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos trocar. O dono precisa participar." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  return { ok: true, mensagem: "Dono atualizado." };
}
