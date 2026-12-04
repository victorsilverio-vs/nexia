"use server";

import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { dentroDoArrependimento, lerPedido, linkWhatsapp, mensagemWhatsapp } from "@/lib/cancelamento";
import { criarClienteServico, servicoConfigurado } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type ResultadoCancelamento = { ok: true; link: string | null } | { ok: false; erro: string };

/**
 * Registra o pedido na Mesa (com data) e devolve o link do WhatsApp com a mensagem pronta.
 * Não cancela nada: quem cancela é a equipe, depois de conversar com a pessoa.
 */
export async function pedirCancelamento(_anterior: ResultadoCancelamento | null, fd: FormData): Promise<ResultadoCancelamento> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (usuario.papel !== "membro" && usuario.papel !== "parceiro")
    return { ok: false, erro: "Só quem assina pode pedir cancelamento." };
  const r = lerPedido(fd);
  if (!r.ok) return r;

  const supabase = await criarClienteServidor();
  const { data: aberto } = await supabase
    .from("pendencias")
    .select("id")
    .eq("membro_id", usuario.id)
    .eq("status", "aberta")
    .eq("detalhes->>tipo", "cancelamento")
    .limit(1);
  if (aberto?.length) return { ok: false, erro: "Você já tem um pedido de cancelamento em andamento." };

  // Data de adesão: só o servidor lê as assinaturas. Sem ela, a equipe confere no Asaas.
  let adesao: string | null = null;
  if (servicoConfigurado()) {
    const { data } = await criarClienteServico()
      .from("assinaturas")
      .select("iniciada_em")
      .eq("membro_id", usuario.id)
      .order("iniciada_em", { ascending: false })
      .limit(1)
      .maybeSingle();
    adesao = data?.iniciada_em ?? null;
  }

  const { error } = await supabase.from("pendencias").insert({
    tipo: "solicitacao",
    membro_id: usuario.id,
    titulo: `Pedido de cancelamento: ${usuario.nome || "assinante"}`,
    detalhes: { tipo: "cancelamento", ...r.pedido, adesao_em: adesao, arrependimento: dentroDoArrependimento(adesao) },
  });
  if (error) return { ok: false, erro: "Não conseguimos registrar o pedido. Tente de novo." };
  return { ok: true, link: linkWhatsapp(process.env.WHATSAPP_CANCELAMENTO, mensagemWhatsapp(usuario.nome, r.pedido)) };
}
