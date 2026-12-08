import "server-only";
import { buscarClienteAsaas } from "./api";
import { EVENTOS_DE_PAGAMENTO, EVENTO_ATRASO, decidir, venceEm, type AvisoAsaas } from "./webhook";
import { enviarEmail } from "@/lib/email/enviar";
import { emailPagamentoConfirmado } from "@/lib/email/modelos";
import { consomeDescontoIndicado } from "@/lib/indicacoes/desconto";
import { normalizarWhatsapp } from "@/lib/membros/validacao";
import { criarClienteServico } from "@/lib/supabase/servico";

export type Resultado = { ok: boolean; resultado: string };

/**
 * Processa um aviso de pagamento do Asaas. Pode ser chamado de novo para o mesmo evento
 * (o Asaas repete avisos): o que já foi feito não é refeito.
 * Retorna ok=false só em falha inesperada, para o Asaas tentar de novo.
 */
export async function processarAviso(aviso: AvisoAsaas, urlEntrar: string): Promise<Resultado> {
  const db = criarClienteServico();

  // 1. Registra o aviso uma vez só.
  const { error: erroInsercao } = await db.from("pagamentos_eventos").upsert(
    {
      evento_id: aviso.eventoId,
      tipo: aviso.tipo,
      pagamento_id: aviso.pagamentoId,
      cliente_id: aviso.clienteId,
      link_pagamento: aviso.linkPagamento,
      valor: aviso.valor,
      parcelamento_id: aviso.parcelamentoId,
      assinatura_id: aviso.assinaturaId,
      vencimento: aviso.vencimento,
    },
    { onConflict: "evento_id", ignoreDuplicates: true },
  );
  if (erroInsercao) return { ok: false, resultado: `falha ao registrar aviso (${erroInsercao.code})` };

  const { data: registro } = await db.from("pagamentos_eventos").select("processado_em").eq("evento_id", aviso.eventoId).single();
  if (registro?.processado_em) return { ok: true, resultado: "aviso já processado" };

  const concluir = async (campos: { resultado?: string; erro?: string; membro_id?: string }) => {
    await db
      .from("pagamentos_eventos")
      .update({ ...campos, processado_em: campos.erro ? null : new Date().toISOString() })
      .eq("evento_id", aviso.eventoId);
  };

  // 2a. Cobrança vencida: marca o atraso (o acesso é suspenso depois de 5 dias; ver lib/assinatura/acesso).
  if (aviso.tipo === EVENTO_ATRASO) return registrarAtraso(db, aviso, concluir);

  const agora = new Date();

  // 2. Cliente que já tem assinatura: só registra o pagamento (2ª, 3ª parcela, mensalidade criada na virada).
  //    Vale para qualquer cobrança dele, venha ou não de um link da NEXIA (a mensalidade não vem de link).
  if ((EVENTOS_DE_PAGAMENTO as readonly string[]).includes(aviso.tipo) && aviso.clienteId) {
    const { data: existente, error: erroBusca } = await db
      .from("assinaturas")
      .select("id, membro_id, ciclo, asaas_assinatura_id, desconto_amigo_restante")
      .eq("asaas_cliente_id", aviso.clienteId)
      .maybeSingle();
    if (erroBusca) {
      await concluir({ erro: `falha ao buscar assinatura (${erroBusca.code})` });
      return { ok: false, resultado: "falha ao buscar assinatura" };
    }
    if (existente) {
      // Assinatura mensal que veio do link do Asaas: guarda o id para ajustar o valor (desconto por indicação).
      const mensal =
        existente.asaas_assinatura_id ?? (existente.ciclo === "mensal" && aviso.assinaturaId ? aviso.assinaturaId : null);
      // Uma das 3 mensalidades com os 20% de quem foi indicado? Conta uma vez por cobrança.
      let jaContada = false;
      if (existente.desconto_amigo_restante > 0 && aviso.pagamentoId) {
        const { count } = await db
          .from("pagamentos_eventos")
          .select("evento_id", { count: "exact", head: true })
          .eq("pagamento_id", aviso.pagamentoId)
          .neq("evento_id", aviso.eventoId)
          .not("processado_em", "is", null);
        jaContada = (count ?? 0) > 0;
      }
      const consome = consomeDescontoIndicado({
        restante: existente.desconto_amigo_restante,
        assinaturaDoAviso: aviso.assinaturaId,
        assinaturaMensal: mensal,
        valorPago: aviso.valor,
        jaContada,
      });
      // Pagou: volta a ficar em dia. Assinatura cancelada pela equipe continua cancelada.
      await db
        .from("assinaturas")
        .update({
          ultimo_pagamento_em: agora.toISOString(),
          status: "ativa",
          atrasada_desde: null,
          ...(mensal && !existente.asaas_assinatura_id ? { asaas_assinatura_id: mensal } : {}),
          ...(consome ? { desconto_amigo_restante: existente.desconto_amigo_restante - 1 } : {}),
        })
        .eq("id", existente.id)
        .neq("status", "cancelada");
      await concluir({
        resultado: `pagamento registrado em assinatura existente${consome ? " (mensalidade com desconto de indicado)" : ""}`,
        membro_id: existente.membro_id,
      });
      return { ok: true, resultado: "pagamento registrado" };
    }
  }

  // 3. Primeiro pagamento: só os que vêm de um link da NEXIA criam conta.
  const decisao = decidir(aviso);
  if (decisao.acao === "ignorar") {
    await concluir({ resultado: `ignorado: ${decisao.motivo}` });
    return { ok: true, resultado: decisao.motivo };
  }
  const { faixa } = decisao;

  try {
    // 4. Primeiro pagamento: quem pagou?
    const cliente = await buscarClienteAsaas(aviso.clienteId!);
    if (!cliente.email) {
      await concluir({ erro: "cliente do Asaas sem e-mail: cadastrar o membro à mão" });
      return { ok: true, resultado: "cliente sem e-mail" };
    }

    // 5. Membro já existe (fundador, ou cadastrado pela equipe)? Senão, cria a conta.
    let parceiro = faixa.perfil === "parceiro";
    let membroId: string | null = null;
    let contaNova = false;
    const { data: perfil } = await db.from("perfis").select("id, papel").eq("email", cliente.email).maybeSingle();
    if (perfil && faixa.perfil === "conforme_cadastro") {
      // Turma fundadora: o link serve a membros e parceiros; vale o papel do cadastro.
      parceiro = perfil.papel === "parceiro";
      membroId = perfil.id;
    } else if (perfil) {
      // Uma conta, um papel: membro que paga o link de parceiro (ou o contrário) a equipe resolve à mão.
      if (parceiro !== (perfil.papel === "parceiro")) {
        await concluir({
          erro: parceiro
            ? `quem pagou o link de parceiro já tem conta como ${perfil.papel}: ajustar à mão`
            : "quem pagou o link de membro já tem conta como parceiro: ajustar à mão",
          membro_id: perfil.id,
        });
        return { ok: true, resultado: "papel diferente do link" };
      }
      membroId = perfil.id;
    } else {
      // Turma fundadora: e-mail anotado pela equipe em "parceiros esperados" já nasce parceiro.
      if (faixa.perfil === "conforme_cadastro") {
        const { data: esperado } = await db
          .from("parceiros_esperados")
          .select("email")
          .eq("email", cliente.email.trim().toLowerCase())
          .maybeSingle();
        parceiro = Boolean(esperado);
      }
      const whatsapp = normalizarWhatsapp(cliente.telefone ?? "");
      const { data: criado, error } = await db.auth.admin.createUser({
        email: cliente.email,
        email_confirm: true,
        user_metadata: { nome: cliente.nome, whatsapp: whatsapp === "invalido" ? null : whatsapp },
      });
      if (error || !criado.user) {
        // Outro aviso do mesmo pagamento pode ter criado a conta agora há pouco.
        const { data: deNovo } = await db.from("perfis").select("id").eq("email", cliente.email).maybeSingle();
        if (!deNovo) throw new Error(`falha ao criar conta (${error?.code ?? "sem código"})`);
        membroId = deNovo.id;
      } else {
        membroId = criado.user.id;
        contaNova = true;
      }
    }

    // 6. Papel e plano (membro: plano NEXIA; parceiro: papel parceiro, sem plano) e data do convite.
    await db
      .from("perfis")
      .update({
        ...(parceiro ? { papel: "parceiro" } : { plano_assinatura: "nexia" }),
        ...(contaNova ? { convidado_em: agora.toISOString() } : {}),
      })
      .eq("id", membroId);

    if (parceiro && faixa.perfil === "conforme_cadastro") {
      await db
        .from("parceiros_esperados")
        .update({ usado_em: agora.toISOString(), perfil_id: membroId })
        .eq("email", cliente.email.trim().toLowerCase())
        .is("usado_em", null);
    }

    // 6b. Dados para o Termo de Adesão (o membro confere e completa na primeira tela).
    if (cliente.documento) {
      await db.from("dados_contratuais").upsert(
        {
          perfil_id: membroId,
          tipo_pessoa: cliente.documento.length === 14 ? "pj" : "pf",
          nome: cliente.nome,
          documento: cliente.documento,
        },
        { onConflict: "perfil_id", ignoreDuplicates: true },
      );
    }

    // 7. Assinatura.
    const { error: erroAssinatura } = await db.from("assinaturas").upsert(
      {
        membro_id: membroId,
        asaas_cliente_id: aviso.clienteId!,
        ciclo: faixa.ciclo,
        origem: faixa.rotulo,
        valor_total: faixa.valorTotal ?? aviso.valor,
        parcelas: faixa.parcelas ?? null,
        iniciada_em: agora.toISOString(),
        vence_em: venceEm(faixa.ciclo, agora)?.toISOString() ?? null,
        ultimo_pagamento_em: agora.toISOString(),
        status: "ativa",
        // Link mensal do Asaas: a cobrança já pertence a uma assinatura recorrente de lá.
        asaas_assinatura_id: faixa.ciclo === "mensal" ? aviso.assinaturaId : null,
      },
      { onConflict: "asaas_cliente_id", ignoreDuplicates: true },
    );
    if (erroAssinatura) throw new Error(`falha ao gravar assinatura (${erroAssinatura.code})`);

    // 7b. Veio pelo link pessoal de alguém? Liga a indicação (desconto para os dois).
    await ligarIndicacaoPendente(db, cliente.email, membroId!, agora);

    // 8. E-mail de boas-vindas com o acesso.
    const { assunto, html } = emailPagamentoConfirmado(
      cliente.nome,
      `${urlEntrar}?email=${encodeURIComponent(cliente.email)}`,
      parceiro ? "parceiro" : "membro",
      faixa.ciclo === "lancamento_3m",
    );
    const envio = await enviarEmail(cliente.email, assunto, html);
    await db.from("notificacoes").insert({
      destinatario_id: membroId,
      gatilho: "pagamento_confirmado",
      canal: "email",
      enviada_em: envio.enviado ? new Date().toISOString() : null,
      erro: envio.enviado ? null : envio.motivo,
    });

    await concluir({
      resultado: `${contaNova ? (parceiro ? "parceiro criado" : "membro criado") : "assinatura ligada a conta existente"} (${faixa.rotulo})${envio.enviado ? "" : "; e-mail não saiu"}`,
      membro_id: membroId!,
    });
    return { ok: true, resultado: contaNova ? (parceiro ? "parceiro criado" : "membro criado") : "assinatura ligada" };
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : "erro desconhecido";
    console.error("[asaas] falha ao processar aviso", { evento: aviso.eventoId, mensagem });
    await concluir({ erro: mensagem.slice(0, 300) });
    return { ok: false, resultado: mensagem };
  }
}

/** Quem pagou tinha aberto o link pessoal de alguém: registra a indicação (a primeira vale). */
async function ligarIndicacaoPendente(db: ReturnType<typeof criarClienteServico>, email: string, perfilId: string, agora: Date) {
  const chave = email.trim().toLowerCase();
  const { data: pendente } = await db
    .from("indicacoes_pendentes")
    .select("indicador_id")
    .eq("email", chave)
    .is("usado_em", null)
    .maybeSingle();
  if (!pendente || pendente.indicador_id === perfilId) return;
  const { error } = await db
    .from("indicacoes_assinatura")
    .upsert(
      { indicado_id: perfilId, indicador_id: pendente.indicador_id, origem: "link" },
      { onConflict: "indicado_id", ignoreDuplicates: true },
    );
  if (error) {
    console.error("[asaas] indicação pelo link não ligada", { codigo: error.code });
    return;
  }
  await db.from("indicacoes_pendentes").update({ usado_em: agora.toISOString(), perfil_id: perfilId }).eq("email", chave);
}

async function registrarAtraso(
  db: ReturnType<typeof criarClienteServico>,
  aviso: AvisoAsaas,
  concluir: (campos: { resultado?: string; erro?: string; membro_id?: string }) => Promise<void>,
): Promise<Resultado> {
  if (!aviso.clienteId) {
    await concluir({ resultado: "ignorado: atraso sem cliente" });
    return { ok: true, resultado: "atraso sem cliente" };
  }
  const { data: a } = await db
    .from("assinaturas")
    .select("id, membro_id, status, atrasada_desde")
    .eq("asaas_cliente_id", aviso.clienteId)
    .maybeSingle();
  if (!a) {
    await concluir({ resultado: "ignorado: atraso de cliente sem assinatura na NEXIA" });
    return { ok: true, resultado: "sem assinatura" };
  }
  if (a.status === "cancelada") {
    await concluir({ resultado: "atraso de assinatura já cancelada: nada muda", membro_id: a.membro_id });
    return { ok: true, resultado: "assinatura cancelada" };
  }
  const vencimento = aviso.vencimento ?? new Date().toISOString().slice(0, 10);
  // Vale o atraso mais antigo ainda aberto.
  const desde = a.atrasada_desde && a.atrasada_desde < vencimento ? a.atrasada_desde : vencimento;
  const { error } = await db.from("assinaturas").update({ status: "atrasada", atrasada_desde: desde }).eq("id", a.id);
  if (error) {
    await concluir({ erro: `falha ao marcar atraso (${error.code})` });
    return { ok: false, resultado: "falha ao marcar atraso" };
  }
  await concluir({ resultado: `assinatura em atraso desde ${desde}`, membro_id: a.membro_id });
  return { ok: true, resultado: "atraso registrado" };
}

/**
 * Processa de novo um aviso que foi ignorado ou deu erro (ex.: configuração corrigida depois).
 * Avisos que já criaram ou atualizaram uma assinatura não são reprocessados.
 */
export async function reprocessarEvento(eventoId: string, urlEntrar: string): Promise<Resultado> {
  const db = criarClienteServico();
  const { data: ev } = await db
    .from("pagamentos_eventos")
    .select(
      "evento_id, tipo, pagamento_id, cliente_id, link_pagamento, valor, parcelamento_id, assinatura_id, vencimento, resultado, erro, processado_em",
    )
    .eq("evento_id", eventoId)
    .maybeSingle();
  if (!ev) return { ok: false, resultado: "aviso não encontrado" };

  const podeRefazer = Boolean(ev.erro) || !ev.processado_em || (ev.resultado ?? "").startsWith("ignorado");
  if (!podeRefazer) return { ok: false, resultado: "esse aviso já foi aplicado e não precisa ser processado de novo" };

  await db.from("pagamentos_eventos").update({ processado_em: null, resultado: null, erro: null }).eq("evento_id", eventoId);

  return processarAviso(
    {
      eventoId: ev.evento_id,
      tipo: ev.tipo,
      pagamentoId: ev.pagamento_id,
      clienteId: ev.cliente_id,
      linkPagamento: ev.link_pagamento,
      valor: ev.valor === null ? null : Number(ev.valor),
      parcelamentoId: ev.parcelamento_id,
      assinaturaId: ev.assinatura_id,
      vencimento: ev.vencimento,
    },
    urlEntrar,
  );
}
