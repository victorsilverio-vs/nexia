"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailContatoOportunidade, emailNovoInteresse, emailOportunidadeDecidida } from "@/lib/email/modelos";
import {
  BUCKET_OPORTUNIDADES,
  DIAS_NA_VITRINE,
  HORAS_PREFERENCIA_VS,
  MAX_ANEXOS,
  anexoValido,
  lerOportunidade,
  type Anexo,
  type CamposOportunidade,
} from "@/lib/oportunidades/regras";
import { origemDoSite } from "@/lib/site";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type ResultadoOp = { ok: true; mensagem: string; id?: string } | { ok: false; erro: string };
const ID = /^[0-9a-f-]{36}$/i;

function revalidar(id?: string) {
  revalidatePath("/oportunidades");
  if (id) revalidatePath(`/oportunidades/${id}`);
  revalidatePath("/mesa");
}

/** Pendência na Mesa do Victor para analisar a oportunidade (fecha sozinha quando ele decide). */
async function abrirPendencia(id: string, autorId: string, titulo: string) {
  const db = criarClienteServico();
  const { data: aberta } = await db
    .from("pendencias")
    .select("id")
    .eq("status", "aberta")
    .eq("detalhes->>oportunidade_id", id)
    .limit(1);
  if (aberta?.length) return;
  await db.from("pendencias").insert({
    tipo: "solicitacao",
    membro_id: autorId,
    titulo: `Oportunidade para analisar: ${titulo}`,
    detalhes: { tipo: "oportunidade", oportunidade_id: id },
  });
}

async function fecharPendencia(id: string, resposta: string) {
  await criarClienteServico()
    .from("pendencias")
    .update({ status: "resolvida", resposta, resolvida_em: new Date().toISOString() })
    .eq("status", "aberta")
    .eq("detalhes->>oportunidade_id", id);
}

/** Cria (id nulo) ou ajusta a oportunidade. Sempre volta para a análise do Victor. */
export async function salvarOportunidade(id: string | null, campos: CamposOportunidade): Promise<ResultadoOp> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !["membro", "parceiro"].includes(usuario.papel))
    return { ok: false, erro: "Só membros e parceiros publicam oportunidades." };
  if (id && !ID.test(id)) return { ok: false, erro: "Oportunidade inválida." };
  const r = lerOportunidade(campos);
  if (!r.ok) return r;
  const supabase = await criarClienteServidor();
  const linha = { titulo: r.titulo, resumo: r.resumo, uf: r.uf, cidade: r.cidade, bairro: r.bairro };

  let opId = id;
  if (!opId) {
    const { data, error } = await supabase
      .from("oportunidades")
      .insert({ ...linha, autor_id: usuario.id, tipo: r.tipo, dados: r.dados })
      .select("id")
      .single();
    if (error) {
      if (/Limite de 3/.test(error.message))
        return { ok: false, erro: "Você já tem 3 oportunidades ativas. Encerre uma para abrir outra." };
      console.error("[oportunidades] falha ao criar", { codigo: error.code });
      return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
    }
    opId = data.id as string;
  } else {
    const { data: atual } = await supabase.from("oportunidades").select("tipo, status, dados").eq("id", opId).maybeSingle();
    if (!atual || !["em_analise", "pedido_ajuste"].includes(atual.status))
      return { ok: false, erro: "Esta oportunidade não pode mais ser editada." };
    if (atual.tipo !== r.tipo) return { ok: false, erro: "O tipo não muda. Encerre e abra outra." };
    const dados = { ...r.dados, matricula_anexada: (atual.dados as Record<string, unknown>)?.matricula_anexada === true };
    const { error } = await supabase
      .from("oportunidades")
      .update({ ...linha, dados, status: "em_analise", atualizada_em: new Date().toISOString() })
      .eq("id", opId);
    if (error) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  }

  const { data: priv } = await supabase.from("oportunidades_privado").select("oportunidade_id").eq("oportunidade_id", opId);
  const { error: errPriv } = priv?.length
    ? await supabase.from("oportunidades_privado").update(r.privado).eq("oportunidade_id", opId)
    : await supabase.from("oportunidades_privado").insert({ oportunidade_id: opId, ...r.privado });
  if (errPriv) console.error("[oportunidades] falha nos dados privados", { codigo: errPriv.code });

  await abrirPendencia(opId, usuario.id, r.titulo);
  revalidar(opId);
  return { ok: true, id: opId, mensagem: "Enviada para análise. Você recebe a resposta por e-mail." };
}

/** Atualiza a lista de anexos (o navegador já enviou os arquivos ao Storage). */
export async function salvarAnexos(id: string, anexos: Anexo[]): Promise<ResultadoOp> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return { ok: false, erro: "Oportunidade inválida." };
  const lista = (Array.isArray(anexos) ? anexos : [])
    .filter((a) => a && anexoValido(id, String(a.caminho)) && ["matricula", "foto", "outro"].includes(a.tipo))
    .map((a) => ({ caminho: String(a.caminho), nome: String(a.nome ?? "").slice(0, 120), tipo: a.tipo }))
    .slice(0, MAX_ANEXOS);
  const supabase = await criarClienteServidor();
  const [{ data: op }, { data: priv }] = await Promise.all([
    supabase.from("oportunidades").select("autor_id, status, dados").eq("id", id).maybeSingle(),
    supabase.from("oportunidades_privado").select("anexos").eq("oportunidade_id", id).maybeSingle(),
  ]);
  if (!op || op.autor_id !== usuario.id || !["em_analise", "pedido_ajuste"].includes(op.status))
    return { ok: false, erro: "Os anexos só mudam enquanto a oportunidade está em análise." };
  const { error } = priv
    ? await supabase.from("oportunidades_privado").update({ anexos: lista }).eq("oportunidade_id", id)
    : await supabase.from("oportunidades_privado").insert({ oportunidade_id: id, anexos: lista });
  if (error) return { ok: false, erro: "Não conseguimos salvar os anexos." };
  const removidos = ((priv?.anexos ?? []) as Anexo[]).filter((a) => !lista.some((x) => x.caminho === a.caminho));
  if (removidos.length) await supabase.storage.from(BUCKET_OPORTUNIDADES).remove(removidos.map((a) => a.caminho));
  const matricula = lista.some((a) => a.tipo === "matricula");
  if (((op.dados as Record<string, unknown>)?.matricula_anexada === true) !== matricula)
    await supabase
      .from("oportunidades")
      .update({ dados: { ...(op.dados as object), matricula_anexada: matricula } })
      .eq("id", id);
  revalidar(id);
  return { ok: true, mensagem: "Anexos salvos." };
}

/** O autor renova por mais 90 dias ou encerra. */
export async function renovarOuEncerrar(id: string, acao: "renovar" | "encerrar"): Promise<ResultadoOp> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return { ok: false, erro: "Oportunidade inválida." };
  const supabase = await criarClienteServidor();
  const mudanca =
    acao === "encerrar"
      ? { status: "encerrada" }
      : { expira_em: new Date(Date.now() + DIAS_NA_VITRINE * 86_400_000).toISOString() };
  const { data, error } = await supabase
    .from("oportunidades")
    .update(mudanca)
    .eq("id", id)
    .eq("autor_id", usuario.id)
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  if (acao === "encerrar") await fecharPendencia(id, "Encerrada pelo autor.");
  revalidar(id);
  return { ok: true, mensagem: acao === "encerrar" ? "Oportunidade encerrada." : `Renovada por mais ${DIAS_NA_VITRINE} dias.` };
}

/** Só o admin: aprova (entra na preferência da VS), pede ajuste, recusa, abre já para todos ou encerra. */
export async function decidirOportunidade(
  id: string,
  decisao: "aprovar" | "ajuste" | "recusar" | "abrir_agora" | "encerrar",
  notaBruta: string,
): Promise<ResultadoOp> {
  const usuario = await obterUsuarioAtual();
  if (usuario?.papel !== "admin") return { ok: false, erro: "Só o admin decide." };
  if (!ID.test(id)) return { ok: false, erro: "Oportunidade inválida." };
  const nota =
    String(notaBruta ?? "")
      .trim()
      .slice(0, 1000) || null;
  if ((decisao === "ajuste" || decisao === "recusar") && !nota)
    return { ok: false, erro: "Escreva para o autor o que falta ou o motivo." };
  const agora = Date.now();
  const mudanca: Record<string, unknown> =
    decisao === "aprovar"
      ? {
          status: "publicada",
          nota_admin: nota,
          preferencia_ate: new Date(agora + HORAS_PREFERENCIA_VS * 3_600_000).toISOString(),
          expira_em: new Date(agora + HORAS_PREFERENCIA_VS * 3_600_000 + DIAS_NA_VITRINE * 86_400_000).toISOString(),
        }
      : decisao === "abrir_agora"
        ? { preferencia_ate: new Date(agora).toISOString() }
        : decisao === "ajuste"
          ? { status: "pedido_ajuste", nota_admin: nota }
          : decisao === "recusar"
            ? { status: "recusada", nota_admin: nota }
            : { status: "encerrada", nota_admin: nota };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("oportunidades").update(mudanca).eq("id", id).select("autor_id, titulo");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };

  const frase = {
    aprovar: "Sua oportunidade foi aprovada e entra na vitrine da NEXIA em até 3 dias.",
    ajuste: "Sua oportunidade precisa de um ajuste antes de ir para a vitrine.",
    recusar: "Sua oportunidade não foi aprovada para a vitrine.",
    encerrar: "Sua oportunidade foi encerrada pela equipe NEXIA.",
    abrir_agora: null,
  }[decisao];
  if (decisao !== "abrir_agora") await fecharPendencia(id, frase ?? "");
  if (frase) {
    const { data: autor } = await criarClienteServico()
      .from("perfis")
      .select("nome, email")
      .eq("id", data[0].autor_id)
      .maybeSingle();
    if (autor?.email) {
      const { assunto, html } = emailOportunidadeDecidida(
        autor.nome ?? "",
        data[0].titulo,
        frase,
        nota,
        `${await origemDoSite()}/oportunidades/${id}`,
      );
      after(() => enviarEmail(autor.email, assunto, html));
    }
  }
  revalidar(id);
  return {
    ok: true,
    mensagem: {
      aprovar: `Aprovada. Fica ${HORAS_PREFERENCIA_VS / 24} dias só com a VS e depois abre para todos.`,
      abrir_agora: "Aberta para todos os membros e parceiros.",
      ajuste: "Ajuste pedido. O autor recebeu um e-mail.",
      recusar: "Recusada. O autor recebeu um e-mail.",
      encerrar: "Encerrada. O autor recebeu um e-mail.",
    }[decisao],
  };
}

/** "Tenho interesse": registra e avisa o autor (sem identificar quem, até ele aceitar). */
export async function demonstrarInteresse(id: string, mensagemBruta: string): Promise<ResultadoOp> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return { ok: false, erro: "Oportunidade inválida." };
  const mensagem = String(mensagemBruta ?? "").trim();
  if (mensagem.length < 10 || mensagem.length > 1000)
    return { ok: false, erro: "Conte em poucas linhas quem você é e por que se interessou (10 a 1.000 caracteres)." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("oportunidades_interesses")
    .insert({ oportunidade_id: id, interessado_id: usuario.id, mensagem });
  if (error) {
    if (error.code === "23505") return { ok: false, erro: "Você já demonstrou interesse nesta oportunidade." };
    return { ok: false, erro: "Não foi possível registrar o interesse agora." };
  }
  const db = criarClienteServico();
  const { data: op } = await db.from("oportunidades").select("autor_id, titulo").eq("id", id).maybeSingle();
  if (op) {
    const { data: autor } = await db.from("perfis").select("nome, email").eq("id", op.autor_id).maybeSingle();
    if (autor?.email) {
      const { assunto, html } = emailNovoInteresse(autor.nome ?? "", op.titulo, `${await origemDoSite()}/oportunidades/${id}`);
      after(() => enviarEmail(autor.email, assunto, html));
    }
  }
  revalidar(id);
  return { ok: true, mensagem: "Interesse registrado. Se o autor aceitar, vocês recebem o contato um do outro por e-mail." };
}

/** O autor aceita ou recusa o interesse. Aceito, cada lado recebe o contato do outro. */
export async function responderInteresse(interesseId: string, aceitar: boolean): Promise<ResultadoOp> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(interesseId)) return { ok: false, erro: "Interesse inválido." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("oportunidades_interesses")
    .update({ status: aceitar ? "aceito" : "recusado" })
    .eq("id", interesseId)
    .select("oportunidade_id, interessado_id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  const { oportunidade_id: opId, interessado_id: interessadoId } = data[0];
  if (aceitar) {
    const db = criarClienteServico();
    const [{ data: op }, { data: pessoas }] = await Promise.all([
      db.from("oportunidades").select("titulo").eq("id", opId).maybeSingle(),
      db.from("perfis").select("id, nome, email, whatsapp").in("id", [usuario.id, interessadoId]),
    ]);
    const autor = pessoas?.find((p) => p.id === usuario.id);
    const interessado = pessoas?.find((p) => p.id === interessadoId);
    const url = `${await origemDoSite()}/oportunidades/${opId}`;
    if (op && autor?.email && interessado?.email) {
      const paraAutor = emailContatoOportunidade(autor.nome ?? "", op.titulo, interessado, url);
      const paraInteressado = emailContatoOportunidade(interessado.nome ?? "", op.titulo, autor, url);
      after(async () => {
        await enviarEmail(autor.email, paraAutor.assunto, paraAutor.html);
        await enviarEmail(interessado.email, paraInteressado.assunto, paraInteressado.html);
      });
    }
  }
  revalidar(opId);
  return { ok: true, mensagem: aceitar ? "Aceito. Vocês dois receberam o contato por e-mail." : "Interesse recusado." };
}
