"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { podeConfirmarItens } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { ID_ITEM } from "@/lib/execucao/regras";
import { avisarItemDevolvido } from "@/lib/lembretes/avisos";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true } | { ok: false; erro: string };

const UUID = /^[0-9a-f-]{36}$/i;
const DECISOES = ["confirmado", "devolvido", "reabrir"] as const;

/** Equipe ou admin confirma, devolve (com comentário) ou reabre um item. O banco confere as regras. */
export async function revisarItem(membroId: string, itemId: string, decisao: string, comentario: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeConfirmarItens(usuario.papel)) return { ok: false, erro: "Sem permissão." };
  if (!UUID.test(membroId) || !ID_ITEM.test(itemId) || !(DECISOES as readonly string[]).includes(decisao)) {
    return { ok: false, erro: "Pedido inválido." };
  }
  const texto = comentario.trim().slice(0, 2000);
  if (decisao === "devolvido" && texto.length < 3) return { ok: false, erro: "Explique ao membro o que ajustar." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("revisar_item", {
    p_membro: membroId,
    p_item: itemId,
    p_decisao: decisao,
    p_comentario: texto || null,
  });
  if (error) return { ok: false, erro: "Não deu para registrar. Alguém pode ter revisado antes; atualize a página." };
  if (decisao === "devolvido") after(() => avisarItemDevolvido(membroId, itemId, texto));
  revalidatePath("/equipe/execucao");
  revalidatePath(`/equipe/membros/${membroId}`);
  return { ok: true };
}
