import "server-only";
import { MODELO_IA } from "@/lib/planejamento/ia";
import { criarClienteServico } from "@/lib/supabase/servico";
import { normalizar } from "./estudo";
import { analisarMercadoIA } from "./ia-analise";
import { FalhaIA, buscarConcorrentesIA, lerEstudoContratadoIA } from "./ia-pesquisa";

/** Tamanho máximo do PDF lido pela IA (o limite do pedido à Anthropic é 32 MB, já com a conversão). */
export const PDF_MAXIMO = 20 * 1024 * 1024;

/**
 * Roda uma tarefa da IA do estudo de mercado. Chamar em segundo plano (after()). Grava o resultado na
 * tarefa e a sugestão em aprovacoes; o estudo em si não muda (o membro traz o resultado e confere).
 * Nada de conteúdo do estudo nem dado pessoal no log.
 */
export async function rodarTarefaMercado(tarefaId: string): Promise<void> {
  const db = criarClienteServico();
  const { data: t } = await db
    .from("tarefas_ia_mercado")
    .select("id, estudo_id, tipo, alvo, status")
    .eq("id", tarefaId)
    .maybeSingle();
  if (!t || t.status !== "rodando") return;
  const concluir = (campos: Record<string, unknown>) =>
    db
      .from("tarefas_ia_mercado")
      .update({ ...campos, concluida_em: new Date().toISOString() })
      .eq("id", t.id);
  try {
    const { data: estudo } = await db
      .from("estudos_mercado")
      .select("dados, empreendimento_id")
      .eq("id", t.estudo_id)
      .maybeSingle();
    if (!estudo) throw new FalhaIA("Estudo não encontrado.");
    const dados = normalizar(estudo.dados);
    let resultado: unknown;
    if (t.tipo === "ler_estudo") {
      const externo = dados.externos.find((x) => x.id === t.alvo);
      if (!externo?.anexo || externo.anexo.tipo !== "pdf") throw new FalhaIA("Anexe o PDF do estudo contratado antes.");
      const { data: arquivo, error } = await db.storage.from("mercado").download(externo.anexo.caminho);
      if (error || !arquivo) throw new FalhaIA("Não conseguimos abrir o arquivo. Envie de novo.");
      if (arquivo.size > PDF_MAXIMO) throw new FalhaIA("O arquivo passa de 20 MB. Envie uma versão menor.");
      const base64 = Buffer.from(await arquivo.arrayBuffer()).toString("base64");
      resultado = await lerEstudoContratadoIA(base64, "application/pdf");
    } else {
      const { data: emp } = await db.from("empreendimentos").select("uf").eq("id", estudo.empreendimento_id).maybeSingle();
      resultado =
        t.tipo === "analisar_mercado"
          ? await analisarMercadoIA(dados, emp?.uf ?? "")
          : await buscarConcorrentesIA(dados, emp?.uf ?? "");
    }
    await concluir({ status: "pronta", resultado, erro: null });
    await db.from("aprovacoes").insert({
      objeto_tipo: "estudo_mercado",
      objeto_id: t.estudo_id,
      sugestao_ia: { modelo: MODELO_IA, tarefa: t.tipo, resultado },
    });
  } catch (erro) {
    const msg = erro instanceof FalhaIA ? erro.message : "A IA falhou. Tente de novo ou faça à mão; nada trava.";
    await concluir({ status: "falhou", erro: msg.slice(0, 300) });
    console.error("[mercado] tarefa da IA falhou", { tarefa: t.id, tipo: t.tipo });
  }
}
