"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { ehTipoSala, limparLinkSala } from "@/lib/encontros";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true; mensagem: string } | { ok: false; erro: string };

export async function salvarSala(tipo: string, _anterior: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "admin") return { ok: false, erro: "Só o admin altera os encontros." };
  if (!ehTipoSala(tipo)) return { ok: false, erro: "Encontro inválido." };
  const nome = String(fd.get("nome") ?? "")
    .trim()
    .slice(0, 80);
  const quando = String(fd.get("quando") ?? "")
    .trim()
    .slice(0, 200);
  const link = limparLinkSala(fd.get("link"));
  if (!nome) return { ok: false, erro: "Dê um nome ao encontro." };
  if (link === "invalido") return { ok: false, erro: "Cole o link completo da sala, começando com https://" };
  const diaTexto = String(fd.get("dia_semana") ?? "");
  const dia = diaTexto === "" ? null : Number(diaTexto);
  if (dia !== null && !(Number.isInteger(dia) && dia >= 0 && dia <= 6)) return { ok: false, erro: "Dia da semana inválido." };
  const horaTexto = String(fd.get("hora") ?? "").trim();
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/.test(horaTexto) ? horaTexto : null;
  if (horaTexto && !hora) return { ok: false, erro: "Hora inválida (use 18:00)." };
  const aCada = fd.get("a_cada_semanas") === "2" ? 2 : 1;
  const refTexto = String(fd.get("referencia") ?? "").trim();
  const referencia = /^\d{4}-\d{2}-\d{2}$/.test(refTexto) ? refTexto : null;
  if (aCada === 2 && !referencia) return { ok: false, erro: "Encontro quinzenal: informe a data do próximo encontro." };
  const lembretes = fd.get("lembretes") === "on";

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("salas_encontro")
    .update({
      nome,
      quando,
      link,
      dia_semana: dia,
      hora,
      a_cada_semanas: aCada,
      referencia: aCada === 2 ? referencia : null,
      lembretes,
    })
    .eq("tipo", tipo)
    .select("tipo");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  revalidatePath("/mesa/encontros");
  revalidatePath("/");
  return { ok: true, mensagem: "Salvo. Os membros já veem o novo link." };
}

/** Inclui ou retira o membro da Cúpula (vê o Conselho da Cúpula). */
export async function definirCupula(membroId: string, naCupula: boolean): Promise<{ ok: boolean; erro?: string }> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "admin") return { ok: false, erro: "Só o admin altera a Cúpula." };
  if (!/^[0-9a-f-]{36}$/i.test(membroId)) return { ok: false, erro: "Membro inválido." };
  const supabase = await criarClienteServidor();
  const { error } = naCupula
    ? await supabase.from("membros_cupula").upsert({ perfil_id: membroId }, { onConflict: "perfil_id", ignoreDuplicates: true })
    : await supabase.from("membros_cupula").delete().eq("perfil_id", membroId);
  if (error) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  revalidatePath(`/equipe/membros/${membroId}`);
  return { ok: true };
}
