"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailDecisaoComissao, emailIndicacaoRecebida, emailIndicadoComoCliente } from "@/lib/email/modelos";
import { origemPublica } from "@/lib/lembretes/rodar";
import { hojeEmBrasilia, lerAndamento, lerNovoNegocio, lerValor } from "@/lib/negocios/regras";
import { contatoDe, perfilVS } from "@/lib/negocios/servidor";
import { criarClienteServico, servicoConfigurado } from "@/lib/supabase/servico";
import { lerPercentual } from "@/lib/acordos/acordo";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Resultado = { ok: true; id?: string } | { ok: false; erro: string; erros?: Record<string, string> };

const ehEquipe = (papel: string) => papel === "admin" || papel === "equipe";
const ID = /^[0-9a-f-]{36}$/i;

function erroDoBanco(error: { code?: string; message?: string }): Resultado {
  if (error.code === "42501") return { ok: false, erro: "Você não tem permissão para isso." };
  console.error("[negocios] falha ao gravar", { codigo: error.code });
  return { ok: false, erro: "Não conseguimos gravar. Tente de novo." };
}

/** Pendência na Mesa do Victor ligada a um negócio (uma aberta por negócio e tipo). */
async function abrirPendencia(negocioId: string, membroId: string, tipo: "indicacao_vs" | "taxa_diferenciada", titulo: string) {
  if (!servicoConfigurado()) return;
  const db = criarClienteServico();
  const { data: aberta } = await db
    .from("pendencias")
    .select("id")
    .eq("status", "aberta")
    .eq("detalhes->>negocio_id", negocioId)
    .eq("detalhes->>tipo", tipo)
    .limit(1);
  if (aberta?.length) return;
  await db
    .from("pendencias")
    .insert({ tipo: "solicitacao", membro_id: membroId, titulo, detalhes: { tipo, negocio_id: negocioId } });
}

async function fecharPendencia(negocioId: string, tipo: "indicacao_vs" | "taxa_diferenciada", resposta: string) {
  if (!servicoConfigurado()) return;
  await criarClienteServico()
    .from("pendencias")
    .update({ status: "resolvida", resposta, resolvida_em: new Date().toISOString() })
    .eq("status", "aberta")
    .eq("detalhes->>negocio_id", negocioId)
    .eq("detalhes->>tipo", tipo);
}

/** Avisa o prestador da indicação nova. Falha de e-mail não desfaz o registro. */
async function avisarPrestador(prestadorId: string, negocioId: string, cliente: string, servico: string) {
  try {
    const c = await contatoDe(prestadorId);
    if (c) {
      const m = emailIndicacaoRecebida(c.nome, cliente, servico, `${origemPublica()}/negocios/${negocioId}`);
      await enviarEmail(c.email, m.assunto, m.html);
    }
  } catch {
    console.error("[negocios] falha ao avisar o prestador");
  }
}

/** Avisa o membro indicado como cliente, depois que quem atende aceitou (ou na hora, se a indicação é da VS). */
async function avisarMembroCliente(negocioId: string) {
  try {
    const { data: x } = await criarClienteServico()
      .from("negocios")
      .select("cliente_membro_id, indicador_id, prestador_id, servico, cliente_aceite")
      .eq("id", negocioId)
      .single();
    if (!x?.cliente_membro_id || x.cliente_aceite !== "aceito") return;
    const [c, ind, pres, vs] = await Promise.all([
      contatoDe(x.cliente_membro_id),
      x.indicador_id ? contatoDe(x.indicador_id) : Promise.resolve(null),
      contatoDe(x.prestador_id),
      perfilVS(criarClienteServico()),
    ]);
    const { data: parc } = await criarClienteServico()
      .from("parceiros")
      .select("nome_publico")
      .eq("perfil_id", x.prestador_id)
      .maybeSingle();
    const prestador =
      x.prestador_id === vs ? "VS Desenvolvimento Imobiliário" : parc?.nome_publico?.trim() || pres?.nome || "um parceiro";
    if (c) {
      const m = emailIndicadoComoCliente(
        c.nome,
        ind?.nome || "A equipe NEXIA",
        prestador,
        x.servico,
        `${origemPublica()}/negocios#para-voce`,
      );
      await enviarEmail(c.email, m.assunto, m.html);
    }
  } catch {
    console.error("[negocios] falha ao avisar o membro indicado");
  }
}

/**
 * Registro novo, sempre por quem indica: `indiquei` (membro ou parceiro aponta um prestador da plataforma)
 * ou `equipe` (equipe/admin registra qualquer um). O prestador não registra o que recebeu, para não duplicar.
 */
export async function registrarNegocio(tipo: "indiquei" | "equipe", _a: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  const equipe = ehEquipe(usuario.papel);
  if (tipo === "equipe" ? !equipe : usuario.papel !== "membro" && usuario.papel !== "parceiro") {
    return { ok: false, erro: "Você não tem permissão para isso." };
  }
  const r = lerNovoNegocio(fd);
  if (!r.ok) return r;
  const d = r.dados;
  if (d.clienteMembroId === usuario.id)
    return { ok: false, erro: "Você não pode indicar a si mesmo.", erros: { cliente_membro: "Escolha outro membro." } };

  const linha: Record<string, unknown> = {
    cliente_nome: d.clienteNome,
    cliente_contato: d.clienteContato || null,
    servico: d.servico,
    descricao: d.descricao || null,
    cliente_membro_id: d.clienteMembroId,
  };
  if (tipo === "indiquei") {
    if (!ID.test(d.prestadorId ?? ""))
      return { ok: false, erro: "Escolha para quem é a indicação.", erros: { prestador: "Escolha." } };
    linha.prestador_id = d.prestadorId;
    linha.indicador_id = usuario.id;
  } else {
    const indicador = String(fd.get("indicador") ?? "");
    const data = String(fd.get("indicado_em") ?? "");
    if (!ID.test(d.prestadorId ?? "")) return { ok: false, erro: "Escolha o prestador.", erros: { prestador: "Escolha." } };
    if (indicador === d.prestadorId)
      return { ok: false, erro: "Quem indica não pode ser o próprio prestador.", erros: { indicador: "Escolha outra pessoa." } };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeEmBrasilia()) {
      return { ok: false, erro: "Informe a data da indicação (até hoje).", erros: { indicado_em: "Data inválida." } };
    }
    linha.prestador_id = d.prestadorId;
    linha.indicador_id = ID.test(indicador) ? indicador : null;
    linha.indicado_em = data;
  }

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("negocios").insert(linha).select("id").single();
  if (error) {
    if (error.message?.includes("não é membro") || error.message?.includes("não pode ser quem indica")) {
      return {
        ok: false,
        erro: "Esse membro não pode ser o cliente desta indicação.",
        erros: { cliente_membro: "Escolha outro." },
      };
    }
    if (error.message?.includes("row-level security")) {
      return { ok: false, erro: "Esse prestador não pode receber indicações pela plataforma agora. Fale com a equipe." };
    }
    return erroDoBanco(error);
  }
  const { data: criado } = await supabase.from("negocios").select("cliente_nome, cliente_aceite").eq("id", data.id).single();
  const nomeCliente = criado?.cliente_nome ?? d.clienteNome;
  if (linha.prestador_id !== usuario.id) await avisarPrestador(String(linha.prestador_id), data.id, nomeCliente, d.servico);
  // Membro indicado: só fica sabendo depois que quem atende aceitar (indicação da VS já nasce aceita).
  if (d.clienteMembroId && criado?.cliente_aceite === "aceito") await avisarMembroCliente(data.id);
  // Indicação para a VS: também cai na Mesa do Victor.
  if (tipo === "indiquei" && linha.prestador_id === (await perfilVS(supabase))) {
    await abrirPendencia(data.id, usuario.id, "indicacao_vs", `Indicação para a VS: ${nomeCliente} · ${d.servico}`);
  }
  revalidatePath("/negocios");
  return { ok: true, id: data.id };
}

/** Andamento: o prestador (enquanto não conferido) ou a equipe. */
export async function atualizarAndamento(id: string, _a: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return { ok: false, erro: "Negócio não encontrado." };
  const r = lerAndamento(fd, hojeEmBrasilia());
  if (!r.ok) return r;
  const d = r.dados;
  const supabase = await criarClienteServidor();
  const { data: antes } = await supabase
    .from("negocios")
    .select("percentual_proposto, motivo_proposta, proposta_status, cliente_nome, prestador_id")
    .eq("id", id)
    .maybeSingle();
  const campos: Record<string, unknown> = {
    status: d.status,
    servico: d.servico,
    descricao: d.descricao || null,
    motivo_perda: d.motivoPerda,
    valor_fechado: d.valorFechado,
    fechado_em: d.fechadoEm,
    previsao_recebimento: d.previsaoRecebimento,
    recorrente: d.recorrente,
  };
  if (d.status === "reuniao_marcada") campos.reuniao_em = d.reuniaoEm;
  // Só reenvia a proposta se ela mudou: proposta igual não volta para a análise do Victor.
  const mudouProposta =
    Number(antes?.percentual_proposto ?? -1) !== (d.percentualProposto ?? -1) ||
    (antes?.motivo_proposta ?? null) !== d.motivoProposta;
  if (mudouProposta) {
    campos.percentual_proposto = d.percentualProposto;
    campos.motivo_proposta = d.motivoProposta;
  }
  const { data, error } = await supabase.from("negocios").update(campos).eq("id", id).select("id, proposta_status");
  if (error) {
    if (error.message?.includes("o cliente já pagou"))
      return { ok: false, erro: "O cliente já pagou: para mudar o fechamento, fale com a equipe NEXIA." };
    return erroDoBanco(error);
  }
  if (!data?.length) return { ok: false, erro: "Este negócio já foi conferido pela equipe ou não é seu." };
  if (mudouProposta && data[0].proposta_status === "pendente") {
    await abrirPendencia(
      id,
      String(antes?.prestador_id ?? usuario.id),
      "taxa_diferenciada",
      `Comissão diferenciada: ${d.percentualProposto?.toLocaleString("pt-BR")}% em ${antes?.cliente_nome ?? "negócio"}`,
    );
  } else if (mudouProposta && !d.percentualProposto && antes?.proposta_status === "pendente") {
    await fecharPendencia(id, "taxa_diferenciada", "O prestador retirou o pedido.");
  }
  revalidatePath(`/negocios/${id}`);
  revalidatePath("/negocios");
  return { ok: true };
}

/** Grava o caminho do comprovante já enviado ao Storage (pasta do prestador). */
export async function registrarComprovante(id: string, caminho: string | null): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return { ok: false, erro: "Negócio não encontrado." };
  if (caminho !== null && !caminho.startsWith(`${usuario.id}/${id}/`)) return { ok: false, erro: "Arquivo inválido." };
  const supabase = await criarClienteServidor();
  const { data: atual } = await supabase.from("negocios").select("comprovante").eq("id", id).maybeSingle();
  const { data, error } = await supabase.from("negocios").update({ comprovante: caminho }).eq("id", id).select("id");
  if (error) return erroDoBanco(error);
  if (!data?.length) return { ok: false, erro: "Este negócio já foi conferido pela equipe ou não é seu." };
  if (atual?.comprovante && atual.comprovante !== caminho) await supabase.storage.from("negocios").remove([atual.comprovante]);
  revalidatePath(`/negocios/${id}`);
  return { ok: true };
}

/** Equipe: liga o indicador, corrige a data da indicação e ajusta o percentual. */
export async function ajustarNegocio(id: string, _a: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ehEquipe(usuario.papel) || !ID.test(id)) return { ok: false, erro: "Você não tem permissão para isso." };
  const indicador = String(fd.get("indicador") ?? "");
  const data = String(fd.get("indicado_em") ?? "");
  const pctTexto = String(fd.get("percentual_manual") ?? "").trim();
  const pct = pctTexto ? lerPercentual(pctTexto) : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeEmBrasilia()) return { ok: false, erro: "Data da indicação inválida." };
  if (pctTexto && pct === null) return { ok: false, erro: "Percentual entre 0 e 100 (ex.: 1,5)." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("negocios")
    .update({ indicador_id: ID.test(indicador) ? indicador : null, indicado_em: data, percentual_manual: pct })
    .eq("id", id);
  if (error) {
    if (error.message?.includes("negocios_indicador_nao_prestador"))
      return { ok: false, erro: "Quem indica não pode ser o próprio prestador." };
    return erroDoBanco(error);
  }
  revalidatePath(`/negocios/${id}`);
  return { ok: true };
}

/** Equipe: confere o fechamento (a taxa congela) ou desfaz. */
export async function conferirNegocio(id: string, conferir: boolean): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ehEquipe(usuario.papel) || !ID.test(id)) return { ok: false, erro: "Você não tem permissão para isso." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("negocios")
    .update({ conferido_em: conferir ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return erroDoBanco(error);
  revalidatePath(`/negocios/${id}`);
  revalidatePath("/negocios");
  return { ok: true };
}

/** Equipe: apaga um registro feito por engano. */
export async function apagarNegocio(id: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ehEquipe(usuario.papel) || !ID.test(id)) return { ok: false, erro: "Você não tem permissão para isso." };
  const supabase = await criarClienteServidor();
  const { data: atual } = await supabase.from("negocios").select("comprovante").eq("id", id).maybeSingle();
  const { error } = await supabase.from("negocios").delete().eq("id", id);
  if (error) return erroDoBanco(error);
  if (atual?.comprovante) await supabase.storage.from("negocios").remove([atual.comprovante]);
  revalidatePath("/negocios");
  return { ok: true };
}

/** O prestador registra um pagamento do cliente (dispara o prazo da comissão). */
export async function registrarRecebimento(id: string, _a: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return { ok: false, erro: "Negócio não encontrado." };
  const valor = lerValor(String(fd.get("valor") ?? ""));
  const data = String(fd.get("recebido_em") ?? "");
  const erros: Record<string, string> = {};
  if (valor === null) erros.valor = "Informe o valor recebido (ex.: 30.000,00).";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeEmBrasilia()) erros.recebido_em = "Informe a data (até hoje).";
  if (Object.keys(erros).length) return { ok: false, erro: "Confira os campos destacados.", erros };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("negocios_recebimentos").insert({ negocio_id: id, valor, recebido_em: data });
  if (error) {
    if (error.message?.includes("row-level security"))
      return { ok: false, erro: "Só o prestador registra o pagamento do cliente, com o negócio fechado." };
    return erroDoBanco(error);
  }
  revalidatePath(`/negocios/${id}`);
  revalidatePath("/negocios");
  return { ok: true };
}

export async function apagarRecebimento(negocioId: string, recebimentoId: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(negocioId) || !ID.test(recebimentoId)) return { ok: false, erro: "Registro não encontrado." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("negocios_recebimentos").delete().eq("id", recebimentoId).select("id");
  if (error) return erroDoBanco(error);
  if (!data?.length) return { ok: false, erro: "Você não pode apagar este registro." };
  revalidatePath(`/negocios/${negocioId}`);
  return { ok: true };
}

/** Admin: aceita ou recusa a comissão diferenciada pedida pelo prestador. */
export async function decidirComissao(id: string, aceitar: boolean, comentario: string): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "admin" || !ID.test(id)) return { ok: false, erro: "Só o Victor decide a comissão." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("decidir_taxa_diferenciada", {
    p_negocio: id,
    p_aceitar: aceitar,
    p_comentario: comentario.trim().slice(0, 1000),
  });
  if (error) return erroDoBanco(error);
  await fecharPendencia(id, "taxa_diferenciada", aceitar ? "Comissão diferenciada aceita." : "Mantida a comissão da tabela.");
  try {
    const { data } = await supabase.from("negocios").select("prestador_id, cliente_nome").eq("id", id).maybeSingle();
    const c = data ? await contatoDe(data.prestador_id) : null;
    if (c) {
      const m = emailDecisaoComissao(c.nome, data!.cliente_nome, aceitar, `${origemPublica()}/negocios/${id}`);
      await enviarEmail(c.email, m.assunto, m.html);
    }
  } catch {
    console.error("[negocios] falha ao avisar a decisão da comissão");
  }
  revalidatePath(`/negocios/${id}`);
  revalidatePath("/mesa");
  return { ok: true };
}

/** O prestador abriu a indicação: some a marca de "novo" (e a pendência da Mesa, se for uma indicação para a VS). */
export async function marcarVisto(id: string): Promise<void> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return;
  const supabase = await criarClienteServidor();
  await supabase.rpc("marcar_negocio_visto", { p_negocio: id });
}

/** Quem atende aceita a indicação de um membro (o contato vai e o membro é avisado) ou recusa (fica perdido). */
export async function responderIndicacao(id: string, aceitar: boolean): Promise<Resultado> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !ID.test(id)) return { ok: false, erro: "Indicação não encontrada." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("responder_indicacao_prestador", { p_negocio: id, p_aceitar: aceitar });
  if (error)
    return {
      ok: false,
      erro: error.message?.includes("já foi respondida")
        ? "Esta indicação já foi respondida."
        : "Não deu para registrar agora. Tente de novo.",
    };
  if (aceitar && servicoConfigurado()) await avisarMembroCliente(id);
  revalidatePath("/negocios");
  revalidatePath(`/negocios/${id}`);
  revalidatePath("/");
  return { ok: true };
}
