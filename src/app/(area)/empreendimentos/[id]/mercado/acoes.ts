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
