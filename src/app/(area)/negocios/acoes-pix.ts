"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { hojeEmBrasilia, lerValor } from "@/lib/negocios/regras";
import { lerChavePix } from "@/lib/pagamentos/pix";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type ResultadoPix = { ok: true } | { ok: false; erro: string; erros?: Record<string, string> };

const ID = /^[0-9a-f-]{36}$/i;
const PODE_RECEBER = ["membro", "parceiro", "admin"];

/** A pessoa cadastra (ou troca) a própria chave Pix para receber comissões. */
export async function salvarChavePix(_a: ResultadoPix | null, fd: FormData): Promise<ResultadoPix> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !PODE_RECEBER.includes(usuario.papel)) return { ok: false, erro: "Seu perfil não recebe comissões." };
  const r = lerChavePix(fd);
  if (!r.ok) return { ok: false, erro: "Confira os campos destacados.", erros: r.erros };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("chaves_pix").upsert({ perfil_id: usuario.id, ...r.dados });
  if (error) {
    console.error("[pix] falha ao salvar a chave", { codigo: error.code });
    return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  }
  revalidatePath("/negocios");
  revalidatePath("/indicar");
  return { ok: true };
}

export async function apagarChavePix(): Promise<ResultadoPix> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Entre de novo." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("chaves_pix").delete().eq("perfil_id", usuario.id);
  if (error) return { ok: false, erro: "Não conseguimos apagar. Tente de novo." };
  revalidatePath("/negocios");
  revalidatePath("/indicar");
  return { ok: true };
}

/** O prestador registra um Pix pago (a VS ou a quem indicou), com o comprovante já enviado ao armazenamento. */
export async function registrarPix(
  negocioId: string,
  destino: "vs" | "indicador",
  valorTexto: string,
  pagoEm: string,
  caminho: string,
): Promise<ResultadoPix> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(negocioId) || (destino !== "vs" && destino !== "indicador"))
    return { ok: false, erro: "Negócio não encontrado." };
  const valor = lerValor(valorTexto);
  if (valor === null) return { ok: false, erro: "Informe o valor do Pix (ex.: 1.250,00)." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pagoEm) || pagoEm > hojeEmBrasilia())
    return { ok: false, erro: "Informe a data do Pix (até hoje)." };
  if (!caminho.startsWith(`${usuario.id}/${negocioId}/`)) return { ok: false, erro: "Arquivo inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("negocios_pagamentos")
    .insert({ negocio_id: negocioId, destino, valor, pago_em: pagoEm, comprovante: caminho });
  if (error) {
    await supabase.storage.from("negocios").remove([caminho]);
    if (error.code === "42501") return { ok: false, erro: "O pagamento só é registrado depois que a equipe confere o negócio." };
    console.error("[pix] falha ao registrar pagamento", { codigo: error.code });
    return { ok: false, erro: "Não conseguimos registrar. Tente de novo." };
  }
  revalidatePath(`/negocios/${negocioId}`);
  return { ok: true };
}

/** Quem recebeu (ou a equipe) confirma que o Pix caiu. */
export async function confirmarPix(negocioId: string, pagamentoId: string): Promise<ResultadoPix> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(negocioId) || !ID.test(pagamentoId)) return { ok: false, erro: "Pagamento não encontrado." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("negocios_pagamentos")
    .update({ confirmado_em: new Date().toISOString() })
    .eq("id", pagamentoId)
    .eq("negocio_id", negocioId)
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Você não pode confirmar este pagamento." };
  revalidatePath(`/negocios/${negocioId}`);
  return { ok: true };
}

/** O prestador apaga um Pix registrado por engano (só antes de confirmado). */
export async function apagarPix(negocioId: string, pagamentoId: string): Promise<ResultadoPix> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(negocioId) || !ID.test(pagamentoId)) return { ok: false, erro: "Pagamento não encontrado." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("negocios_pagamentos")
    .delete()
    .eq("id", pagamentoId)
    .eq("negocio_id", negocioId)
    .select("comprovante");
  if (error || !data?.length) return { ok: false, erro: "Este pagamento já foi confirmado e não pode ser apagado." };
  await supabase.storage.from("negocios").remove([data[0].comprovante as string]);
  revalidatePath(`/negocios/${negocioId}`);
  return { ok: true };
}
