"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true; mensagem: string } | { ok: false; erro: string };

const UUID = /^[0-9a-f-]{36}$/i;
const texto = (fd: FormData, c: string) =>
  String(fd.get(c) ?? "")
    .trim()
    .slice(0, 6000);
const data = (fd: FormData) => {
  const v = String(fd.get("data_conselho") ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};

async function admin() {
  const u = await obterUsuarioAtual();
  return u?.papel === "admin" ? u : null;
}

function revalidar(empreendimentoId: string) {
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  revalidatePath("/conselho");
}

/** Leva o empreendimento à pauta do Conselho da Cúpula, ou atualiza o item que já está na pauta. */
export async function salvarNaPauta(empreendimentoId: string, _a: Resultado | null, fd: FormData): Promise<Resultado> {
  if (!(await admin())) return { ok: false, erro: "Só o admin leva casos ao Conselho." };
  if (!UUID.test(empreendimentoId)) return { ok: false, erro: "Empreendimento inválido." };
  const resumo = texto(fd, "resumo");
  if (resumo.length < 10) return { ok: false, erro: "Escreva um resumo para a Cúpula (o que será analisado)." };
  const supabase = await criarClienteServidor();
  const pautaId = String(fd.get("pauta_id") ?? "");
  const { error } = UUID.test(pautaId)
    ? await supabase
        .from("conselho_pauta")
        .update({ resumo, data_conselho: data(fd) })
        .eq("id", pautaId)
    : await supabase.from("conselho_pauta").insert({ empreendimento_id: empreendimentoId, resumo, data_conselho: data(fd) });
  if (error) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  revalidar(empreendimentoId);
  return { ok: true, mensagem: UUID.test(pautaId) ? "Pauta atualizada." : "Na pauta do Conselho. A Cúpula já vê." };
}

export async function concluirAnalise(
  empreendimentoId: string,
  pautaId: string,
  _a: Resultado | null,
  fd: FormData,
): Promise<Resultado> {
  if (!(await admin())) return { ok: false, erro: "Só o admin conclui a análise." };
  if (!UUID.test(pautaId)) return { ok: false, erro: "Item inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("conselho_pauta")
    .update({ analisado_em: new Date().toISOString(), parecer: texto(fd, "parecer") || null })
    .eq("id", pautaId);
  if (error) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  revalidar(empreendimentoId);
  return { ok: true, mensagem: "Analisado. Saiu da vista da Cúpula." };
}

export async function retirarDaPauta(empreendimentoId: string, pautaId: string): Promise<Resultado> {
  if (!(await admin())) return { ok: false, erro: "Só o admin altera a pauta." };
  if (!UUID.test(pautaId)) return { ok: false, erro: "Item inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("conselho_pauta").delete().eq("id", pautaId);
  if (error) return { ok: false, erro: "Não conseguimos retirar. Tente de novo." };
  revalidar(empreendimentoId);
  return { ok: true, mensagem: "Retirado da pauta." };
}
