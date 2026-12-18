"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { vazio } from "@/lib/mercado/estudo";
import { UFS } from "@/lib/dossie/perguntas";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };

const ID = /^[0-9a-f-]{36}$/i;
const PAPEIS = ["titular", "socio", "parceiro_projeto"] as const;
const txt = (fd: FormData, c: string, max = 300) =>
  String(fd.get(c) ?? "")
    .trim()
    .slice(0, max);

function percentual(valor: string): number | null | "invalido" {
  if (!valor) return null;
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : "invalido";
}

/** Membro pede inclusão de participante ou alteração de dados: vira pendência na Mesa. */
export async function solicitar(empreendimentoId: string, _anterior: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (!ID.test(empreendimentoId)) return { ok: false, erro: "Empreendimento inválido." };

  const supabase = await criarClienteServidor();
  const { data: emp } = await supabase.from("empreendimentos").select("nome").eq("id", empreendimentoId).maybeSingle();
  if (!emp) return { ok: false, erro: "Empreendimento não encontrado." };

  const tipo = fd.get("tipo") === "incluir_participante" ? "incluir_participante" : "alteracao";
  let titulo: string;
  let detalhes: Record<string, unknown>;
  if (tipo === "incluir_participante") {
    const nome = txt(fd, "nome", 120);
    const email = txt(fd, "email", 200).toLowerCase();
    const papel = PAPEIS.includes(txt(fd, "papel") as (typeof PAPEIS)[number]) ? txt(fd, "papel") : "socio";
    const pct = percentual(txt(fd, "percentual", 10));
    if (nome.length < 2) return { ok: false, erro: "Informe o nome da pessoa." };
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, erro: "Confira o e-mail." };
    if (pct === "invalido") return { ok: false, erro: "Percentual entre 0 e 100." };
    titulo = `Incluir ${nome} em ${emp.nome}`;
    detalhes = { tipo, nome, email: email || null, papel, percentual: pct, observacao: txt(fd, "observacao", 1000) || null };
  } else {
    const pedido = txt(fd, "pedido", 2000);
    if (pedido.length < 5) return { ok: false, erro: "Descreva o que precisa mudar." };
    titulo = `Alteração em ${emp.nome}`;
    detalhes = { tipo, pedido };
  }

  const { error } = await supabase.from("pendencias").insert({
    tipo: "solicitacao",
    membro_id: usuario.id,
    empreendimento_id: empreendimentoId,
    titulo,
    detalhes,
  });
  if (error) return { ok: false, erro: "Não conseguimos registrar a solicitação. Tente de novo." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  return { ok: true, mensagem: "Solicitação enviada. A equipe NEXIA vai analisar e você acompanha a resposta aqui." };
}

async function exigirEquipe() {
  const usuario = await obterUsuarioAtual();
  return usuario && podeCadastrarMembros(usuario.papel) ? usuario : null;
}

/** Equipe muda a etapa do empreendimento com um clique: ela libera as ferramentas daquele empreendimento. */
export async function definirEtapaEmpreendimento(empreendimentoId: string, etapa: number): Promise<Resultado> {
  if (!(await exigirEquipe())) return { ok: false, erro: "Seu perfil não pode fazer isso." };
  if (!ID.test(empreendimentoId) || !Number.isInteger(etapa) || etapa < 1 || etapa > 7)
    return { ok: false, erro: "Etapa inválida." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("empreendimentos")
    .update({ etapa_atual: etapa })
    .eq("id", empreendimentoId)
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos mudar a etapa." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  revalidatePath("/empreendimentos");
  return { ok: true };
}

export async function atualizarEmpreendimento(
  empreendimentoId: string,
  _anterior: Resultado | null,
  fd: FormData,
): Promise<Resultado> {
  if (!(await exigirEquipe())) return { ok: false, erro: "Seu perfil não pode fazer isso." };
  if (!ID.test(empreendimentoId)) return { ok: false, erro: "Empreendimento inválido." };
  const nome = txt(fd, "nome", 200);
  if (nome.length < 2) return { ok: false, erro: "Informe o nome." };
  const uf = txt(fd, "uf", 2);
  const etapa = Number(txt(fd, "etapa_atual", 2));
  const area = txt(fd, "area_terreno", 20);
  const areaNum = area ? Number(area.replace(/\./g, "").replace(",", ".")) : null;
  if (areaNum !== null && (!Number.isFinite(areaNum) || areaNum < 0)) return { ok: false, erro: "Área inválida." };

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("empreendimentos")
    .update({
      nome,
      cidade: txt(fd, "cidade", 120) || null,
      uf: (UFS as readonly string[]).includes(uf) ? uf : null,
      bairro: txt(fd, "bairro", 120) || null,
      area_terreno: areaNum,
      situacao_terreno: txt(fd, "situacao_terreno", 300) || null,
      etapa_atual: etapa >= 1 && etapa <= 7 ? etapa : null,
      ideia: fd.get("ideia") === "on",
    })
    .eq("id", empreendimentoId)
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  return { ok: true, mensagem: "Salvo." };
}

export async function adicionarParticipante(
  empreendimentoId: string,
  _anterior: Resultado | null,
  fd: FormData,
): Promise<Resultado> {
  if (!(await exigirEquipe())) return { ok: false, erro: "Seu perfil não pode fazer isso." };
  const email = txt(fd, "email", 200).toLowerCase();
  const papel = txt(fd, "papel");
  const pct = percentual(txt(fd, "percentual", 10));
  if (!PAPEIS.includes(papel as (typeof PAPEIS)[number])) return { ok: false, erro: "Escolha o papel." };
  if (pct === "invalido") return { ok: false, erro: "Percentual entre 0 e 100." };

  const supabase = await criarClienteServidor();
  const { data: perfil } = await supabase.from("perfis").select("id").eq("email", email).maybeSingle();
  if (!perfil) return { ok: false, erro: "Não há membro com esse e-mail. Cadastre a pessoa em Membros primeiro." };
  const { error } = await supabase
    .from("participacoes")
    .upsert(
      { membro_id: perfil.id, empreendimento_id: empreendimentoId, papel, percentual: pct },
      { onConflict: "membro_id,empreendimento_id" },
    );
  if (error) return { ok: false, erro: "Não conseguimos incluir." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  return { ok: true, mensagem: "Participante incluído." };
}

/** Só o admin libera (ou retira) o business plan do membro neste empreendimento. O banco também barra. */
export async function liberarBusinessPlan(empreendimentoId: string, liberar: boolean): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (usuario?.papel !== "admin") return { ok: false, erro: "Só o admin libera o business plan." };
  if (!ID.test(empreendimentoId)) return { ok: false, erro: "Empreendimento inválido." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("empreendimentos")
    .update({ business_plan_liberado: liberar })
    .eq("id", empreendimentoId)
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar." };
  revalidatePath(`/empreendimentos/${empreendimentoId}`);
  return { ok: true };
}

/**
 * Move os estudos de uma pesquisa preliminar para um empreendimento de verdade (o dono dos dois, ou a equipe).
 * A pesquisa que fica vazia some. Depois, vai para o empreendimento.
 */
export async function moverPesquisaPreliminar(origem: string, destino: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(origem) || !ID.test(destino)) return { ok: false, erro: "Escolha um empreendimento." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("mover_pesquisa_preliminar", { p_origem: origem, p_destino: destino });
  if (error) {
    const conhecido = /Só o dono|Escolha um empreendimento|não encontrada/.exec(error.message);
    return { ok: false, erro: conhecido ? error.message : "Não conseguimos mover a pesquisa. Tente de novo." };
  }
  revalidatePath("/empreendimentos");
  revalidatePath(`/empreendimentos/${destino}`);
  redirect(`/empreendimentos/${destino}#mercado`);
}

/** Membro abre uma pesquisa preliminar de mercado, sem empreendimento: por trás nasce um empreendimento em ideia. */
export async function abrirPesquisaDeCidade(_anterior: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "membro") return { ok: false, erro: "Só membros abrem pesquisa preliminar." };
  const cidade = txt(fd, "cidade", 120);
  const uf = txt(fd, "uf", 2);
  const bairro = txt(fd, "bairro", 120);
  if (cidade.length < 2) return { ok: false, erro: "Informe a cidade." };
  if (!(UFS as readonly string[]).includes(uf)) return { ok: false, erro: "Escolha o estado." };
  const dados = vazio(`Mercado · ${cidade}/${uf}`);
  dados.regiao.cidade = cidade;
  dados.regiao.bairro = bairro;
  dados.partida.modo = "descobrir";
  dados.partida.terreno = "procurando";
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("criar_pesquisa_de_cidade", {
    p_cidade: cidade,
    p_uf: uf,
    p_bairro: bairro,
    p_dados: dados,
  });
  const linha = (data as { empreendimento_id: string; estudo_id: string }[] | null)?.[0];
  if (error || !linha) {
    return { ok: false, erro: /10 pesquisas/.test(error?.message ?? "") ? error!.message : "Não conseguimos abrir a pesquisa." };
  }
  revalidatePath("/empreendimentos");
  redirect(`/empreendimentos/${linha.empreendimento_id}/mercado/${linha.estudo_id}`);
}
