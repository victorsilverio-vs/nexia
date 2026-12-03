"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { avisarNotaRespondida } from "@/lib/lembretes/avisos";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true } | { ok: false; erro: string };

const UUID = /^[0-9a-f-]{36}$/i;

/** Admin registra a resposta da nota e, se quiser, marca como discutida (sai da pré-pauta). */
export async function responderNota(id: string, resposta: string, discutida: boolean): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "admin") return { ok: false, erro: "Só o admin responde na pauta do Board." };
  if (!UUID.test(id)) return { ok: false, erro: "Nota inválida." };
  const texto = resposta.trim().slice(0, 3000);
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("notas")
    .update({ resposta: texto || null, discutida_em: discutida ? new Date().toISOString() : null })
    .eq("id", id)
    .select("membro_id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  if (texto) after(() => avisarNotaRespondida(id));
  revalidatePath("/mesa/board");
  return { ok: true };
}
