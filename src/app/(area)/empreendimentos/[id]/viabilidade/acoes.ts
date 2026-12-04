"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { TIPOS_ESTUDO, estudoInicial, normalizarPorTipo, type TipoEstudo } from "@/lib/viabilidade/estudos";

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const ID = /^[0-9a-f-]{36}$/i;
const PAPEIS = ["admin", "equipe", "membro"];

async function sessao() {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !PAPEIS.includes(usuario.papel)) return null;
  return { usuario, supabase: await criarClienteServidor() };
}

const caminhos = (empreendimentoId: string, estudoId?: string) => {
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  if (estudoId) revalidatePath(`/empreendimentos/${empreendimentoId}/viabilidade/${estudoId}`);
};

export async function criarEstudo(
  empreendimentoId: string,
  tipo: TipoEstudo,
  modelo: "branco" | "exemplo",
): Promise<Resultado<{ id: string }>> {
  const s = await sessao();
  if (!s || !ID.test(empreendimentoId)) return { ok: false, erro: "Empreendimento não encontrado." };
  if (!TIPOS_ESTUDO[tipo]?.disponivel) return { ok: false, erro: "Esse tipo de estudo ainda não está disponível." };
  const { data: emp } = await s.supabase.from("empreendimentos").select("nome").eq("id", empreendimentoId).maybeSingle();
  if (!emp) return { ok: false, erro: "Empreendimento não encontrado." };
  if (modelo === "exemplo" && !TIPOS_ESTUDO[tipo].exemplo)
    return { ok: false, erro: "Esse tipo de estudo ainda não tem exemplo." };
  const dados = estudoInicial(tipo, modelo, emp.nome);
  const { data, error } = await s.supabase
    .from("estudos_viabilidade")
    .insert({ empreendimento_id: empreendimentoId, tipo, nome: dados.nome.slice(0, 200) || "Estudo", dados })
    .select("id")
    .single();
  if (error?.code === "42501") return { ok: false, erro: "O estudo de viabilidade abre na etapa 3. Fale com a equipe." };
  if (error || !data) return { ok: false, erro: "Não conseguimos criar o estudo. Tente de novo." };
  caminhos(empreendimentoId);
  return { ok: true, id: data.id };
}

/** Salvamento automático: o editor manda o estudo inteiro; o servidor valida e guarda só as premissas. */
export async function salvarEstudo(estudoId: string, bruto: unknown): Promise<Resultado<{ salvoEm: string }>> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const { data: atual } = await s.supabase.from("estudos_viabilidade").select("tipo").eq("id", estudoId).maybeSingle();
  if (!atual) return { ok: false, erro: "Estudo não encontrado." };
  const dados = normalizarPorTipo(atual.tipo as TipoEstudo, bruto);
  const nome = dados.nome.trim().slice(0, 200) || "Estudo sem nome";
  const { data, error } = await s.supabase
    .from("estudos_viabilidade")
    .update({ nome, dados })
    .eq("id", estudoId)
    .select("atualizado_em")
    .maybeSingle();
  if (error)
    return {
      ok: false,
      erro: /travado/i.test(error.message)
        ? "Este estudo foi travado. Recarregue a página."
        : "Não conseguimos salvar. Tente de novo.",
    };
  if (!data) return { ok: false, erro: "Este estudo foi travado ou você não tem acesso. Recarregue a página." };
  return { ok: true, salvoEm: data.atualizado_em };
}

export async function duplicarEstudo(estudoId: string): Promise<Resultado<{ id: string; empreendimentoId: string }>> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const { data: orig } = await s.supabase
    .from("estudos_viabilidade")
    .select("empreendimento_id, tipo, nome, dados")
    .eq("id", estudoId)
    .maybeSingle();
  if (!orig) return { ok: false, erro: "Estudo não encontrado." };
  const dados = {
    ...normalizarPorTipo(orig.tipo as TipoEstudo, orig.dados),
    nome: `${orig.nome} (cópia)`.slice(0, 200),
    exemplo: false,
  };
  const { data, error } = await s.supabase
    .from("estudos_viabilidade")
    .insert({ empreendimento_id: orig.empreendimento_id, tipo: orig.tipo, nome: dados.nome, dados })
    .select("id")
    .single();
  if (error || !data) return { ok: false, erro: "Não conseguimos duplicar. Tente de novo." };
  caminhos(orig.empreendimento_id);
  return { ok: true, id: data.id, empreendimentoId: orig.empreendimento_id };
}

export async function apagarEstudo(estudoId: string): Promise<Resultado> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const { data } = await s.supabase.from("estudos_viabilidade").delete().eq("id", estudoId).select("empreendimento_id");
  if (!data?.length) return { ok: false, erro: "Não foi possível apagar. Estudos travados não podem ser apagados." };
  caminhos(data[0].empreendimento_id);
  return { ok: true };
}

/** Só o admin trava (congela os números para consulta) e destrava. */
export async function travarEstudo(estudoId: string, travar: boolean): Promise<Resultado> {
  const s = await sessao();
  if (!s || s.usuario.papel !== "admin" || !ID.test(estudoId))
    return { ok: false, erro: "Só o admin trava ou destrava estudos." };
  const { data, error } = await s.supabase
    .from("estudos_viabilidade")
    .update({ travado: travar })
    .eq("id", estudoId)
    .select("empreendimento_id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos mudar o estudo. Tente de novo." };
  caminhos(data[0].empreendimento_id, estudoId);
  return { ok: true };
}
