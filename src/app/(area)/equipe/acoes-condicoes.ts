"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { enviarEmail } from "@/lib/email/enviar";
import { emailCondicaoMensalidade } from "@/lib/email/modelos";
import { descreverCondicao, lerCondicao, type Condicao } from "@/lib/assinatura/condicoes";
import { origemDoSite } from "@/lib/site";
import { criarClienteServico, servicoConfigurado } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { ResultadoSimples } from "./acoes";

const ID_VALIDO = /^[0-9a-f-]{36}$/i;

function revalidar(perfilId: string) {
  revalidatePath(`/equipe/membros/${perfilId}`);
  revalidatePath(`/equipe/parceiros/${perfilId}`);
  revalidatePath("/equipe/assinaturas");
}

/** Admin lança desconto, isenção ou início de cobrança na mensalidade de alguém e a pessoa recebe o combinado por e-mail. */
export async function lancarCondicao(
  perfilId: string,
  _anterior: ResultadoSimples | null,
  fd: FormData,
): Promise<ResultadoSimples> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "admin") return { ok: false, erro: "Só o admin lança condições da mensalidade." };
  if (!ID_VALIDO.test(perfilId)) return { ok: false, erro: "Pessoa inválida." };
  const campo = (n: string) => String(fd.get(n) ?? "");
  const lida = lerCondicao({
    tipo: campo("tipo"),
    mes: campo("mes"),
    meses: campo("meses"),
    percentual: campo("percentual"),
    valor: campo("valor"),
    motivo: campo("motivo"),
  });
  if (!lida.ok) return lida;

  const supabase = await criarClienteServidor();
  const { data: p } = await supabase.from("perfis").select("id, nome, email, papel").eq("id", perfilId).maybeSingle();
  if (!p || (p.papel !== "membro" && p.papel !== "parceiro"))
    return { ok: false, erro: "Condição de mensalidade é para membro ou parceiro." };

  const { data: criada, error } = await supabase
    .from("condicoes_mensalidade")
    .insert({
      perfil_id: perfilId,
      tipo: lida.tipo,
      percentual: lida.percentual,
      valor: lida.valor,
      desde: lida.desde,
      ate: lida.ate,
      motivo: lida.motivo,
    })
    .select("id, tipo, percentual, valor, desde, ate, motivo, cancelada_em, aplicada_em")
    .single();
  if (error || !criada) return { ok: false, erro: "Não conseguimos registrar a condição." };

  const parceiro = p.papel === "parceiro";
  const descricao = descreverCondicao(criada as unknown as Condicao, parceiro);
  let avisada = false;
  if (p.email) {
    const { assunto, html } = emailCondicaoMensalidade(p.nome ?? "", descricao, parceiro, `${await origemDoSite()}/`);
    const envio = await enviarEmail(p.email, assunto, html);
    avisada = envio.enviado;
    if (servicoConfigurado())
      await criarClienteServico()
        .from("notificacoes")
        .insert({
          destinatario_id: perfilId,
          gatilho: "condicao_mensalidade",
          canal: "email",
          enviada_em: envio.enviado ? new Date().toISOString() : null,
          erro: envio.enviado ? null : envio.motivo,
        });
  }
  revalidar(perfilId);
  return {
    ok: true,
    mensagem: `Condição registrada. ${avisada ? "A pessoa recebeu o combinado por e-mail." : "O e-mail não saiu: avise a pessoa pelo WhatsApp."}`,
  };
}

/** Admin cancela uma condição ainda não aplicada (a rotina devolve a mensalidade ao normal). Não avisa a pessoa. */
export async function cancelarCondicao(perfilId: string, condicaoId: number): Promise<ResultadoSimples> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || usuario.papel !== "admin") return { ok: false, erro: "Só o admin cancela condições da mensalidade." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("condicoes_mensalidade")
    .update({ cancelada_em: new Date().toISOString() })
    .eq("id", condicaoId)
    .eq("perfil_id", perfilId)
    .select("id");
  if (error) return { ok: false, erro: error.message.includes("Asaas") ? error.message : "Não conseguimos cancelar." };
  if (!data?.length) return { ok: false, erro: "Condição não encontrada." };
  revalidar(perfilId);
  return { ok: true, mensagem: "Condição cancelada. A cobrança volta ao normal na próxima rodada da rotina (até 1 hora)." };
}
