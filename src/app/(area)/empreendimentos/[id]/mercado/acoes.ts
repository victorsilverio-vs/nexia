"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailEstudoMercadoDecidido } from "@/lib/email/modelos";
import { podeEnviar } from "@/lib/mercado/calculo";
import { normalizar, vazio } from "@/lib/mercado/estudo";
import { FalhaIA, sugerirConclusaoIA } from "@/lib/mercado/ia";
import { hojeEmBrasilia } from "@/lib/negocios/regras";
import { MODELO_IA } from "@/lib/planejamento/ia";
import { origemDoSite } from "@/lib/site";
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
        ? "Este estudo foi aprovado e não muda mais. Recarregue a página."
        : "Não conseguimos salvar. Tente de novo.",
    };
  if (!data) return { ok: false, erro: "Este estudo foi enviado ou aprovado e não dá mais para editar. Recarregue a página." };
  return { ok: true, salvoEm: data.atualizado_em };
}

export async function apagarEstudoMercado(estudoId: string): Promise<Resultado> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const { data } = await s.supabase.from("estudos_mercado").delete().eq("id", estudoId).select("empreendimento_id");
  if (!data?.length) return { ok: false, erro: "Não foi possível apagar. Estudo enviado ou aprovado não se apaga." };
  caminhos(data[0].empreendimento_id);
  return { ok: true };
}

/** Envia para a Mesa do Victor. Confere no servidor o mínimo (cidade, público, 3 concorrentes, conclusão). */
export async function enviarEstudoMercado(estudoId: string): Promise<Resultado> {
  const s = await sessao();
  if (!s || !ID.test(estudoId)) return { ok: false, erro: "Estudo não encontrado." };
  const { data: atual } = await s.supabase
    .from("estudos_mercado")
    .select("empreendimento_id, dados, status")
    .eq("id", estudoId)
    .maybeSingle();
  if (!atual) return { ok: false, erro: "Estudo não encontrado." };
  if (!podeEnviar(normalizar(atual.dados)))
    return { ok: false, erro: "Faltam itens obrigatórios. Veja a lista de pendências na tela Enviar." };
  const { data, error } = await s.supabase
    .from("estudos_mercado")
    .update({ status: "enviado" })
    .eq("id", estudoId)
    .in("status", ["em_elaboracao", "devolvido"])
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos enviar. Recarregue a página e tente de novo." };
  caminhos(atual.empreendimento_id, estudoId);
  return { ok: true };
}

/** Só o admin: aprova, devolve com parecer ou reabre (volta para elaboração). */
export async function decidirEstudoMercado(
  estudoId: string,
  decisao: "aprovado" | "devolvido" | "em_elaboracao",
  parecer: string,
): Promise<Resultado> {
  const s = await sessao();
  if (!s || s.usuario.papel !== "admin" || !ID.test(estudoId)) return { ok: false, erro: "Só o Victor decide o estudo." };
  if (!["aprovado", "devolvido", "em_elaboracao"].includes(decisao)) return { ok: false, erro: "Decisão inválida." };
  const texto = parecer.trim().slice(0, 4000);
  if (decisao === "devolvido" && !texto) return { ok: false, erro: "Para devolver, escreva o que precisa ser ajustado." };
  const { data: atual } = await s.supabase
    .from("estudos_mercado")
    .select("empreendimento_id, nome, dados, status, enviado_por")
    .eq("id", estudoId)
    .maybeSingle();
  if (!atual) return { ok: false, erro: "Estudo não encontrado." };
  if (decisao === "aprovado" && !podeEnviar(normalizar(atual.dados)))
    return { ok: false, erro: "Faltam itens obrigatórios. Complete antes de aprovar." };

  const { error } = await s.supabase
    .from("estudos_mercado")
    .update({ status: decisao, ...(decisao === "em_elaboracao" ? {} : { parecer: texto || null }) })
    .eq("id", estudoId);
  if (error) return { ok: false, erro: "Não conseguimos registrar a decisão. Tente de novo." };

  // Sugestão da IA ainda sem decisão: registra o que virou (base para calibrar a IA).
  if (decisao !== "em_elaboracao") {
    const { data: sugestao } = await s.supabase
      .from("aprovacoes")
      .select("id")
      .eq("objeto_tipo", "estudo_mercado")
      .eq("objeto_id", estudoId)
      .is("decisao", null)
      .order("criado_em", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (sugestao)
      await s.supabase
        .from("aprovacoes")
        .update({
          decisao: decisao === "aprovado" ? "publicado" : "descartado",
          resultado: { conclusao: normalizar(atual.dados).conclusao.texto },
          decidido_por: s.usuario.id,
          decidido_em: new Date().toISOString(),
        })
        .eq("id", sugestao.id);

    // Avisa quem enviou.
    if (atual.enviado_por) {
      const { data: pessoa } = await s.supabase.from("perfis").select("nome, email").eq("id", atual.enviado_por).maybeSingle();
      if (pessoa?.email) {
        const url = `${await origemDoSite()}/empreendimentos/${atual.empreendimento_id}/mercado/${estudoId}`;
        const { assunto, html } = emailEstudoMercadoDecidido(pessoa.nome ?? "", atual.nome, decisao === "aprovado", texto, url);
        after(() => enviarEmail(pessoa.email, assunto, html));
      }
    }
  }
  caminhos(atual.empreendimento_id, estudoId);
  return { ok: true };
}

/** Só o admin, na revisão: a IA sugere o texto da conclusão a partir dos números já calculados. Fica registrado. */
export async function sugerirConclusao(estudoId: string, bruto: unknown): Promise<Resultado<{ texto: string }>> {
  const s = await sessao();
  if (!s || s.usuario.papel !== "admin" || !ID.test(estudoId)) return { ok: false, erro: "Só o Victor pede sugestão aqui." };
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
