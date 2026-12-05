"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailIndicacaoRecebida } from "@/lib/email/modelos";
import { origemPublica } from "@/lib/lembretes/rodar";
import { hojeEmBrasilia, lerAndamento, lerNovoNegocio } from "@/lib/negocios/regras";
import { contatoDe } from "@/lib/negocios/servidor";
import { lerPercentual } from "@/lib/acordos/acordo";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true; id?: string } | { ok: false; erro: string; erros?: Record<string, string> };

const ehEquipe = (papel: string) => papel === "admin" || papel === "equipe";
const ID = /^[0-9a-f-]{36}$/i;

function erroDoBanco(error: { code?: string; message?: string }): Resultado {
  if (error.code === "42501") return { ok: false, erro: "Você não tem permissão para isso." };
  console.error("[negocios] falha ao gravar", { codigo: error.code });
  return { ok: false, erro: "Não conseguimos gravar. Tente de novo." };
}

/** Avisa o prestador da indicação nova. Falha de e-mail não desfaz o registro. */
async function avisarPrestador(prestadorId: string, negocioId: string, cliente: string, servico: string) {
  try {
    const c = await contatoDe(prestadorId);
    if (c) {
      const m = emailIndicacaoRecebida(c.nome, cliente, servico, `${origemPublica()}/negocios/${negocioId}`);
      await enviarEmail(c.email, m.assunto, m.html);
    }
  } catch {
    console.error("[negocios] falha ao avisar o prestador");
  }
}

/**
 * Registro novo. `recebi`: o prestador registra a negociação que veio pela NEXIA.
 * `indiquei`: membro ou parceiro aponta um prestador da plataforma. `equipe`: equipe/admin registra qualquer um.
 */
export async function registrarNegocio(
  tipo: "recebi" | "indiquei" | "equipe",
  _a: Resultado | null,
  fd: FormData,
): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  const equipe = ehEquipe(usuario.papel);
  if (tipo === "equipe" ? !equipe : usuario.papel !== "membro" && usuario.papel !== "parceiro") {
    return { ok: false, erro: "Você não tem permissão para isso." };
  }
  const r = lerNovoNegocio(fd, tipo === "recebi" ? "recebi" : "indiquei");
  if (!r.ok) return r;
  const d = r.dados;

  const linha: Record<string, unknown> = {
    cliente_nome: d.clienteNome,
    cliente_contato: d.clienteContato || null,
    servico: d.servico,
    descricao: d.descricao || null,
  };
  if (tipo === "recebi") {
    linha.prestador_id = usuario.id;
    linha.indicador_informado = d.indicadorInformado;
  } else if (tipo === "indiquei") {
    if (!ID.test(d.prestadorId ?? ""))
      return { ok: false, erro: "Escolha para quem é a indicação.", erros: { prestador: "Escolha." } };
    linha.prestador_id = d.prestadorId;
    linha.indicador_id = usuario.id;
  } else {
    const indicador = String(fd.get("indicador") ?? "");
    const data = String(fd.get("indicado_em") ?? "");
    if (!ID.test(d.prestadorId ?? "")) return { ok: false, erro: "Escolha o prestador.", erros: { prestador: "Escolha." } };
    if (indicador === d.prestadorId)
      return { ok: false, erro: "Quem indica não pode ser o próprio prestador.", erros: { indicador: "Escolha outra pessoa." } };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeEmBrasilia()) {
      return { ok: false, erro: "Informe a data da indicação (até hoje).", erros: { indicado_em: "Data inválida." } };
    }
    linha.prestador_id = d.prestadorId;
    linha.indicador_id = ID.test(indicador) ? indicador : null;
    linha.indicado_em = data;
  }

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("negocios").insert(linha).select("id").single();
  if (error) {
    if (error.message?.includes("row-level security")) {
      return { ok: false, erro: "Esse prestador não pode receber indicações pela plataforma agora. Fale com a equipe." };
    }
    return erroDoBanco(error);
  }
  if (linha.prestador_id !== usuario.id) await avisarPrestador(String(linha.prestador_id), data.id, d.clienteNome, d.servico);
  revalidatePath("/negocios");
  return { ok: true, id: data.id };
}

/** Andamento: o prestador (enquanto não conferido) ou a equipe. */
export async function atualizarAndamento(id: string, _a: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return { ok: false, erro: "Negócio não encontrado." };
  const r = lerAndamento(fd, hojeEmBrasilia());
  if (!r.ok) return r;
  const d = r.dados;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("negocios")
    .update({
      status: d.status,
      servico: d.servico,
      descricao: d.descricao || null,
      motivo_perda: d.motivoPerda,
      valor_fechado: d.valorFechado,
      fechado_em: d.fechadoEm,
    })
    .eq("id", id)
    .select("id");
  if (error) return erroDoBanco(error);
  if (!data?.length) return { ok: false, erro: "Este negócio já foi conferido pela equipe ou não é seu." };
  revalidatePath(`/negocios/${id}`);
  revalidatePath("/negocios");
  return { ok: true };
}

/** Grava o caminho do comprovante já enviado ao Storage (pasta do prestador). */
export async function registrarComprovante(id: string, caminho: string | null): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return { ok: false, erro: "Negócio não encontrado." };
  if (caminho !== null && !caminho.startsWith(`${usuario.id}/${id}/`)) return { ok: false, erro: "Arquivo inválido." };
  const supabase = await criarClienteServidor();
  const { data: atual } = await supabase.from("negocios").select("comprovante").eq("id", id).maybeSingle();
  const { data, error } = await supabase.from("negocios").update({ comprovante: caminho }).eq("id", id).select("id");
  if (error) return erroDoBanco(error);
  if (!data?.length) return { ok: false, erro: "Este negócio já foi conferido pela equipe ou não é seu." };
  if (atual?.comprovante && atual.comprovante !== caminho) await supabase.storage.from("negocios").remove([atual.comprovante]);
  revalidatePath(`/negocios/${id}`);
  return { ok: true };
}

/** Equipe: liga o indicador, corrige a data da indicação e ajusta o percentual. */
export async function ajustarNegocio(id: string, _a: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ehEquipe(usuario.papel) || !ID.test(id)) return { ok: false, erro: "Você não tem permissão para isso." };
  const indicador = String(fd.get("indicador") ?? "");
  const data = String(fd.get("indicado_em") ?? "");
  const pctTexto = String(fd.get("percentual_manual") ?? "").trim();
  const pct = pctTexto ? lerPercentual(pctTexto) : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeEmBrasilia()) return { ok: false, erro: "Data da indicação inválida." };
  if (pctTexto && pct === null) return { ok: false, erro: "Percentual entre 0 e 100 (ex.: 1,5)." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("negocios")
    .update({ indicador_id: ID.test(indicador) ? indicador : null, indicado_em: data, percentual_manual: pct })
    .eq("id", id);
  if (error) {
    if (error.message?.includes("negocios_indicador_nao_prestador"))
      return { ok: false, erro: "Quem indica não pode ser o próprio prestador." };
    return erroDoBanco(error);
  }
  revalidatePath(`/negocios/${id}`);
  return { ok: true };
}

/** Equipe: confere o fechamento (a taxa congela) ou desfaz. */
export async function conferirNegocio(id: string, conferir: boolean): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ehEquipe(usuario.papel) || !ID.test(id)) return { ok: false, erro: "Você não tem permissão para isso." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("negocios")
    .update({ conferido_em: conferir ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return erroDoBanco(error);
  revalidatePath(`/negocios/${id}`);
  revalidatePath("/negocios");
  return { ok: true };
}

/** Equipe: apaga um registro feito por engano. */
export async function apagarNegocio(id: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ehEquipe(usuario.papel) || !ID.test(id)) return { ok: false, erro: "Você não tem permissão para isso." };
  const supabase = await criarClienteServidor();
  const { data: atual } = await supabase.from("negocios").select("comprovante").eq("id", id).maybeSingle();
  const { error } = await supabase.from("negocios").delete().eq("id", id);
  if (error) return erroDoBanco(error);
  if (atual?.comprovante) await supabase.storage.from("negocios").remove([atual.comprovante]);
  revalidatePath("/negocios");
  return { ok: true };
}
