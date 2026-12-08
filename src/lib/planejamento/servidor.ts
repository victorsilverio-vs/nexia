import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reaisDeMil } from "@/lib/dossie/perguntas";
import { dossieEmTexto } from "@/lib/dossie/texto";
import type { Respostas } from "@/lib/dossie/validacao";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { criarClienteServico } from "@/lib/supabase/servico";
import { normalizarConteudo } from "./conteudo";
import { FalhaIA, gerarRascunhoIA, iaConfigurada, MODELO_IA } from "./ia";
import { calcularTrajetoria, formatarReais, normalizarPremissas, PREMISSAS_PADRAO, type Premissas } from "./trajetoria";

export const CHAVE_ORIENTACOES = "orientacoes_planejamento";
/** Depois disso, um "gerando" é considerado travado e pode ser refeito. */
const GERACAO_TRAVADA_MS = 6 * 60 * 1000;

/** Premissas iniciais: padrão + o custo de vida ideal informado no dossiê. */
export function premissasDoDossie(respostas: Respostas): Premissas {
  const momento = (respostas?.momento as Record<string, unknown> | undefined) ?? {};
  // Novo campo em milhares; o antigo (em reais) vale para quem respondeu antes da troca.
  const custo =
    Number(momento.custo_vida_ideal_mil) > 0
      ? reaisDeMil(Number(momento.custo_vida_ideal_mil))
      : Number(momento.custo_vida_ideal);
  return normalizarPremissas({ ...PREMISSAS_PADRAO, ...(custo > 0 ? { custoVidaMensal: custo } : {}) });
}

/** Garante que o membro tem um planejamento (rascunho). Usa o cliente de serviço. */
export async function garantirPlanejamento(servico: SupabaseClient, membroId: string): Promise<string> {
  const { data: existente } = await servico.from("planejamentos").select("id").eq("membro_id", membroId).maybeSingle();
  if (existente) return existente.id;
  const { data: dossie } = await servico.from("dossies").select("respostas").eq("membro_id", membroId).maybeSingle();
  const { data, error } = await servico
    .from("planejamentos")
    .insert({ membro_id: membroId, premissas: premissasDoDossie((dossie?.respostas as Respostas) ?? {}) })
    .select("id")
    .single();
  if (error) {
    // Corrida com outra criação: lê de novo.
    const { data: outro } = await servico.from("planejamentos").select("id").eq("membro_id", membroId).single();
    return outro!.id;
  }
  return data.id;
}

export function trajetoriaEmTexto(p: Premissas): string {
  const t = calcularTrajetoria(p);
  const linhas = t.linhas.map(
    (l) =>
      `- Ciclo ${l.ciclo} (anos ${l.anoInicio}–${l.anoFim}): participação ${l.participacaoPct}% do lado do originador, lucro líquido do membro ${formatarReais(l.lucroMembro)}, acumulado ${formatarReais(l.acumulado)}`,
  );
  return [
    `Custo de vida ideal: ${formatarReais(p.custoVidaMensal)}/mês. Meta de patrimônio: ${formatarReais(t.metaPatrimonio)} em ${p.prazoAnos} anos` +
      (t.metaReinvestimento > 0
        ? ` (${formatarReais(t.metaPadraoVida)} aplicados para pagar o padrão de vida e ${formatarReais(t.metaReinvestimento)} para seguir reinvestindo em novos empreendimentos).`
        : "."),
    `Empreendimento de referência: VGV ${formatarReais(p.vgv)}, lucro estimado ${formatarReais(p.lucro)}, ${p.investidoresPct}% do lucro para investidores.`,
    ...linhas,
    t.cicloMeta ? `A meta é alcançada no ciclo ${t.cicloMeta}.` : "Com estas premissas a meta não é alcançada no prazo.",
  ].join("\n");
}

function semNomes(texto: string, nome: string): string {
  const partes = nome.split(/\s+/).filter((p) => p.length > 2);
  return partes.reduce(
    (t, p) => t.replace(new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "o membro"),
    texto,
  );
}

async function exemplosAprovados(servico: SupabaseClient, membroId: string): Promise<string[]> {
  const { data: marcados } = await servico
    .from("planejamentos")
    .select("id, membro_id")
    .eq("usar_como_exemplo", true)
    .neq("membro_id", membroId)
    .gt("versao_publicada", 0)
    .order("atualizado_em", { ascending: false })
    .limit(2);
  const exemplos: string[] = [];
  for (const m of marcados ?? []) {
    const [{ data: versao }, { data: perfil }] = await Promise.all([
      servico
        .from("planejamentos_versoes")
        .select("conteudo")
        .eq("planejamento_id", m.id)
        .order("versao", { ascending: false })
        .limit(1)
        .maybeSingle(),
      servico.from("perfis").select("nome").eq("id", m.membro_id).maybeSingle(),
    ]);
    if (versao) exemplos.push(semNomes(JSON.stringify(normalizarConteudo(versao.conteudo), null, 1), perfil?.nome ?? ""));
  }
  return exemplos;
}

/**
 * Gera o rascunho pela IA e grava no planejamento. Nunca lança: a plataforma funciona sem a IA.
 * Chamar em segundo plano (after()).
 */
export async function gerarRascunho(membroId: string, opcoes: { forcar?: boolean } = {}): Promise<void> {
  let servico: SupabaseClient;
  try {
    servico = criarClienteServico();
  } catch {
    return;
  }
  const planejamentoId = await garantirPlanejamento(servico, membroId);
  if (!iaConfigurada()) {
    await servico.from("planejamentos").update({ ia_status: "sem_ia", ia_erro: "IA não configurada." }).eq("id", planejamentoId);
    return;
  }

  const { data: atual } = await servico
    .from("planejamentos")
    .select("ia_status, ia_iniciada_em, premissas, conteudo, dica")
    .eq("id", planejamentoId)
    .single();
  const emAndamento =
    atual?.ia_status === "gerando" &&
    atual.ia_iniciada_em &&
    Date.now() - new Date(atual.ia_iniciada_em).getTime() < GERACAO_TRAVADA_MS;
  if (emAndamento && !opcoes.forcar) return;
  await servico
    .from("planejamentos")
    .update({ ia_status: "gerando", ia_erro: null, ia_iniciada_em: new Date().toISOString() })
    .eq("id", planejamentoId);

  try {
    const [{ data: perfil }, { data: dossie }, { data: parts }, { data: orient }, exemplos] = await Promise.all([
      servico.from("perfis").select("nome").eq("id", membroId).single(),
      servico.from("dossies").select("respostas").eq("membro_id", membroId).maybeSingle(),
      servico
        .from("participacoes")
        .select("papel, empreendimentos(nome, cidade, uf, etapa_atual, situacao_terreno)")
        .eq("membro_id", membroId),
      servico.from("configuracoes").select("valor").eq("chave", CHAVE_ORIENTACOES).maybeSingle(),
      exemplosAprovados(servico, membroId),
    ]);
    const empreendimentos = (parts ?? [])
      .map((p) => {
        const e = p.empreendimentos as unknown as {
          nome: string;
          cidade: string | null;
          uf: string | null;
          etapa_atual: number | null;
          situacao_terreno: string | null;
        } | null;
        if (!e) return null;
        return `- ${e.nome} (${[e.cidade, e.uf].filter(Boolean).join("/") || "local a definir"}), papel: ${p.papel}, etapa: ${
          e.etapa_atual ? `${e.etapa_atual}. ${ETAPAS[e.etapa_atual - 1]}` : "a definir"
        }${e.situacao_terreno ? `, terreno: ${e.situacao_terreno}` : ""}`;
      })
      .filter(Boolean)
      .join("\n");

    // Etapa atual: a do empreendimento em que o membro é titular (a primeira definida), senão a de qualquer outro.
    const etapas = (parts ?? [])
      .map((p) => ({
        papel: p.papel,
        etapa: (p.empreendimentos as unknown as { etapa_atual: number | null } | null)?.etapa_atual ?? null,
      }))
      .filter((x) => x.etapa);
    const etapaAtual = (etapas.find((x) => x.papel === "titular") ?? etapas[0])?.etapa ?? null;

    // Dia e horário dos encontros, como o admin configurou, para o monitoramento citar certo.
    const { data: salas } = await servico.from("salas_encontro").select("nome, quando").in("tipo", ["board", "live"]);
    const encontros = (salas ?? []).map((x) => `- ${x.nome}: ${x.quando}`).join("\n");

    const resultado = await gerarRascunhoIA({
      primeiroNome: (perfil?.nome ?? "").split(" ")[0] || "o membro",
      dossie: dossieEmTexto((dossie?.respostas as Respostas) ?? {}),
      empreendimentos,
      trajetoria: trajetoriaEmTexto(normalizarPremissas(atual?.premissas)),
      etapaAtual,
      orientacoes: orient?.valor ?? "",
      encontros,
      exemplos,
      dica: atual?.dica ?? "",
      rascunhoAtual: temConteudo(atual?.conteudo) ? JSON.stringify(atual!.conteudo) : "",
    });

    await servico
      .from("planejamentos")
      .update({
        conteudo: resultado.conteudo,
        // Guarda o rascunho que existia, para o admin poder voltar a ele.
        ...(temConteudo(atual?.conteudo) ? { conteudo_anterior: atual!.conteudo } : {}),
        ia_status: "pronto",
        ia_erro: null,
      })
      .eq("id", planejamentoId);
    await servico.from("aprovacoes").insert({
      objeto_tipo: "planejamento",
      objeto_id: planejamentoId,
      sugestao_ia: { modelo: resultado.modelo ?? MODELO_IA, conteudo: resultado.conteudo },
    });
  } catch (erro) {
    const mensagem = erro instanceof FalhaIA ? erro.message : "Falha inesperada ao gerar o rascunho.";
    console.error(`[planejamento] rascunho da IA falhou: ${mensagem}`);
    await servico.from("planejamentos").update({ ia_status: "erro", ia_erro: mensagem }).eq("id", planejamentoId);
  }
}

/** O rascunho tem algum texto ou ação? (Planejamento recém-criado vem vazio.) */
export function temConteudo(conteudo: unknown): boolean {
  if (!conteudo || typeof conteudo !== "object") return false;
  return Object.values(conteudo as Record<string, unknown>).some((v) =>
    Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim().length > 0 : Boolean(v),
  );
}
