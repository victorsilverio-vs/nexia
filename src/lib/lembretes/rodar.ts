import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { enviarEmail } from "@/lib/email/enviar";
import {
  emailDossieIncompleto,
  emailNegocioParado,
  emailViradaLancamento,
  emailLembreteEncontro,
  emailResumoEquipe,
  emailResumoMesa,
} from "@/lib/email/modelos";
import { criarClienteServico } from "@/lib/supabase/servico";
import { DIAS_PARA_ATUALIZAR } from "@/lib/negocios/regras";
import { atualizarValorAssinaturaAsaas, buscarAssinaturaAsaas, criarAssinaturaAsaas } from "@/lib/asaas/api";
import { MENSALIDADES_COM_DESCONTO_INDICADO, ajusteDaMensalidade, valorMensal } from "@/lib/indicacoes/desconto";
import { horaDaVirada, primeiroVencimento } from "@/lib/assinatura/virada";
import { agoraEmBrasilia, descreverData, janelaDoLembrete, lembretesDossieDevidos, proximaOcorrencia } from "./agenda";

/** Resumos e lembrete de dossiê saem a partir desta hora (Brasília), uma vez por dia. */
const HORA_DOS_RESUMOS = 9;
/** Pausa entre envios para respeitar o limite do Resend. */
const PAUSA_MS = 550;

export type Relatorio = { enviados: number; jaEnviados: number; falhas: number };

export function origemPublica(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://app.nexiavs.com.br").replace(/\/$/, "");
}

type Pessoa = { id: string; nome: string; email: string };

/**
 * Envia um aviso uma vez só por pessoa e chave. Registra antes de enviar (a chave é única no banco),
 * então duas rodadas simultâneas não duplicam. Nada de endereço nem conteúdo no registro ou no log.
 */
async function enviarUmaVez(
  db: SupabaseClient,
  r: Relatorio,
  p: Pessoa,
  gatilho: string,
  chave: string,
  msg: { assunto: string; html: string },
): Promise<void> {
  const { data, error } = await db.from("notificacoes").insert({ destinatario_id: p.id, gatilho, chave }).select("id").single();
  if (error) {
    if (error.code === "23505") r.jaEnviados++;
    else {
      r.falhas++;
      console.error("[lembretes] falha ao registrar aviso", { gatilho, codigo: error.code });
    }
    return;
  }
  const res = await enviarEmail(p.email, msg.assunto, msg.html);
  await db
    .from("notificacoes")
    .update(res.enviado ? { enviada_em: new Date().toISOString() } : { erro: res.motivo })
    .eq("id", data.id);
  if (res.enviado) r.enviados++;
  else r.falhas++;
  await new Promise((ok) => setTimeout(ok, PAUSA_MS));
}

async function pessoasPorPapel(db: SupabaseClient, papel: "admin" | "equipe" | "membro"): Promise<Pessoa[]> {
  const { data } = await db.from("perfis").select("id, nome, email").eq("papel", papel).not("email", "is", null);
  return (data ?? []).map((p) => ({ id: p.id, nome: p.nome ?? "", email: p.email }));
}

/** Membros que já aceitaram o Termo de Adesão (são os que participam dos encontros). */
async function membrosAtivos(db: SupabaseClient): Promise<Pessoa[]> {
  const [membros, { data: aceites }] = await Promise.all([
    pessoasPorPapel(db, "membro"),
    db.from("aceites_termo").select("perfil_id").eq("termo", "adesao_membro"),
  ]);
  const comTermo = new Set((aceites ?? []).map((a) => a.perfil_id));
  return membros.filter((m) => comTermo.has(m.id));
}

async function lembretesDeEncontros(db: SupabaseClient, agora: Date, r: Relatorio): Promise<void> {
  const { data: salas } = await db
    .from("salas_encontro")
    .select("tipo, nome, link, dia_semana, hora, a_cada_semanas, referencia, lembretes")
    .eq("lembretes", true)
    .not("link", "is", null);
  if (!salas?.length) return;

  let membros: Pessoa[] | null = null;
  let cupula: Set<string> | null = null;
  for (const s of salas) {
    const quando = proximaOcorrencia(
      { diaSemana: s.dia_semana, hora: s.hora, aCadaSemanas: s.a_cada_semanas, referencia: s.referencia },
      agora,
    );
    if (!quando) continue;
    const janela = janelaDoLembrete(quando, agora);
    if (!janela) continue;

    membros ??= await membrosAtivos(db);
    let destinatarios = membros;
    if (s.tipo === "conselho") {
      if (!cupula) {
        const { data } = await db.from("membros_cupula").select("perfil_id");
        cupula = new Set((data ?? []).map((c) => c.perfil_id));
      }
      destinatarios = membros.filter((m) => cupula!.has(m.id));
    }
    const chave = `${s.tipo}:${quando.toISOString()}:${janela}`;
    for (const p of destinatarios) {
      await enviarUmaVez(
        db,
        r,
        p,
        `lembrete_${s.tipo}`,
        chave,
        emailLembreteEncontro(p.nome, s.nome, descreverData(quando), s.link, janela),
      );
    }
  }
}

async function lembretesDeDossie(db: SupabaseClient, agora: Date, r: Relatorio): Promise<void> {
  const [{ data: convidados }, { data: enviados }] = await Promise.all([
    db
      .from("perfis")
      .select("id, nome, email, convidado_em")
      .eq("papel", "membro")
      .not("convidado_em", "is", null)
      .not("email", "is", null),
    db.from("dossies").select("membro_id").eq("status", "enviado"),
  ]);
  const jaEnviou = new Set((enviados ?? []).map((d) => d.membro_id));
  const url = `${origemPublica()}/dossie`;
  for (const p of convidados ?? []) {
    if (jaEnviou.has(p.id)) continue;
    const vez = lembretesDossieDevidos(new Date(p.convidado_em), agora);
    if (!vez) continue;
    await enviarUmaVez(
      db,
      r,
      { id: p.id, nome: p.nome ?? "", email: p.email },
      "dossie_incompleto",
      `dossie_incompleto:${vez}`,
      emailDossieIncompleto(p.nome ?? "", url, vez),
    );
  }
}

/** Negócio aberto sem atualização há mais de 15 dias: avisa o prestador uma vez a cada 15 dias de silêncio. */
async function lembretesDeNegocios(db: SupabaseClient, agora: Date, r: Relatorio): Promise<void> {
  const limite = new Date(agora.getTime() - DIAS_PARA_ATUALIZAR * 86_400_000).toISOString();
  const { data: negocios } = await db
    .from("negocios")
    .select("id, prestador_id, cliente_nome, status_em")
    .in("status", ["novo", "em_contato", "em_negociacao"])
    .lt("status_em", limite)
    .limit(500);
  if (!negocios?.length) return;
  const ids = [...new Set(negocios.map((x) => x.prestador_id))];
  const { data: pessoas } = await db.from("perfis").select("id, nome, email").in("id", ids).not("email", "is", null);
  const porId = new Map((pessoas ?? []).map((p) => [p.id, p]));
  for (const x of negocios) {
    const p = porId.get(x.prestador_id);
    if (!p) continue;
    const periodo = Math.floor((agora.getTime() - new Date(x.status_em).getTime()) / (DIAS_PARA_ATUALIZAR * 86_400_000));
    const chave = `negocio_parado:${x.id}:${x.status_em}:${periodo}`;
    const msg = emailNegocioParado(p.nome ?? "", x.cliente_nome, `${origemPublica()}/negocios/${x.id}`);
    await enviarUmaVez(db, r, { id: p.id, nome: p.nome ?? "", email: p.email }, "negocio_parado", chave, msg);
  }
}

/**
 * Virada do lançamento: 10 dias antes do fim dos 3 meses, cria no Asaas a assinatura mensal (R$ 497) do mesmo cliente
 * e avisa a pessoa. Reserva a linha antes de chamar o Asaas e procura assinatura já criada (mesma referência),
 * para nunca duplicar cobrança. Erro fica registrado na assinatura e a rotina tenta de novo na hora seguinte.
 */
async function virarLancamentos(db: SupabaseClient, agora: Date, r: Relatorio): Promise<void> {
  if (!process.env.ASAAS_API_KEY) return;
  const limite = new Date(agora.getTime() + 11 * 86_400_000).toISOString();
  const { data: lista } = await db
    .from("assinaturas")
    .select(
      "id, membro_id, asaas_cliente_id, ciclo, status, vence_em, asaas_assinatura_id, virada_tentada_em, desconto_amigo_restante",
    )
    .eq("ciclo", "lancamento_3m")
    .in("status", ["ativa", "atrasada"])
    .is("asaas_assinatura_id", null)
    .lte("vence_em", limite)
    .limit(100);
  for (const a of lista ?? []) {
    if (!horaDaVirada(a, agora)) continue;
    const umaHoraAtras = new Date(agora.getTime() - 3_600_000).toISOString();
    if (a.virada_tentada_em && a.virada_tentada_em > umaHoraAtras) continue;
    const { data: reservada } = await db
      .from("assinaturas")
      .update({ virada_tentada_em: agora.toISOString() })
      .eq("id", a.id)
      .is("asaas_assinatura_id", null)
      .or(`virada_tentada_em.is.null,virada_tentada_em.lt.${umaHoraAtras}`)
      .select("id");
    if (!reservada?.length) continue;

    const { data: p } = await db.from("perfis").select("id, nome, email, papel").eq("id", a.membro_id).maybeSingle();
    const parceiro = p?.papel === "parceiro";
    const vencimento = primeiroVencimento(a.vence_em!, agora);
    const referencia = `nexia-assinatura-${a.id}`;
    try {
      const valor = valorMensal(await amigosDe(db, a.membro_id), a.desconto_amigo_restante ?? 0);
      const id =
        (await buscarAssinaturaAsaas(a.asaas_cliente_id, referencia)) ??
        (await criarAssinaturaAsaas({
          cliente: a.asaas_cliente_id,
          valor,
          primeiroVencimento: vencimento,
          descricao: parceiro ? "Contribuição de Parceria NEXIA (mensal)" : "Assinatura NEXIA (mensal)",
          referencia,
        }));
      await db
        .from("assinaturas")
        .update({
          asaas_assinatura_id: id,
          mensal_desde: vencimento,
          virada_erro: null,
          valor_mensal: valor,
          valor_atualizado_em: agora.toISOString(),
        })
        .eq("id", a.id);
      if (p?.email) {
        const [ano, mes, dia] = vencimento.split("-");
        const msg = emailViradaLancamento(p.nome ?? "", `${dia}/${mes}/${ano}`, parceiro, `${origemPublica()}/`, valor);
        await enviarUmaVez(db, r, { id: p.id, nome: p.nome ?? "", email: p.email }, "virada_lancamento", `virada:${a.id}`, msg);
      }
    } catch (e) {
      const erro = (e instanceof Error ? e.message : "falha").slice(0, 300);
      await db.from("assinaturas").update({ virada_erro: erro }).eq("id", a.id);
      r.falhas++;
      console.error("[virada] falha ao criar a assinatura mensal", { assinatura: a.id, erro });
    }
  }
}

/** Amigos indicados que estão pagando (contam para o desconto de quem indicou). */
async function amigosDe(db: SupabaseClient, membroId: string): Promise<number> {
  const { data } = await db.rpc("amigos_pagando");
  return ((data ?? []) as { membro_id: string; amigos: number }[]).find((x) => x.membro_id === membroId)?.amigos ?? 0;
}

/** Quem entrou indicado ganha os 20% nas 3 mensalidades seguintes (uma vez só, marcada na assinatura). */
async function concederDescontoIndicado(db: SupabaseClient, agora: Date): Promise<void> {
  const { data: indicados } = await db.from("indicacoes_assinatura").select("indicado_id").limit(1000);
  const ids = (indicados ?? []).map((i) => i.indicado_id as string);
  if (!ids.length) return;
  await db
    .from("assinaturas")
    .update({ desconto_amigo_restante: MENSALIDADES_COM_DESCONTO_INDICADO, desconto_amigo_concedido_em: agora.toISOString() })
    .in("membro_id", ids)
    .is("desconto_amigo_concedido_em", null)
    .neq("status", "cancelada");
}

/**
 * Ajusta o valor da assinatura mensal no Asaas conforme os descontos de indicação. Abaixo do mínimo do Asaas,
 * não chama a API: marca a assinatura para a equipe pausar a cobrança à mão.
 */
async function ajustarDescontos(db: SupabaseClient, agora: Date, r: Relatorio): Promise<void> {
  const { data: lista } = await db
    .from("assinaturas")
    .select("id, membro_id, asaas_assinatura_id, valor_mensal, desconto_amigo_restante, desconto_erro")
    .not("asaas_assinatura_id", "is", null)
    .neq("status", "cancelada")
    .limit(1000);
  if (!lista?.length) return;
  const { data: amigos } = await db.rpc("amigos_pagando");
  const porMembro = new Map(((amigos ?? []) as { membro_id: string; amigos: number }[]).map((x) => [x.membro_id, x.amigos]));
  for (const a of lista) {
    const atual = a.valor_mensal === null ? null : Number(a.valor_mensal);
    const ajuste = ajusteDaMensalidade(atual, porMembro.get(a.membro_id) ?? 0, a.desconto_amigo_restante ?? 0);
    if (ajuste.acao === "nada") continue;
    if (ajuste.acao === "zerada") {
      await db
        .from("assinaturas")
        .update({
          valor_mensal: ajuste.valor,
          valor_atualizado_em: agora.toISOString(),
          desconto_erro: "Mensalidade zerada pelas indicações: pause a cobrança no Asaas.",
        })
        .eq("id", a.id);
      continue;
    }
    try {
      await atualizarValorAssinaturaAsaas(a.asaas_assinatura_id!, ajuste.valor);
      await db
        .from("assinaturas")
        .update({ valor_mensal: ajuste.valor, valor_atualizado_em: agora.toISOString(), desconto_erro: null })
        .eq("id", a.id);
    } catch (e) {
      const erro = (e instanceof Error ? e.message : "falha").slice(0, 300);
      await db.from("assinaturas").update({ desconto_erro: erro }).eq("id", a.id);
      r.falhas++;
      console.error("[descontos] falha ao ajustar a mensalidade", { assinatura: a.id });
    }
  }
}

async function resumosDiarios(db: SupabaseClient, data: string, r: Relatorio): Promise<void> {
  const origem = origemPublica();
  const [{ count: confirmar }, { count: pendencias }, { count: pauta }] = await Promise.all([
    db.from("execucao_itens").select("id", { count: "exact", head: true }).eq("status", "feito_membro"),
    db.from("pendencias").select("id", { count: "exact", head: true }).eq("status", "aberta").is("atribuida_a", null),
    db.from("notas").select("id", { count: "exact", head: true }).in("tipo", ["duvida", "necessidade"]).is("discutida_em", null),
  ]);

  if (confirmar) {
    for (const p of await pessoasPorPapel(db, "equipe")) {
      await enviarUmaVez(
        db,
        r,
        p,
        "resumo_equipe",
        `resumo_equipe:${data}`,
        emailResumoEquipe(confirmar, `${origem}/equipe/execucao`),
      );
    }
  }
  if (confirmar || pendencias || pauta) {
    const resumo = { pendencias: pendencias ?? 0, pauta: pauta ?? 0, confirmar: confirmar ?? 0 };
    for (const p of await pessoasPorPapel(db, "admin")) {
      await enviarUmaVez(db, r, p, "resumo_mesa", `resumo_mesa:${data}`, emailResumoMesa(resumo, `${origem}/`));
    }
  }
}

/** Roda tudo o que cabe neste momento. Chamada de hora em hora pela Vercel (vercel.json). Nunca lança erro. */
export async function rodarLembretes(agora = new Date()): Promise<Relatorio> {
  const db = criarClienteServico();
  const r: Relatorio = { enviados: 0, jaEnviados: 0, falhas: 0 };
  const etapas: [string, () => Promise<void>][] = [["encontros", () => lembretesDeEncontros(db, agora, r)]];
  const { data, hora } = agoraEmBrasilia(agora);
  if (hora >= HORA_DOS_RESUMOS) {
    etapas.push(
      ["dossiê", () => lembretesDeDossie(db, agora, r)],
      ["negócios", () => lembretesDeNegocios(db, agora, r)],
      ["indicados", () => concederDescontoIndicado(db, agora)],
      ["virada", () => virarLancamentos(db, agora, r)],
      ["descontos", () => ajustarDescontos(db, agora, r)],
      ["resumos", () => resumosDiarios(db, data, r)],
    );
  }
  for (const [nome, etapa] of etapas) {
    try {
      await etapa();
    } catch {
      r.falhas++;
      console.error("[lembretes] etapa falhou", { etapa: nome });
    }
  }
  return r;
}
