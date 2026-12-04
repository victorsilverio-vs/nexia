"use server";

import { revalidatePath } from "next/cache";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { reprocessarEvento } from "@/lib/asaas/processar";
import { origemDoSite } from "@/lib/site";
import { criarClienteServico } from "@/lib/supabase/servico";

export type ResultadoReprocessar = { ok: boolean; mensagem: string };

export async function reprocessar(eventoId: string): Promise<ResultadoReprocessar> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeCadastrarMembros(usuario.papel)) return { ok: false, mensagem: "Seu perfil não pode fazer isso." };
  if (typeof eventoId !== "string" || !eventoId || eventoId.length > 200) return { ok: false, mensagem: "Aviso inválido." };

  const r = await reprocessarEvento(eventoId, `${await origemDoSite()}/entrar`);
  revalidatePath("/equipe/assinaturas");
  revalidatePath("/equipe");
  return { ok: r.ok, mensagem: r.resultado };
}

export type MudancaAssinatura = "cancelar" | "reativar" | "em_dia";

/**
 * A equipe marca a assinatura como cancelada (depois de cancelar no Asaas), reativa
 * ou marca em dia (pagamento combinado fora do Asaas). Só o servidor escreve nas assinaturas.
 */
export async function mudarAssinatura(id: number, mudanca: MudancaAssinatura): Promise<ResultadoReprocessar> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !podeCadastrarMembros(usuario.papel)) return { ok: false, mensagem: "Seu perfil não pode fazer isso." };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, mensagem: "Assinatura inválida." };
  const campos =
    mudanca === "cancelar"
      ? { status: "cancelada", cancelada_em: new Date().toISOString(), cancelada_por: usuario.id }
      : mudanca === "reativar" || mudanca === "em_dia"
        ? { status: "ativa", atrasada_desde: null, cancelada_em: null, cancelada_por: null }
        : null;
  if (!campos) return { ok: false, mensagem: "Mudança inválida." };
  const { data, error } = await criarClienteServico().from("assinaturas").update(campos).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, mensagem: "Não conseguimos salvar." };
  revalidatePath("/equipe/assinaturas");
  return {
    ok: true,
    mensagem:
      mudanca === "cancelar"
        ? "Cancelada. A pessoa tem 30 dias para baixar os documentos; depois, o acesso se encerra."
        : "Pronto: acesso liberado.",
  };
}
