"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailPlanejamentoPublicado } from "@/lib/email/modelos";
import { conteudoVazio, normalizarConteudo } from "@/lib/planejamento/conteudo";
import { iaConfigurada } from "@/lib/planejamento/ia";
import { CHAVE_ORIENTACOES, garantirPlanejamento, gerarRascunho } from "@/lib/planejamento/servidor";
import { normalizarPremissas } from "@/lib/planejamento/trajetoria";
import { origemDoSite } from "@/lib/site";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };
const ID = /^[0-9a-f-]{36}$/i;

async function exigirAdmin() {
  const u = await obterUsuarioAtual();
  return u?.papel === "admin" ? u : null;
}

function revalidar(membroId: string) {
  revalidatePath(`/mesa/planejamentos/${membroId}`);
  revalidatePath("/mesa/planejamentos");
}

/** Cria o planejamento à mão (ex.: membro que ainda não enviou o dossiê). */
export async function criarPlanejamento(membroId: string): Promise<Resultado> {
  if (!(await exigirAdmin())) return { ok: false, erro: "Só o admin." };
  if (!ID.test(membroId)) return { ok: false, erro: "Membro inválido." };
  await garantirPlanejamento(criarClienteServico(), membroId);
  revalidar(membroId);
  return { ok: true };
}

export async function salvarPlanejamento(membroId: string, conteudo: unknown, premissas: unknown): Promise<Resultado> {
  if (!(await exigirAdmin())) return { ok: false, erro: "Só o admin edita o planejamento." };
  if (!ID.test(membroId)) return { ok: false, erro: "Membro inválido." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("planejamentos")
    .update({ conteudo: normalizarConteudo(conteudo), premissas: normalizarPremissas(premissas) })
    .eq("membro_id", membroId)
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar." };
  revalidar(membroId);
  return { ok: true, mensagem: "Rascunho salvo." };
}

export async function gerarComIA(membroId: string): Promise<Resultado> {
  if (!(await exigirAdmin())) return { ok: false, erro: "Só o admin." };
  if (!ID.test(membroId)) return { ok: false, erro: "Membro inválido." };
  if (!iaConfigurada()) return { ok: false, erro: "A IA ainda não está configurada (falta a chave da Anthropic na Vercel)." };
  const servico = criarClienteServico();
  const id = await garantirPlanejamento(servico, membroId);
  await servico.from("planejamentos").update({ ia_status: "gerando", ia_erro: null, ia_iniciada_em: new Date().toISOString() }).eq("id", id);
  after(() => gerarRascunho(membroId, { forcar: true }));
  revalidar(membroId);
  return { ok: true, mensagem: "A IA está preparando o rascunho. Leva de 1 a 3 minutos." };
}

export async function publicarPlanejamento(membroId: string): Promise<Resultado> {
  const admin = await exigirAdmin();
  if (!admin) return { ok: false, erro: "Só o admin publica." };
  if (!ID.test(membroId)) return { ok: false, erro: "Membro inválido." };
  const supabase = await criarClienteServidor();
  const { data: p } = await supabase
    .from("planejamentos")
    .select("id, conteudo, premissas, versao_publicada")
    .eq("membro_id", membroId)
    .maybeSingle();
  if (!p) return { ok: false, erro: "Planejamento não encontrado." };
  const conteudo = normalizarConteudo(p.conteudo);
  if (conteudoVazio(conteudo)) return { ok: false, erro: "O planejamento está vazio." };
  if (!conteudo.missao || !conteudo.planoAcao.length) return { ok: false, erro: "Preencha ao menos a missão e o plano de ação." };

  const versao = p.versao_publicada + 1;
  const { error } = await supabase.from("planejamentos_versoes").insert({
    planejamento_id: p.id,
    membro_id: membroId,
    versao,
    conteudo,
    premissas: normalizarPremissas(p.premissas),
    publicado_por: admin.id,
  });
  if (error) return { ok: false, erro: "Não conseguimos publicar. Tente de novo." };
  await supabase.from("planejamentos").update({ versao_publicada: versao }).eq("id", p.id);

  // Decisão sobre a sugestão da IA mais recente ainda sem decisão (base para calibrar a IA).
  const { data: sugestao } = await supabase
    .from("aprovacoes")
    .select("id")
    .eq("objeto_tipo", "planejamento")
    .eq("objeto_id", p.id)
    .is("decisao", null)
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (sugestao) {
    await supabase
      .from("aprovacoes")
      .update({ decisao: "publicado", resultado: conteudo, decidido_por: admin.id, decidido_em: new Date().toISOString() })
      .eq("id", sugestao.id);
  }

  const { data: membro } = await supabase.from("perfis").select("nome, email").eq("id", membroId).maybeSingle();
  if (membro?.email) {
    const { assunto, html } = emailPlanejamentoPublicado(membro.nome ?? "", `${await origemDoSite()}/planejamento`, versao);
    after(() => enviarEmail(membro.email, assunto, html));
  }
  revalidar(membroId);
  revalidatePath("/planejamento");
  return { ok: true, mensagem: `Versão ${versao} publicada. O membro já pode ver e recebeu um e-mail.` };
}

export async function marcarExemplo(membroId: string, usar: boolean): Promise<Resultado> {
  if (!(await exigirAdmin())) return { ok: false, erro: "Só o admin." };
  if (!ID.test(membroId)) return { ok: false, erro: "Membro inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("planejamentos").update({ usar_como_exemplo: usar === true }).eq("membro_id", membroId);
  if (error) return { ok: false, erro: "Não conseguimos salvar." };
  revalidar(membroId);
  return { ok: true, mensagem: usar ? "A IA vai usar este plano como referência." : "Não é mais referência." };
}

export async function salvarOrientacoes(_anterior: Resultado | null, fd: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  if (!admin) return { ok: false, erro: "Só o admin." };
  const valor = String(fd.get("valor") ?? "").slice(0, 20000);
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("configuracoes").update({ valor, atualizado_em: new Date().toISOString(), atualizado_por: admin.id }).eq("chave", CHAVE_ORIENTACOES).select("chave");
  if (!data?.length) {
    const { error } = await supabase.from("configuracoes").insert({ chave: CHAVE_ORIENTACOES, valor, atualizado_por: admin.id });
    if (error) return { ok: false, erro: "Não conseguimos salvar." };
  }
  revalidatePath("/mesa/orientacoes");
  return { ok: true, mensagem: "Salvo. Vale a partir do próximo rascunho." };
}
