"use server";

import { revalidatePath } from "next/cache";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailConvite } from "@/lib/email/modelos";
import { validarCadastro, validarPerfil } from "@/lib/membros/validacao";
import { origemDoSite } from "@/lib/site";
import { criarClienteServico, servicoConfigurado } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type EstadoCadastro =
  | { tipo: "inicial" }
  | { tipo: "erro"; mensagem: string; erros?: Record<string, string>; valores?: Record<string, string> }
  | {
      tipo: "ok";
      membroId: string;
      nome: string;
      emailEnviado: boolean;
      linkEntrar: string;
      aviso?: string;
      perfil: "membro" | "parceiro";
    };

export type ResultadoSimples = { ok: true; mensagem?: string } | { ok: false; erro: string };

const SEM_PERMISSAO = "Seu perfil não pode fazer isso.";

async function exigirEquipe() {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeCadastrarMembros(usuario.papel)) return null;
  return usuario;
}

/** Manda o e-mail de convite e registra o envio (ou a falha) em notificacoes. */
async function enviarConvite(membroId: string, nome: string, email: string, perfil: "membro" | "parceiro" = "membro") {
  const linkEntrar = `${await origemDoSite()}/entrar?email=${encodeURIComponent(email)}`;
  const { assunto, html } = emailConvite(nome, linkEntrar, perfil);
  const resultado = await enviarEmail(email, assunto, html);

  const servico = criarClienteServico();
  const { error: erroRegistro } = await servico.from("notificacoes").insert({
    destinatario_id: membroId,
    gatilho: "convite",
    canal: "email",
    enviada_em: resultado.enviado ? new Date().toISOString() : null,
    erro: resultado.enviado ? null : resultado.motivo,
  });
  if (erroRegistro) console.error("[convite] falha ao registrar notificação", { codigo: erroRegistro.code });

  return { emailEnviado: resultado.enviado, linkEntrar };
}

export async function cadastrarMembro(_anterior: EstadoCadastro, formData: FormData): Promise<EstadoCadastro> {
  const usuario = await exigirEquipe();
  if (!usuario) return { tipo: "erro", mensagem: SEM_PERMISSAO };

  // Devolvidos em caso de erro, para o formulário não perder o que foi digitado.
  const valores = Object.fromEntries(
    ["nome", "email", "whatsapp", "plano", "tipo"].map((c) => [c, String(formData.get(c) ?? "").slice(0, 200)]),
  );
  const validacao = validarCadastro(formData);
  if (!validacao.ok) return { tipo: "erro", mensagem: "Confira os campos destacados.", erros: validacao.erros, valores };
  const { nome, email, whatsapp, plano, tipo } = validacao.dados;

  if (!servicoConfigurado()) {
    return { tipo: "erro", mensagem: "Falta configurar a chave secreta do Supabase na Vercel (SUPABASE_SECRET_KEY).", valores };
  }

  const servico = criarClienteServico();
  const { data, error } = await servico.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { nome, whatsapp },
  });

  if (error || !data.user) {
    const jaExiste = error?.code === "email_exists" || /already|registered|exists/i.test(error?.message ?? "");
    if (jaExiste)
      return {
        tipo: "erro",
        mensagem: "Já existe alguém cadastrado com esse e-mail.",
        erros: { email: "E-mail já cadastrado." },
        valores,
      };
    console.error("[cadastro] falha ao criar usuário", { status: error?.status, codigo: error?.code });
    return { tipo: "erro", mensagem: "Não conseguimos cadastrar agora. Tente de novo em instantes.", valores };
  }

  const membroId = data.user.id;
  const { error: erroPerfil } = await servico
    .from("perfis")
    .update({
      nome,
      whatsapp,
      convidado_em: new Date().toISOString(),
      convidado_por: usuario.id,
      ...(tipo === "parceiro" ? { papel: "parceiro" } : { plano_assinatura: plano }),
    })
    .eq("id", membroId);
  if (erroPerfil) console.error("[cadastro] falha ao gravar plano e convite", { codigo: erroPerfil.code });

  const { emailEnviado, linkEntrar } = await enviarConvite(membroId, nome, email, tipo);
  revalidatePath("/equipe");
  revalidatePath("/equipe/parceiros");
  return {
    tipo: "ok",
    membroId,
    nome,
    emailEnviado,
    linkEntrar,
    perfil: tipo,
    aviso: erroPerfil
      ? tipo === "parceiro"
        ? "O papel de parceiro não foi gravado. Abra a ficha e mude o papel para Parceiro."
        : "O plano não foi gravado. Abra a ficha do membro e escolha o plano de novo."
      : undefined,
  };
}

export async function reenviarConvite(membroId: string): Promise<ResultadoSimples> {
  const usuario = await exigirEquipe();
  if (!usuario) return { ok: false, erro: SEM_PERMISSAO };
  if (!servicoConfigurado()) return { ok: false, erro: "Falta configurar a chave secreta do Supabase." };

  const supabase = await criarClienteServidor();
  const { data: perfil } = await supabase.from("perfis").select("nome, email, papel").eq("id", membroId).maybeSingle();
  if (!perfil?.email) return { ok: false, erro: "Membro não encontrado." };

  const { emailEnviado, linkEntrar } = await enviarConvite(
    membroId,
    perfil.nome,
    perfil.email,
    perfil.papel === "parceiro" ? "parceiro" : "membro",
  );
  const { error: erroPerfil } = await criarClienteServico()
    .from("perfis")
    .update({ convidado_em: new Date().toISOString(), convidado_por: usuario.id })
    .eq("id", membroId);
  if (erroPerfil) console.error("[convite] falha ao gravar data do convite", { codigo: erroPerfil.code });

  revalidatePath(`/equipe/membros/${membroId}`);
  return emailEnviado
    ? { ok: true, mensagem: "Convite reenviado." }
    : { ok: false, erro: `O e-mail não saiu (envio de e-mails ainda não configurado). Mande este link ao membro: ${linkEntrar}` };
}

export async function atualizarPerfil(
  membroId: string,
  _anterior: ResultadoSimples | null,
  formData: FormData,
): Promise<ResultadoSimples> {
  const usuario = await exigirEquipe();
  if (!usuario) return { ok: false, erro: SEM_PERMISSAO };

  const validacao = validarPerfil(formData);
  if (!validacao.ok) return { ok: false, erro: Object.values(validacao.erros)[0] };
  const { nome, whatsapp, plano, papel } = validacao.dados;

  const mudancas: Record<string, unknown> = { nome, whatsapp, plano_assinatura: plano };
  if (papel && usuario.papel === "admin") mudancas.papel = papel;
  if (papel && usuario.papel === "admin" && membroId === usuario.id && papel !== "admin") {
    return { ok: false, erro: "Você não pode tirar o seu próprio papel de admin." };
  }

  // Cliente do próprio usuário: RLS e o gatilho de proteção conferem de novo no banco.
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("perfis").update(mudancas).eq("id", membroId).select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. Confira suas permissões." };

  revalidatePath(`/equipe/membros/${membroId}`);
  revalidatePath("/equipe");
  return { ok: true, mensagem: "Salvo." };
}

export async function devolverDossie(membroId: string): Promise<ResultadoSimples> {
  const usuario = await exigirEquipe();
  if (!usuario) return { ok: false, erro: SEM_PERMISSAO };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("devolver_dossie", { p_membro: membroId });
  if (error) return { ok: false, erro: "Não conseguimos devolver. O dossiê ainda está enviado?" };

  revalidatePath(`/equipe/membros/${membroId}`);
  revalidatePath("/equipe");
  return { ok: true, mensagem: "Dossiê devolvido ao membro." };
}

export async function salvarCondicaoPromocional(
  membroId: string,
  _anterior: ResultadoSimples | null,
  formData: FormData,
): Promise<ResultadoSimples> {
  const usuario = await exigirEquipe();
  if (!usuario) return { ok: false, erro: SEM_PERMISSAO };
  const condicao =
    String(formData.get("condicao") ?? "")
      .trim()
      .slice(0, 500) || null;

  const supabase = await criarClienteServidor();
  const { data: atualizados, error: erroUpdate } = await supabase
    .from("dados_contratuais")
    .update({ condicao_promocional: condicao })
    .eq("perfil_id", membroId)
    .select("perfil_id");
  const { error } = atualizados?.length
    ? { error: erroUpdate }
    : await supabase.from("dados_contratuais").insert({ perfil_id: membroId, condicao_promocional: condicao });
  if (error) return { ok: false, erro: "Não conseguimos salvar a condição." };
  revalidatePath(`/equipe/membros/${membroId}`);
  revalidatePath(`/equipe/parceiros/${membroId}`);
  return { ok: true, mensagem: condicao ? "Condição salva. Entra no termo quando a pessoa aceitar." : "Condição removida." };
}

/** O membro abriu a agenda e não concluiu: o admin libera o botão de novo. */
export async function liberarNovaConversa(membroId: string): Promise<ResultadoSimples> {
  const usuario = await exigirEquipe();
  if (!usuario || usuario.papel !== "admin") return { ok: false, erro: SEM_PERMISSAO };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("liberar_nova_conversa", { alvo: membroId });
  if (error) return { ok: false, erro: "Não conseguimos liberar agora." };
  revalidatePath(`/equipe/membros/${membroId}`);
  return { ok: true, mensagem: "Agenda liberada: o membro volta a ver o botão." };
}
