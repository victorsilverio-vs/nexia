"use server";

import { revalidatePath } from "next/cache";
import { validarAcordo } from "@/lib/acordos/acordo";
import { carregarAcordo } from "@/lib/acordos/servidor";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailAcordoParaAceite } from "@/lib/email/modelos";
import { origemDoSite } from "@/lib/site";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type EstadoAcordo = { ok: true; mensagem: string } | { ok: false; erro: string; erros?: Record<string, string> } | null;

const SEM_PERMISSAO = "Seu perfil não pode fazer isso.";

async function exigirEquipe() {
  const usuario = await obterUsuarioAtual();
  return usuario && podeCadastrarMembros(usuario.papel) ? usuario : null;
}

function revalidar(perfilId: string) {
  revalidatePath(`/equipe/membros/${perfilId}`);
  revalidatePath(`/equipe/parceiros/${perfilId}`);
  revalidatePath("/equipe/acordos");
  revalidatePath("/acordos");
}

/** Cria (nova versão) ou atualiza o rascunho do acordo de uma pessoa. */
export async function salvarRascunho(perfilId: string, acordoId: string | null, fd: FormData): Promise<EstadoAcordo> {
  if (!(await exigirEquipe())) return { ok: false, erro: SEM_PERMISSAO };
  if (!/^[0-9a-f-]{36}$/i.test(perfilId)) return { ok: false, erro: "Pessoa inválida." };
  const r = validarAcordo(fd);
  if (!r.ok) return { ok: false, erro: r.erro, erros: r.erros };

  const supabase = await criarClienteServidor();
  const campos = { linhas: r.linhas, condicoes: r.condicoes || null };
  if (acordoId) {
    const atual = await carregarAcordo(supabase, acordoId);
    if (!atual || atual.perfilId !== perfilId || atual.status !== "rascunho") {
      return { ok: false, erro: "Este acordo não é mais um rascunho. Recarregue a página." };
    }
    const { error } = await supabase.from("acordos_comerciais").update(campos).eq("id", acordoId);
    if (error) return { ok: false, erro: "Não conseguimos salvar agora. Tente de novo." };
  } else {
    const { data: ultimo } = await supabase
      .from("acordos_comerciais")
      .select("versao, status")
      .eq("perfil_id", perfilId)
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (ultimo?.status === "rascunho") return { ok: false, erro: "Já existe um rascunho. Edite o rascunho atual." };
    const { error } = await supabase
      .from("acordos_comerciais")
      .insert({ perfil_id: perfilId, versao: (ultimo?.versao ?? 0) + 1, ...campos });
    if (error) {
      console.error("[acordos] falha ao criar rascunho", { codigo: error.code });
      return { ok: false, erro: "Não conseguimos salvar agora. Tente de novo." };
    }
  }
  revalidar(perfilId);
  return { ok: true, mensagem: "Rascunho salvo. A pessoa ainda não vê: clique em Enviar para aceite." };
}

/** Rascunho → enviado: a pessoa passa a ver e recebe o aviso por e-mail. */
export async function enviarParaAceite(acordoId: string): Promise<EstadoAcordo> {
  if (!(await exigirEquipe())) return { ok: false, erro: SEM_PERMISSAO };
  const supabase = await criarClienteServidor();
  const acordo = await carregarAcordo(supabase, acordoId);
  if (!acordo || acordo.status !== "rascunho") return { ok: false, erro: "Só um rascunho pode ser enviado." };
  if (!acordo.linhas.length && !acordo.condicoes) return { ok: false, erro: "O acordo está vazio." };

  // Outro acordo esperando aceite sai de cena: vale o mais novo.
  await supabase
    .from("acordos_comerciais")
    .update({ status: "cancelado", encerrado_em: new Date().toISOString() })
    .eq("perfil_id", acordo.perfilId)
    .eq("status", "enviado");
  const { error } = await supabase
    .from("acordos_comerciais")
    .update({ status: "enviado", enviado_em: new Date().toISOString() })
    .eq("id", acordoId);
  if (error) return { ok: false, erro: "Não conseguimos enviar agora. Tente de novo." };

  const { data: perfil } = await supabase.from("perfis").select("nome, email").eq("id", acordo.perfilId).maybeSingle();
  let aviso = "";
  if (perfil?.email) {
    const { assunto, html } = emailAcordoParaAceite(perfil.nome ?? "", `${await origemDoSite()}/acordos`, acordo.versao);
    const envio = await enviarEmail(perfil.email, assunto, html);
    if (!envio.enviado) aviso = " O e-mail de aviso não saiu: avise a pessoa pelo WhatsApp.";
  }
  revalidar(acordo.perfilId);
  return { ok: true, mensagem: `Enviado para aceite.${aviso}` };
}

/** Enviado → rascunho (para corrigir antes do aceite). */
export async function recolherAcordo(acordoId: string): Promise<EstadoAcordo> {
  if (!(await exigirEquipe())) return { ok: false, erro: SEM_PERMISSAO };
  const supabase = await criarClienteServidor();
  const acordo = await carregarAcordo(supabase, acordoId);
  if (!acordo || acordo.status !== "enviado") return { ok: false, erro: "Só um acordo esperando aceite pode voltar a rascunho." };
  const { error } = await supabase.from("acordos_comerciais").update({ status: "rascunho", enviado_em: null }).eq("id", acordoId);
  if (error) return { ok: false, erro: "Não conseguimos agora. Tente de novo." };
  revalidar(acordo.perfilId);
  return { ok: true, mensagem: "Voltou a rascunho. A pessoa deixa de ver até você enviar de novo." };
}

/** Encerra um acordo aceito (volta a valer o padrão do Termo) ou cancela um envio. */
export async function cancelarAcordo(acordoId: string): Promise<EstadoAcordo> {
  if (!(await exigirEquipe())) return { ok: false, erro: SEM_PERMISSAO };
  const supabase = await criarClienteServidor();
  const acordo = await carregarAcordo(supabase, acordoId);
  if (!acordo || !["enviado", "aceito"].includes(acordo.status))
    return { ok: false, erro: "Este acordo não pode ser cancelado." };
  const { error } = await supabase
    .from("acordos_comerciais")
    .update({ status: "cancelado", encerrado_em: new Date().toISOString() })
    .eq("id", acordoId);
  if (error) return { ok: false, erro: "Não conseguimos agora. Tente de novo." };
  revalidar(acordo.perfilId);
  return { ok: true, mensagem: "Acordo cancelado." };
}

export async function apagarRascunho(acordoId: string): Promise<EstadoAcordo> {
  if (!(await exigirEquipe())) return { ok: false, erro: SEM_PERMISSAO };
  const supabase = await criarClienteServidor();
  const acordo = await carregarAcordo(supabase, acordoId);
  if (!acordo || acordo.status !== "rascunho") return { ok: false, erro: "Só rascunhos podem ser apagados." };
  const { error } = await supabase.from("acordos_comerciais").delete().eq("id", acordoId);
  if (error) return { ok: false, erro: "Não conseguimos agora. Tente de novo." };
  revalidar(acordo.perfilId);
  return { ok: true, mensagem: "Rascunho apagado." };
}
