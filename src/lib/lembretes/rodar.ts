import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { enviarEmail } from "@/lib/email/enviar";
import {
  emailDossieIncompleto,
  emailNegocioParado,
  emailLembreteEncontro,
  emailResumoEquipe,
  emailResumoMesa,
} from "@/lib/email/modelos";
import { criarClienteServico } from "@/lib/supabase/servico";
import { DIAS_PARA_ATUALIZAR } from "@/lib/negocios/regras";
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
