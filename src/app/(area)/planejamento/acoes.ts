"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { BUCKET_EVIDENCIAS } from "@/lib/execucao/servidor";
import { ID_ITEM, ehTipoNota, limparUrl } from "@/lib/execucao/regras";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true } | { ok: false; erro: string };

const UUID = /^[0-9a-f-]{36}$/i;
const SESSAO = { ok: false as const, erro: "Sua sessão expirou. Entre de novo." };

async function membroAtual() {
  const usuario = await obterUsuarioAtual();
  return usuario && usuario.papel === "membro" ? usuario : null;
}

/** O membro marca "concluí" ou desfaz. A função do banco confere item, dono e situação. */
export async function marcarItem(itemId: string, concluido: boolean): Promise<Resultado> {
  const usuario = await membroAtual();
  if (!usuario) return SESSAO;
  if (!ID_ITEM.test(itemId)) return { ok: false, erro: "Item inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("marcar_item", { p_item: itemId, p_concluido: concluido });
  if (error) {
    return {
      ok: false,
      erro: concluido
        ? "Não deu para marcar este item. Atualize a página."
        : "Este item já foi revisado pela equipe e não pode ser desfeito.",
    };
  }
  revalidatePath("/planejamento");
  return { ok: true };
}

export async function anexarLink(itemId: string, url: string, nome: string): Promise<Resultado> {
  const usuario = await membroAtual();
  if (!usuario) return SESSAO;
  if (!ID_ITEM.test(itemId)) return { ok: false, erro: "Item inválido." };
  const limpa = limparUrl(url);
  if (!limpa) return { ok: false, erro: "Confira o link (ex.: https://drive.google.com/...)." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("evidencias").insert({
    membro_id: usuario.id,
    item_id: itemId,
    autor_id: usuario.id,
    nome: (nome.trim() || new URL(limpa).hostname).slice(0, 200),
    url: limpa,
  });
  if (error)
    return { ok: false, erro: "Não conseguimos salvar o link. Se o item já foi confirmado, não aceita novas evidências." };
  revalidatePath("/planejamento");
  return { ok: true };
}

/** Registra um arquivo já enviado ao storage (na pasta do membro; o RLS confere). */
export async function registrarArquivo(itemId: string, caminho: string, nome: string, tamanho: number): Promise<Resultado> {
  const usuario = await membroAtual();
  if (!usuario) return SESSAO;
  if (!ID_ITEM.test(itemId) || !caminho.startsWith(`${usuario.id}/${itemId}/`) || caminho.includes("..")) {
    return { ok: false, erro: "Arquivo inválido." };
  }
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("evidencias").insert({
    membro_id: usuario.id,
    item_id: itemId,
    autor_id: usuario.id,
    nome: nome.trim().slice(0, 200) || "arquivo",
    arquivo_path: caminho,
    tamanho: Number.isFinite(tamanho) && tamanho >= 0 ? Math.round(tamanho) : null,
  });
  if (error) {
    await supabase.storage.from(BUCKET_EVIDENCIAS).remove([caminho]);
    return { ok: false, erro: "Não conseguimos registrar o arquivo. Tente de novo." };
  }
  revalidatePath("/planejamento");
  return { ok: true };
}

export async function removerEvidencia(id: string): Promise<Resultado> {
  const usuario = await membroAtual();
  if (!usuario) return SESSAO;
  if (!UUID.test(id)) return { ok: false, erro: "Evidência inválida." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("evidencias").delete().eq("id", id).select("arquivo_path");
  if (error || !data?.length) return { ok: false, erro: "Não deu para remover. Itens confirmados ficam travados." };
  const caminho = data[0].arquivo_path;
  if (caminho) await supabase.storage.from(BUCKET_EVIDENCIAS).remove([caminho]);
  revalidatePath("/planejamento");
  return { ok: true };
}

export async function criarNota(itemId: string, tipo: string, texto: string): Promise<Resultado> {
  const usuario = await membroAtual();
  if (!usuario) return SESSAO;
  if (!ID_ITEM.test(itemId) || !ehTipoNota(tipo)) return { ok: false, erro: "Nota inválida." };
  const limpo = texto.trim().slice(0, 3000);
  if (limpo.length < 2) return { ok: false, erro: "Escreva a nota." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("notas")
    .insert({ membro_id: usuario.id, item_id: itemId, autor_id: usuario.id, tipo, texto: limpo });
  if (error) return { ok: false, erro: "Não conseguimos salvar a nota. Tente de novo." };
  revalidatePath("/planejamento");
  return { ok: true };
}

export async function apagarNota(id: string): Promise<Resultado> {
  const usuario = await membroAtual();
  if (!usuario) return SESSAO;
  if (!UUID.test(id)) return { ok: false, erro: "Nota inválida." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("notas").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, erro: "Notas já respondidas não podem ser apagadas." };
  revalidatePath("/planejamento");
  return { ok: true };
}
