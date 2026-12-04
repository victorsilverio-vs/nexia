"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { BUCKET_BP, CHAVES_TEXTO, normalizar, vazio, type ChaveTexto } from "@/lib/business-plan/conteudo";
import { FalhaIA, sugerirTextoIA } from "@/lib/business-plan/ia";
import { numerosDoEstudo } from "@/lib/business-plan/numeros";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { TipoEstudo } from "@/lib/viabilidade/estudos";

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const ID = /^[0-9a-f-]{36}$/i;
const PAPEIS = ["admin", "equipe", "membro"];

async function sessao() {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !PAPEIS.includes(usuario.papel)) return null;
  return { usuario, supabase: await criarClienteServidor() };
}

const caminhos = (empreendimentoId: string, bpId?: string) => {
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  if (bpId) revalidatePath(`/empreendimentos/${empreendimentoId}/business-plan/${bpId}`);
};

export async function criarBusinessPlan(empreendimentoId: string): Promise<Resultado<{ id: string }>> {
  const s = await sessao();
  if (!s || !ID.test(empreendimentoId)) return { ok: false, erro: "Empreendimento não encontrado." };
  if (s.usuario.papel === "equipe")
    return { ok: false, erro: "A equipe acompanha o business plan, mas só o membro e o Victor editam." };
  const [{ data: emp }, { data: estudos }] = await Promise.all([
    s.supabase.from("empreendimentos").select("nome").eq("id", empreendimentoId).maybeSingle(),
    s.supabase
      .from("estudos_viabilidade")
      .select("id")
      .eq("empreendimento_id", empreendimentoId)
      .order("atualizado_em", { ascending: false })
      .limit(1),
  ]);
  if (!emp) return { ok: false, erro: "Empreendimento não encontrado." };
  const dados = vazio(`Business plan · ${emp.nome}`.slice(0, 200));
  // Quem cria é o autor do material: já entra como contato (só para o próprio membro, nunca o admin).
  if (s.usuario.papel === "membro") dados.contato = { ...dados.contato, nome: s.usuario.nome, email: s.usuario.email };
  const { data, error } = await s.supabase
    .from("business_plans")
    .insert({ empreendimento_id: empreendimentoId, estudo_id: estudos?.[0]?.id ?? null, nome: dados.nome, dados })
    .select("id")
    .single();
  if (error?.code === "42501")
    return { ok: false, erro: "O business plan ainda não foi liberado para este empreendimento. Fale com a equipe." };
  if (error || !data) return { ok: false, erro: "Não conseguimos criar o business plan. Tente de novo." };
  caminhos(empreendimentoId);
  return { ok: true, id: data.id };
}

/** Salvamento automático: valida tudo no servidor (arquivos só da pasta do próprio plano). */
export async function salvarBusinessPlan(
  bpId: string,
  bruto: unknown,
  estudoId: string | null,
): Promise<Resultado<{ salvoEm: string }>> {
  const s = await sessao();
  if (!s || !ID.test(bpId) || (estudoId != null && !ID.test(estudoId)))
    return { ok: false, erro: "Business plan não encontrado." };
  const dados = normalizar(bruto, bpId);
  const { data, error } = await s.supabase
    .from("business_plans")
    .update({ nome: dados.nome, dados, estudo_id: estudoId })
    .eq("id", bpId)
    .select("atualizado_em")
    .maybeSingle();
  if (error)
    return {
      ok: false,
      erro: /estudo de viabilidade/i.test(error.message)
        ? "Esse estudo não é deste empreendimento."
        : "Não conseguimos salvar. Tente de novo.",
    };
  if (!data) return { ok: false, erro: "Você pode ver este business plan, mas não editar." };
  return { ok: true, salvoEm: data.atualizado_em };
}

export async function duplicarBusinessPlan(bpId: string): Promise<Resultado<{ id: string; empreendimentoId: string }>> {
  const s = await sessao();
  if (!s || !ID.test(bpId)) return { ok: false, erro: "Business plan não encontrado." };
  const { data: orig } = await s.supabase
    .from("business_plans")
    .select("empreendimento_id, estudo_id, nome, dados")
    .eq("id", bpId)
    .maybeSingle();
  if (!orig) return { ok: false, erro: "Business plan não encontrado." };
  // A cópia não leva os arquivos (ficam na pasta do original): logo e referência precisam ser enviados de novo.
  const d = normalizar(orig.dados, bpId);
  const dados = {
    ...d,
    nome: `${orig.nome} (cópia)`.slice(0, 200),
    identidade: { ...d.identidade, logo: null, referencia: null },
  };
  const { data, error } = await s.supabase
    .from("business_plans")
    .insert({ empreendimento_id: orig.empreendimento_id, estudo_id: orig.estudo_id, nome: dados.nome, dados })
    .select("id")
    .single();
  if (error || !data) return { ok: false, erro: "Não conseguimos duplicar. Tente de novo." };
  caminhos(orig.empreendimento_id);
  return { ok: true, id: data.id, empreendimentoId: orig.empreendimento_id };
}

export async function apagarBusinessPlan(bpId: string): Promise<Resultado> {
  const s = await sessao();
  if (!s || !ID.test(bpId)) return { ok: false, erro: "Business plan não encontrado." };
  const { data: arquivos } = await s.supabase.storage.from(BUCKET_BP).list(bpId);
  const { data } = await s.supabase.from("business_plans").delete().eq("id", bpId).select("empreendimento_id");
  if (!data?.length) return { ok: false, erro: "Não foi possível apagar." };
  if (arquivos?.length) await s.supabase.storage.from(BUCKET_BP).remove(arquivos.map((a) => `${bpId}/${a.name}`));
  caminhos(data[0].empreendimento_id);
  return { ok: true };
}

/** Só o admin tira a marca d'água (business plan completo contratado à parte) ou devolve. */
export async function mudarMarcaDagua(bpId: string, semMarca: boolean): Promise<Resultado> {
  const s = await sessao();
  if (!s || s.usuario.papel !== "admin" || !ID.test(bpId)) return { ok: false, erro: "Só o admin muda a marca d'água." };
  const { data, error } = await s.supabase
    .from("business_plans")
    .update({ sem_marca_dagua: semMarca })
    .eq("id", bpId)
    .select("empreendimento_id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos mudar. Tente de novo." };
  caminhos(data[0].empreendimento_id, bpId);
  return { ok: true };
}

/**
 * Sugestão de texto para um bloco. Usa o rascunho que está na tela (mesmo antes de salvar) e os números do
 * estudo ligado, calculados aqui pelo motor. Nada é gravado: o membro decide se usa.
 */
export async function sugerirTexto(
  bpId: string,
  chave: ChaveTexto,
  bruto: unknown,
  estudoId: string | null,
): Promise<Resultado<{ texto: string }>> {
  const s = await sessao();
  if (!s || !ID.test(bpId) || !CHAVES_TEXTO.includes(chave) || (estudoId != null && !ID.test(estudoId)))
    return { ok: false, erro: "Business plan não encontrado." };
  if (s.usuario.papel === "equipe") return { ok: false, erro: "A equipe acompanha, mas não edita o business plan." };
  const { data: bp } = await s.supabase.from("business_plans").select("empreendimento_id").eq("id", bpId).maybeSingle();
  if (!bp) return { ok: false, erro: "Business plan não encontrado." };
  const [{ data: emp }, { data: est }] = await Promise.all([
    s.supabase
      .from("empreendimentos")
      .select("nome, cidade, uf, bairro, area_terreno, tipologias, situacao_terreno")
      .eq("id", bp.empreendimento_id)
      .maybeSingle(),
    estudoId
      ? s.supabase
          .from("estudos_viabilidade")
          .select("tipo, dados")
          .eq("id", estudoId)
          .eq("empreendimento_id", bp.empreendimento_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!emp) return { ok: false, erro: "Empreendimento não encontrado." };
  const empreendimento = [
    `Nome: ${emp.nome}`,
    emp.cidade || emp.uf
      ? `Local: ${[emp.bairro, [emp.cidade, emp.uf].filter(Boolean).join("/")].filter(Boolean).join(", ")}`
      : "",
    emp.area_terreno ? `Área do terreno: ${emp.area_terreno} m²` : "",
    emp.tipologias?.length ? `Tipologias pensadas: ${(emp.tipologias as string[]).join(", ")}` : "",
    emp.situacao_terreno ? `Situação do terreno: ${emp.situacao_terreno}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  try {
    const texto = await sugerirTextoIA({
      chave,
      bp: normalizar(bruto, bpId),
      empreendimento,
      numeros: est ? numerosDoEstudo(est.tipo as TipoEstudo, est.dados) : null,
    });
    return { ok: true, texto };
  } catch (e) {
    // Detalhe técnico só para o admin; o membro recebe a orientação de seguir à mão.
    const detalhe = s.usuario.papel === "admin" && e instanceof FalhaIA ? ` (${e.message})` : "";
    return {
      ok: false,
      erro: `A sugestão automática não respondeu agora. Escreva à mão ou tente de novo daqui a pouco; nada trava.${detalhe}`,
    };
  }
}
