"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { TIPOS_CONSENTIMENTO, type TipoConsentimento } from "@/lib/dossie/perguntas";
import { limparSecao, pendencias, type Respostas } from "@/lib/dossie/validacao";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { aposEnvioDoDossie } from "@/lib/empreendimentos/servidor";
import { gerarRascunho } from "@/lib/planejamento/servidor";

export type ResultadoAcao = { ok: true } | { ok: false; erro: string };

const ERRO_TRAVADO = "Seu dossiê já foi enviado. Para corrigir algo, fale com a equipe NEXIA.";

/** Salva uma seção do dossiê (substitui as respostas daquela seção). */
export async function salvarSecao(secaoId: string, valores: unknown): Promise<ResultadoAcao> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (usuario.papel === "parceiro") return { ok: false, erro: "O dossiê é dos membros. Parceiros preenchem o perfil do Hub." };

  let limpos;
  try {
    limpos = limparSecao(secaoId, valores, usuario.id);
  } catch {
    return { ok: false, erro: "Seção inválida." };
  }

  const supabase = await criarClienteServidor();
  const { data: dossie, error: erroLeitura } = await supabase
    .from("dossies")
    .select("respostas, status")
    .eq("membro_id", usuario.id)
    .maybeSingle();

  if (erroLeitura) return { ok: false, erro: "Não conseguimos salvar agora. Tentaremos de novo." };
  if (!dossie) return { ok: false, erro: "Dossiê não encontrado." };
  if (dossie.status !== "rascunho") return { ok: false, erro: ERRO_TRAVADO };

  const respostas = { ...((dossie.respostas as Respostas) ?? {}), [secaoId]: limpos };
  const { data: atualizado, error } = await supabase
    .from("dossies")
    .update({ respostas })
    .eq("membro_id", usuario.id)
    .select("membro_id");

  if (error) return { ok: false, erro: "Não conseguimos salvar agora. Tentaremos de novo." };
  // RLS bloqueia sem erro (0 linhas) se o dossiê foi enviado entre a leitura e a gravação.
  if (!atualizado?.length) return { ok: false, erro: ERRO_TRAVADO };
  return { ok: true };
}

export async function registrarConsentimento(
  tipo: TipoConsentimento,
  aceito: boolean,
  opcao: "com_nome" | "anonimo" | null = null,
): Promise<ResultadoAcao> {
  if (!TIPOS_CONSENTIMENTO.some((c) => c.tipo === tipo) || typeof aceito !== "boolean") {
    return { ok: false, erro: "Consentimento inválido." };
  }
  const opcaoValida = tipo === "mapa" && aceito && (opcao === "com_nome" || opcao === "anonimo") ? opcao : null;
  if (tipo === "mapa" && aceito && !opcaoValida) return { ok: false, erro: "Escolha como exibir no mapa." };
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (usuario.papel === "parceiro") return { ok: false, erro: "O dossiê é dos membros. Parceiros preenchem o perfil do Hub." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("consentimentos").insert({ tipo, aceito, opcao: opcaoValida });
  if (error) return { ok: false, erro: "Não conseguimos registrar agora. Tente de novo." };
  return { ok: true };
}

export async function enviarDossie(): Promise<ResultadoAcao> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (usuario.papel === "parceiro") return { ok: false, erro: "O dossiê é dos membros. Parceiros preenchem o perfil do Hub." };

  const supabase = await criarClienteServidor();
  const { data: dossie } = await supabase.from("dossies").select("respostas, status").eq("membro_id", usuario.id).maybeSingle();

  if (!dossie) return { ok: false, erro: "Dossiê não encontrado." };
  if (dossie.status !== "rascunho") return { ok: false, erro: ERRO_TRAVADO };
  if (pendencias((dossie.respostas as Respostas) ?? {}).length) {
    return { ok: false, erro: "Ainda há perguntas obrigatórias sem resposta." };
  }

  const { error } = await supabase.rpc("enviar_dossie");
  if (error) {
    if (error.message.includes("LGPD"))
      return { ok: false, erro: "Para enviar, aceite o Termo de Adesão e a Política de Privacidade." };
    return { ok: false, erro: "Não conseguimos enviar agora. Tente de novo em instantes." };
  }

  try {
    await aposEnvioDoDossie(usuario.id, usuario.nome, (dossie.respostas as Respostas) ?? {});
  } catch {
    console.error("[dossiê] falha nos passos após o envio");
  }
  // Rascunho do planejamento pela IA, em segundo plano (não trava o envio; sem IA, o Victor monta à mão).
  after(() => gerarRascunho(usuario.id));

  revalidatePath("/dossie");
  revalidatePath("/");
  return { ok: true };
}

/** Registra que o membro abriu a agenda da conversa com o Victor. É uma por membro: o botão some depois. */
export async function registrarConversa(): Promise<ResultadoAcao> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "membro") return { ok: false, erro: "Sem permissão." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("registrar_conversa_agendada");
  if (error) return { ok: false, erro: "Não conseguimos registrar agora." };
  revalidatePath("/dossie");
  revalidatePath("/");
  return { ok: true };
}

/** O membro quer ser parceiro do Hub de Negócios: registra a candidatura (a conversa com o Victor é a entrevista). */
export async function candidatarAoHub(): Promise<ResultadoAcao> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "membro") return { ok: false, erro: "Sem permissão." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("candidatar_ao_hub");
  if (error) return { ok: false, erro: "Não conseguimos registrar agora. Tente de novo em instantes." };
  revalidatePath("/dossie");
  revalidatePath("/");
  revalidatePath("/equipe");
  return { ok: true };
}
