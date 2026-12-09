import "server-only";
import { after } from "next/server";
import type { Respostas } from "@/lib/dossie/validacao";
import { avisarDossieEnviado } from "@/lib/lembretes/avisos";
import { criarClienteServico } from "@/lib/supabase/servico";
import { empreendimentosDoDossie } from "./do-dossie";

/**
 * Cria os empreendimentos informados no dossiê que ainda não existem (sem duplicar) e põe o membro como titular.
 * Usada no envio e quando o admin edita o dossiê na reunião. Falhas ficam no log, sem dados pessoais.
 */
export async function criarEmpreendimentosDoDossie(membroId: string, nomeMembro: string, respostas: Respostas): Promise<void> {
  const db = criarClienteServico();
  for (const novo of empreendimentosDoDossie(respostas, nomeMembro)) {
    const { data: criado, error } = await db
      .from("empreendimentos")
      .upsert({ ...novo, origem_membro_id: membroId }, { onConflict: "origem_membro_id,origem_item_id", ignoreDuplicates: true })
      .select("id");
    if (error) {
      console.error("[dossiê] falha ao criar empreendimento", { codigo: error.code });
      continue;
    }
    const id = criado?.[0]?.id;
    if (!id) continue; // já existia
    const { error: erroPart } = await db
      .from("participacoes")
      .upsert(
        { membro_id: membroId, empreendimento_id: id, papel: "titular" },
        { onConflict: "membro_id,empreendimento_id", ignoreDuplicates: true },
      );
    if (erroPart) console.error("[dossiê] falha ao criar participação", { codigo: erroPart.code });
  }
}

/**
 * Depois do envio do dossiê: cria os empreendimentos e abre a pendência "Dossiê enviado" na Mesa.
 * Falhas não desfazem o envio: ficam no log (sem dados pessoais) e a equipe completa à mão.
 */
export async function aposEnvioDoDossie(membroId: string, nomeMembro: string, respostas: Respostas): Promise<void> {
  const db = criarClienteServico();
  await criarEmpreendimentosDoDossie(membroId, nomeMembro, respostas);

  const { data: aberta } = await db
    .from("pendencias")
    .select("id")
    .eq("membro_id", membroId)
    .eq("tipo", "dossie_enviado")
    .eq("status", "aberta")
    .limit(1);
  if (!aberta?.length) {
    const { error } = await db.from("pendencias").insert({
      tipo: "dossie_enviado",
      membro_id: membroId,
      titulo: `Dossiê enviado: ${nomeMembro.trim() || "membro"}`,
      detalhes: {},
      criada_por: membroId,
    });
    if (error) console.error("[dossiê] falha ao abrir pendência", { codigo: error.code });
    else after(() => avisarDossieEnviado(membroId, nomeMembro));
  }
}
