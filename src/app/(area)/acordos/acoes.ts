"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { marked } from "marked";
import { TERMO_ACORDO } from "@/lib/acordos/acordo";
import { carregarAcordo, conferirCodigoAcordo, enviarCodigoAcordo, montarTexto } from "@/lib/acordos/servidor";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailCopiaTermo } from "@/lib/email/modelos";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { hashTexto, termoComRegistro } from "@/lib/termos/termo";

export type ResultadoAceite = { ok: true } | { ok: false; erro: string };

async function pessoaComAcordoPendente(acordoId: string) {
  const usuario = await obterUsuarioAtual();
  if (!usuario || (usuario.papel !== "membro" && usuario.papel !== "parceiro")) return null;
  // Lido com a sessão da pessoa: o RLS só devolve o acordo se for dela e já enviado.
  const acordo = await carregarAcordo(await criarClienteServidor(), acordoId);
  if (!acordo || acordo.perfilId !== usuario.id) return null;
  return { usuario, acordo };
}

export async function pedirCodigoAcordo(acordoId: string): Promise<ResultadoAceite> {
  const ctx = await pessoaComAcordoPendente(acordoId);
  if (!ctx) return { ok: false, erro: "Acordo não encontrado." };
  if (ctx.acordo.status !== "enviado") return { ok: false, erro: "Este acordo não está esperando aceite." };
  return enviarCodigoAcordo(ctx.usuario.id, ctx.usuario.email);
}

export async function aceitarAcordo(acordoId: string, codigo: string, concordo: boolean): Promise<ResultadoAceite> {
  if (concordo !== true) return { ok: false, erro: "Marque que leu e concorda com o acordo." };
  const ctx = await pessoaComAcordoPendente(acordoId);
  if (!ctx) return { ok: false, erro: "Acordo não encontrado." };
  const { usuario, acordo } = ctx;
  if (acordo.status !== "enviado") return { ok: false, erro: "Este acordo não está mais esperando aceite. Recarregue a página." };

  const conferido = await conferirCodigoAcordo(usuario.id, codigo);
  if (!conferido.ok) return conferido;

  const montado = await montarTexto(acordo);
  if (!montado) return { ok: false, erro: "Não conseguimos montar o acordo. Tente de novo." };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
  const navegador = (h.get("user-agent") ?? "").slice(0, 300) || null;
  const aceitoEm = new Date();
  const versao = `acordo-v${acordo.versao}`;
  const hash = hashTexto(montado.texto);

  // Prova do aceite (imutável) e mudança de status, só pelo servidor.
  const db = criarClienteServico();
  const { data: prova, error } = await db
    .from("aceites_termo")
    .insert({
      perfil_id: usuario.id,
      termo: TERMO_ACORDO,
      versao,
      hash_conteudo: hash,
      conteudo: montado.texto,
      dados_parte: montado.dadosParte,
      escolhas: { acordo_id: acordo.id },
      aceite_arbitragem: null,
      email_confirmado: usuario.email,
      ip,
      navegador,
      aceito_em: aceitoEm.toISOString(),
    })
    .select("id")
    .single();
  if (error || !prova) return { ok: false, erro: "Não conseguimos registrar o aceite. Tente de novo." };

  const { data: aceito } = await db
    .from("acordos_comerciais")
    .update({ status: "aceito", aceite_id: prova.id, aceito_em: aceitoEm.toISOString() })
    .eq("id", acordo.id)
    .eq("status", "enviado")
    .select("id");
  if (!aceito?.length) return { ok: false, erro: "Este acordo mudou enquanto você aceitava. Recarregue a página." };
  // A versão anterior em vigor passa a substituída.
  await db
    .from("acordos_comerciais")
    .update({ status: "substituido", encerrado_em: aceitoEm.toISOString() })
    .eq("perfil_id", usuario.id)
    .eq("status", "aceito")
    .neq("id", acordo.id);

  const completo = termoComRegistro(montado.texto, { aceitoEm, emailConfirmado: usuario.email, ip, hash, versao });
  const { assunto, html } = emailCopiaTermo(montado.nome, await marked.parse(completo), "Acordo Comercial");
  await enviarEmail(usuario.email, assunto, html);

  revalidatePath("/acordos");
  revalidatePath("/");
  return { ok: true };
}
