import "server-only";
import { enviarEmail } from "@/lib/email/enviar";
import { emailDossieEnviadoAdmin, emailItemDevolvido, emailNotaRespondida } from "@/lib/email/modelos";
import { planosPublicados } from "@/lib/execucao/servidor";
import { criarClienteServico } from "@/lib/supabase/servico";
import { origemPublica } from "./rodar";

/**
 * Avisos imediatos por e-mail. Rodam em segundo plano (after) e nunca lançam erro.
 * Registram em notificacoes sem endereço nem conteúdo; `chave` evita repetir o mesmo aviso.
 */
async function avisar(perfilId: string, gatilho: string, chave: string | null, msg: { assunto: string; html: string }) {
  const db = criarClienteServico();
  try {
    const { data: p } = await db.from("perfis").select("email").eq("id", perfilId).maybeSingle();
    if (!p?.email) return;
    const { data: reg, error } = await db
      .from("notificacoes")
      .insert({ destinatario_id: perfilId, gatilho, chave })
      .select("id")
      .single();
    if (error) {
      if (error.code !== "23505") console.error("[avisos] falha ao registrar", { gatilho, codigo: error.code });
      return;
    }
    const r = await enviarEmail(p.email, msg.assunto, msg.html);
    await db
      .from("notificacoes")
      .update(r.enviado ? { enviada_em: new Date().toISOString() } : { erro: r.motivo })
      .eq("id", reg.id);
  } catch {
    console.error("[avisos] falha no aviso", { gatilho });
  }
}

/** Victor (e quem mais for admin) recebe na hora o aviso de dossiê enviado. */
export async function avisarDossieEnviado(membroId: string, nomeMembro: string): Promise<void> {
  const { data: admins } = await criarClienteServico().from("perfis").select("id").eq("papel", "admin");
  const msg = emailDossieEnviadoAdmin(nomeMembro, `${origemPublica()}/mesa/planejamentos/${membroId}`);
  for (const a of admins ?? []) await avisar(a.id, "dossie_enviado", `dossie_enviado:${membroId}`, msg);
}

async function acaoDoItem(membroId: string, itemId: string): Promise<string> {
  const planos = await planosPublicados(criarClienteServico(), [membroId]);
  return planos.get(membroId)?.find((i) => i.id === itemId)?.acao ?? "Item do plano de ação";
}

export async function avisarItemDevolvido(membroId: string, itemId: string, comentario: string): Promise<void> {
  const db = criarClienteServico();
  const [{ data: p }, acao] = await Promise.all([
    db.from("perfis").select("nome").eq("id", membroId).maybeSingle(),
    acaoDoItem(membroId, itemId),
  ]);
  const url = `${origemPublica()}/planejamento#titulo-execucao`;
  await avisar(membroId, "item_devolvido", null, emailItemDevolvido(p?.nome ?? "", acao, comentario, url));
}

/** Uma vez por nota: editar a resposta depois não manda outro e-mail. */
export async function avisarNotaRespondida(notaId: string): Promise<void> {
  const db = criarClienteServico();
  const { data: n } = await db.from("notas").select("membro_id, item_id, resposta").eq("id", notaId).maybeSingle();
  if (!n?.resposta) return;
  const [{ data: p }, acao] = await Promise.all([
    db.from("perfis").select("nome").eq("id", n.membro_id).maybeSingle(),
    acaoDoItem(n.membro_id, n.item_id),
  ]);
  const url = `${origemPublica()}/planejamento#titulo-execucao`;
  await avisar(n.membro_id, "nota_respondida", `nota_respondida:${notaId}`, emailNotaRespondida(p?.nome ?? "", acao, url));
}
