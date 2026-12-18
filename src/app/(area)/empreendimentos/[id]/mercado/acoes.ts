"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { podeEnviar } from "@/lib/mercado/calculo";
import { normalizar, vazio } from "@/lib/mercado/estudo";
import { FalhaIA, sugerirConclusaoIA } from "@/lib/mercado/ia";
import { hojeEmBrasilia } from "@/lib/negocios/regras";
import { MODELO_IA } from "@/lib/planejamento/ia";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { criarClienteServico } from "@/lib/supabase/servico";
import { iaConfigurada } from "@/lib/mercado/ia-pesquisa";
import { rodarTarefaMercado } from "@/lib/mercado/tarefas";

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const ID = /^[0-9a-f-]{36}$/i;
const PAPEIS = ["admin", "equipe", "membro"];

async function sessao() {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !PAPEIS.includes(usuario.papel)) return null;
  return { usuario, supabase: await criarClienteServidor() };
}

const caminhos = (empreendimentoId: string, estudoId?: string) => {
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  if (estudoId) revalidatePath(`/empreendimentos/${empreendimentoId}/mercado/${estudoId}`);
  revalidatePath("/mesa");
};

export async function criarEstudoMercado(empreendimentoId: string): Promise<Resultado<{ id: string }>> {
  const s = await sessao();
  if (!s || !ID.test(empreendimentoId)) return { ok: false, erro: "Empreendimento não encontrado." };
  const { data: emp } = await s.supabase
    .from("empreendimentos")
    .select("nome, cidade, bairro, tipologias")
    .eq("id", empreendimentoId)
    .maybeSingle();
  if (!emp) return { ok: false, erro: "Empreendimento não encontrado." };
  const dados = vazio(`Mercado · ${emp.nome}`.slice(0, 200));
  dados.regiao.cidade = emp.cidade ?? "";
  dados.regiao.bairro = emp.bairro ?? "";
  // Cadastro sem tipologia definida ("Ainda não sei"): o estudo começa no caminho de descobrir o produto.
  const tipos = (emp.tipologias ?? []) as string[];
  if (!tipos.length || tipos.includes("nao_sei")) dados.partida.modo = "descobrir";
  const { data, error } = await s.supabase
    .from("estudos_mercado")
    .insert({ empreendimento_id: empreendimentoId, nome: dados.nome, dados })
    .select("id")
    .single();
  if (error?.code === "42501")
    return { ok: false, erro: "O estudo de mercado abre quando a etapa do empreendimento estiver definida. Fale com a equipe." };
  if (error || !data) return { ok: false, erro: "Não conseguimos criar o estudo. Tente de novo." };
  caminhos(empreendimentoId);
  return { ok: true, id: data.id };
}

/** Salvamento automático: o editor manda o estudo inteiro; o servidor valida antes de guardar. */
export async function salvarEstudoMercado(estudoId: string, bruto: unknown): Promise<Resultado<{ salvoEm: string }>> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const dados = normalizar(bruto);
  const nome = dados.nome.trim().slice(0, 200) || "Estudo de mercado";
  const { data, error } = await s.supabase
    .from("estudos_mercado")
    .update({ nome, dados })
    .eq("id", estudoId)
    .select("atualizado_em")
    .maybeSingle();
  if (error)
    return {
      ok: false,
      erro: /aprovado/i.test(error.message)
        ? "Este estudo foi concluído. Reabra para mudar."
        : "Não conseguimos salvar. Tente de novo.",
    };
  if (!data) return { ok: false, erro: "Este estudo foi concluído. Reabra para mudar." };
  return { ok: true, salvoEm: data.atualizado_em };
}

export async function apagarEstudoMercado(estudoId: string): Promise<Resultado> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const { data } = await s.supabase.from("estudos_mercado").delete().eq("id", estudoId).select("empreendimento_id");
  if (!data?.length) return { ok: false, erro: "Não foi possível apagar. Estudo concluído não se apaga: reabra antes." };
  caminhos(data[0].empreendimento_id);
  return { ok: true };
}

/**
 * Quem edita conclui o estudo: ele congela e passa a alimentar a viabilidade e o business plan. Não passa pela
 * Mesa: o estudo é do membro, feito com apoio da IA, sem validação da VS. Confere no servidor o mínimo.
 */
export async function concluirEstudoMercado(estudoId: string): Promise<Resultado> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const { data: atual } = await s.supabase
    .from("estudos_mercado")
    .select("empreendimento_id, dados")
    .eq("id", estudoId)
    .maybeSingle();
  if (!atual) return { ok: false, erro: "Estudo não encontrado." };
  if (!podeEnviar(normalizar(atual.dados)))
    return { ok: false, erro: "Faltam itens obrigatórios. Veja a lista na tela Concluir." };
  const { data, error } = await s.supabase
    .from("estudos_mercado")
    .update({ status: "aprovado" })
    .eq("id", estudoId)
    .in("status", ["em_elaboracao", "devolvido"])
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos concluir. Recarregue a página e tente de novo." };
  caminhos(atual.empreendimento_id, estudoId);
  return { ok: true };
}

/** Quem edita reabre o estudo concluído para mudar alguma coisa. */
export async function reabrirEstudoMercado(estudoId: string): Promise<Resultado> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const { data, error } = await s.supabase
    .from("estudos_mercado")
    .update({ status: "em_elaboracao" })
    .eq("id", estudoId)
    .eq("status", "aprovado")
    .select("empreendimento_id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos reabrir. Recarregue a página e tente de novo." };
  caminhos(data[0].empreendimento_id, estudoId);
  return { ok: true };
}

/** Quem edita pede à IA um texto para a conclusão, a partir do estudo e da análise. Fica registrado. */
export async function sugerirConclusao(estudoId: string, bruto: unknown): Promise<Resultado<{ texto: string }>> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const { data: pode } = await s.supabase.rpc("estudo_mercado_acesso", { p_estudo: estudoId, p_escrever: true });
  if (!pode) return { ok: false, erro: "Este estudo não pode ser alterado agora." };
  const { data: atual } = await s.supabase.from("estudos_mercado").select("empreendimento_id").eq("id", estudoId).maybeSingle();
  if (!atual) return { ok: false, erro: "Estudo não encontrado." };
  const { data: emp } = await s.supabase
    .from("empreendimentos")
    .select("nome, cidade, uf, bairro, area_terreno")
    .eq("id", atual.empreendimento_id)
    .maybeSingle();
  const descricao = emp
    ? [
        emp.nome,
        [emp.bairro, emp.cidade, emp.uf].filter(Boolean).join(", "),
        emp.area_terreno && `terreno de ${emp.area_terreno} m²`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  try {
    const texto = await sugerirConclusaoIA(normalizar(bruto), descricao, hojeEmBrasilia());
    await s.supabase.from("aprovacoes").insert({
      objeto_tipo: "estudo_mercado",
      objeto_id: estudoId,
      sugestao_ia: { modelo: MODELO_IA, conclusao: texto },
    });
    return { ok: true, texto };
  } catch (erro) {
    return { ok: false, erro: erro instanceof FalhaIA ? erro.message : "A sugestão falhou. Escreva à mão; nada trava." };
  }
}

// ---------- IA em segundo plano: análise de mercado, leitura do estudo contratado e busca de concorrentes ----------

export type TarefaMercado = {
  id: string;
  tipo: "ler_estudo" | "buscar_concorrentes" | "analisar_mercado";
  alvo: string | null;
  status: "rodando" | "pronta" | "falhou";
  resultado: unknown;
  erro: string | null;
  criado_em: string;
};

/** Por estudo, no máximo este número de pedidos à IA em 24 horas (custo e abuso). */
const LIMITE_TAREFAS_DIA = 10;

/**
 * Pede à IA uma leitura ou busca. Salva antes o estudo como está na tela (a IA lê a versão atual) e roda em
 * segundo plano; a tela acompanha com consultarTarefasMercado.
 */
export async function pedirIAMercado(
  estudoId: string,
  tipo: TarefaMercado["tipo"],
  alvo: string | null,
  bruto: unknown,
): Promise<Resultado<{ tarefaId: string }>> {
  const s = await sessao();
  if (!s || !ID.test(estudoId) || !["ler_estudo", "buscar_concorrentes", "analisar_mercado"].includes(tipo))
    return { ok: false, erro: "Estudo não encontrado." };
  if (!iaConfigurada()) return { ok: false, erro: "A IA não está disponível agora. Faça à mão; nada trava." };
  const { data: pode } = await s.supabase.rpc("estudo_mercado_acesso", { p_estudo: estudoId, p_escrever: true });
  if (!pode) return { ok: false, erro: "Este estudo não pode ser alterado agora." };
  const salvo = await salvarEstudoMercado(estudoId, bruto);
  if (!salvo.ok) return salvo;

  const db = criarClienteServico();
  const desde = new Date(Date.now() - 86_400_000).toISOString();
  const { data: recentes } = await db
    .from("tarefas_ia_mercado")
    .select("tipo, status, criado_em")
    .eq("estudo_id", estudoId)
    .gte("criado_em", desde);
  const dezMinutos = new Date(Date.now() - 600_000).toISOString();
  if ((recentes ?? []).some((t) => t.tipo === tipo && t.status === "rodando" && t.criado_em > dezMinutos))
    return { ok: false, erro: "A IA já está trabalhando nisso. Aguarde terminar." };
  if ((recentes ?? []).length >= LIMITE_TAREFAS_DIA)
    return { ok: false, erro: `Limite de ${LIMITE_TAREFAS_DIA} pedidos à IA por dia neste estudo. Tente amanhã ou faça à mão.` };

  const { data, error } = await db
    .from("tarefas_ia_mercado")
    .insert({ estudo_id: estudoId, tipo, alvo: alvo?.slice(0, 100) ?? null, criado_por: s.usuario.id })
    .select("id")
    .single();
  if (error || !data) return { ok: false, erro: "Não conseguimos pedir à IA. Tente de novo." };
  after(() => rodarTarefaMercado(data.id));
  return { ok: true, tarefaId: data.id };
}

/** Tarefas recentes do estudo ainda não trazidas (o RLS só devolve a quem vê o estudo). */
export async function consultarTarefasMercado(estudoId: string): Promise<TarefaMercado[]> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return [];
  const { data } = await s.supabase
    .from("tarefas_ia_mercado")
    .select("id, tipo, alvo, status, resultado, erro, criado_em")
    .eq("estudo_id", estudoId)
    .is("aplicada_em", null)
    .order("criado_em", { ascending: false })
    .limit(10);
  // Tarefa que passou de 10 minutos rodando foi interrompida pelo servidor.
  const limite = Date.now() - 600_000;
  return ((data ?? []) as TarefaMercado[]).map((t) =>
    t.status === "rodando" && new Date(t.criado_em).getTime() < limite
      ? { ...t, status: "falhou", erro: "A IA não terminou a tempo. Tente de novo ou faça à mão." }
      : t,
  );
}

/** O membro trouxe o resultado para o estudo (ou descartou): sai da lista de pendentes. */
export async function encerrarTarefaMercado(estudoId: string, tarefaId: string): Promise<Resultado> {
  const s = await sessao();
  if (!s || !ID.test(estudoId) || !ID.test(tarefaId)) return { ok: false, erro: "Tarefa não encontrada." };
  const { data: pode } = await s.supabase.rpc("estudo_mercado_acesso", { p_estudo: estudoId, p_escrever: true });
  if (!pode) return { ok: false, erro: "Este estudo não pode ser alterado agora." };
  const { error } = await criarClienteServico()
    .from("tarefas_ia_mercado")
    .update({ aplicada_em: new Date().toISOString() })
    .eq("id", tarefaId)
    .eq("estudo_id", estudoId)
    .or(`status.neq.rodando,criado_em.lt.${new Date(Date.now() - 600_000).toISOString()}`);
  return error ? { ok: false, erro: "Não deu certo. Tente de novo." } : { ok: true };
}
