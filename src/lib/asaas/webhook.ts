/**
 * Leitura do aviso (webhook) do Asaas. Funções puras, testadas.
 * Formato: { id: "evt_...", event: "PAYMENT_CONFIRMED", payment: { id, customer, paymentLink, value, installment, ... } }
 */
import { timingSafeEqual } from "node:crypto";
import { faixaPorLinkAsaas, idLinkAsaas, type CicloAssinatura, type Faixa } from "@/lib/assinatura/agenda";

/** Eventos que significam dinheiro confirmado (cartão aprovado ou Pix/boleto compensado). */
export const EVENTOS_DE_PAGAMENTO = ["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"] as const;

export type AvisoAsaas = {
  eventoId: string;
  tipo: string;
  pagamentoId: string | null;
  clienteId: string | null;
  linkPagamento: string | null;
  valor: number | null;
  parcelamentoId: string | null;
  /** Assinatura recorrente do Asaas a que a cobrança pertence (link mensal ou mensalidade criada na virada). */
  assinaturaId: string | null;
  /** Vencimento da cobrança (AAAA-MM-DD). */
  vencimento: string | null;
};

/** Cobrança vencida e não paga: marca a assinatura como atrasada (cláusula 3.4 do Termo). */
export const EVENTO_ATRASO = "PAYMENT_OVERDUE";

/** Confere o token combinado (cabeçalho asaas-access-token) em tempo constante. */
export function tokenValido(recebido: string | null, esperado: string | undefined): boolean {
  if (!recebido || !esperado) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null);

export function lerAviso(corpo: unknown): AvisoAsaas | null {
  if (typeof corpo !== "object" || corpo === null) return null;
  const c = corpo as Record<string, unknown>;
  const pagamento = (typeof c.payment === "object" && c.payment !== null ? c.payment : {}) as Record<string, unknown>;
  const eventoId = texto(c.id);
  const tipo = texto(c.event);
  if (!eventoId || !tipo) return null;
  return {
    eventoId,
    tipo,
    pagamentoId: texto(pagamento.id),
    clienteId: texto(pagamento.customer),
    linkPagamento: texto(pagamento.paymentLink),
    valor: typeof pagamento.value === "number" && Number.isFinite(pagamento.value) ? pagamento.value : null,
    parcelamentoId: texto(pagamento.installment),
    assinaturaId: texto(pagamento.subscription),
    vencimento:
      typeof pagamento.dueDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(pagamento.dueDate)
        ? pagamento.dueDate.slice(0, 10)
        : null,
  };
}

export type Decisao = { acao: "ignorar"; motivo: string } | { acao: "processar"; faixa: Faixa & { ciclo: CicloAssinatura } };

/** O que fazer com um aviso, antes de olhar o banco. */
export function decidir(aviso: AvisoAsaas): Decisao {
  if (!(EVENTOS_DE_PAGAMENTO as readonly string[]).includes(aviso.tipo)) {
    return { acao: "ignorar", motivo: `evento ${aviso.tipo} não libera acesso` };
  }
  if (!aviso.clienteId) return { acao: "ignorar", motivo: "aviso sem cliente" };
  const faixa =
    faixaPorLinkAsaas(aviso.linkPagamento) ??
    faixaDeFundador(aviso.linkPagamento) ??
    faixaDeParceiroFundador(aviso.linkPagamento) ??
    faixaDeParceiro(aviso.linkPagamento) ??
    faixaDePermuta(aviso.linkPagamento) ??
    faixaDeIsento(aviso.linkPagamento) ??
    faixaDeTeste(aviso.linkPagamento);
  if (!faixa || !faixa.ciclo) {
    return { acao: "ignorar", motivo: "pagamento não veio de um link da NEXIA" };
  }
  return { acao: "processar", faixa: faixa as Faixa & { ciclo: CicloAssinatura } };
}

/** Fim do acesso pago no lançamento: 3 meses depois do primeiro pagamento. Mensal: sem data. */
export function venceEm(ciclo: CicloAssinatura, inicio: Date): Date | null {
  if (ciclo !== "lancamento_3m") return null;
  const d = new Date(inicio);
  d.setMonth(d.getMonth() + 3);
  return d;
}

/**
 * Link de teste (ex.: R$ 5) para conferir o fluxo inteiro em produção com um pagamento real.
 * Configurado na variável ASAAS_LINK_TESTE com o id do link (o trecho depois de /c/).
 * Cria a conta como assinatura mensal; depois do teste, apague a variável.
 */
export function faixaDeTeste(linkId: string | null, idTeste = process.env.ASAAS_LINK_TESTE): Faixa | null {
  if (!linkId || !idTeste || linkId !== idTeste.trim()) return null;
  return { inicio: "2000-01-01T00:00:00-03:00", destino: "", rotulo: "Teste", ciclo: "mensal", parcelas: 1 };
}

/** Turma fundadora: 70% de desconto nos 3 meses do lançamento (3 × R$ 497 = R$ 1.491 → R$ 447,30). */
export const VALOR_FUNDADOR = 447.3;

/** Link da turma fundadora criado no Asaas (não é segredo). A variável ASAAS_LINK_FUNDADOR, se existir, substitui. */
export const LINK_FUNDADOR = "https://www.asaas.com/000/c/py8zivala0w2j003";

/**
 * Link da turma fundadora, enviado só aos fundadores (não aparece em /assinar). Funciona como o
 * lançamento: 3 meses contados do pagamento; depois, a assinatura mensal. Serve a membros e
 * parceiros: quem já tem conta mantém o papel; conta nova entra como membro (o admin ajusta na ficha).
 */
export function faixaDeFundador(linkId: string | null, config = process.env.ASAAS_LINK_FUNDADOR || LINK_FUNDADOR): Faixa | null {
  const id = config?.trim() ? (idLinkAsaas(config.trim()) ?? config.trim()) : null;
  if (!linkId || !id || linkId !== id) return null;
  return {
    inicio: "2000-01-01T00:00:00-03:00",
    destino: "",
    rotulo: "Turma fundadora 70%",
    ciclo: "lancamento_3m",
    valorTotal: VALOR_FUNDADOR,
    parcelas: 3,
    perfil: "conforme_cadastro",
  };
}

/** Valor da Contribuição de Parceria (cláusula 6.7 do Termo de Parceria). */
export const CONTRIBUICAO_PARCERIA = 497;

/** Link de assinatura dos parceiros do Hub criado no Asaas (não é segredo). A variável ASAAS_LINK_PARCEIRO, se existir, substitui. */
export const LINK_PARCEIRO = "https://www.asaas.com/000/c/hqbbnz8qoranb1m2";

/**
 * Link de assinatura dos parceiros do Hub (R$ 497/mês), com o endereço do link (https://www.asaas.com/c/...)
 * ou só o id. Quem paga por ele vira parceiro.
 */
export function faixaDeParceiro(linkId: string | null, config = process.env.ASAAS_LINK_PARCEIRO || LINK_PARCEIRO): Faixa | null {
  const id = config?.trim() ? (idLinkAsaas(config.trim()) ?? config.trim()) : null;
  if (!linkId || !id || linkId !== id) return null;
  return {
    inicio: "2000-01-01T00:00:00-03:00",
    destino: "",
    rotulo: `Parceiro R$ ${CONTRIBUICAO_PARCERIA}`,
    ciclo: "mensal",
    valorTotal: CONTRIBUICAO_PARCERIA,
    parcelas: 1,
    perfil: "parceiro",
  };
}

/** Rótulo da assinatura de quem entra pela permuta (o Termo de Parceria usa este nome na cláusula 6.7.1). */
export const ROTULO_PERMUTA = "Parceiro permuta";

/** Link de permuta criado no Asaas (pagamento único simbólico). A variável ASAAS_LINK_PERMUTA, se existir, substitui. */
export const LINK_PERMUTA = "https://www.asaas.com/000/c/k2xcyuqw2y4l9q33";

/**
 * Parceiro em permuta: paga um valor simbólico único só para o Asaas guardar os dados dele.
 * Entra como parceiro; não há cobrança mensal (pagamento único, sem renovação).
 */
export function faixaDePermuta(linkId: string | null, config = process.env.ASAAS_LINK_PERMUTA || LINK_PERMUTA): Faixa | null {
  const id = config?.trim() ? (idLinkAsaas(config.trim()) ?? config.trim()) : null;
  if (!linkId || !id || linkId !== id) return null;
  return {
    inicio: "2000-01-01T00:00:00-03:00",
    destino: "",
    rotulo: ROTULO_PERMUTA,
    ciclo: "mensal",
    parcelas: 1,
    perfil: "parceiro",
  };
}

/** Rótulo de quem entra pelo link de parceiro isento (cláusula 6.7.1 do Termo de Parceria). */
export const ROTULO_ISENTO = "Parceiro isento";

/** Link do parceiro isento (valor simbólico, só para o Asaas guardar os dados). A variável ASAAS_LINK_ISENTO, se existir, substitui. */
export const LINK_ISENTO = "https://www.asaas.com/000/c/5e0xxve9z3z3c6vc";

/**
 * Parceiro isento da Contribuição de Parceria (paga só a Taxa de Negócio do Acordo Comercial): paga um valor
 * simbólico único para o Asaas guardar os dados dele. Entra como parceiro, sem cobrança mensal.
 */
export function faixaDeIsento(linkId: string | null, config = process.env.ASAAS_LINK_ISENTO || LINK_ISENTO): Faixa | null {
  const id = config?.trim() ? (idLinkAsaas(config.trim()) ?? config.trim()) : null;
  if (!linkId || !id || linkId !== id) return null;
  return {
    inicio: "2000-01-01T00:00:00-03:00",
    destino: "",
    rotulo: ROTULO_ISENTO,
    ciclo: "mensal",
    parcelas: 1,
    perfil: "parceiro",
  };
}

/** Link da turma fundadora só para parceiros (mesmas condições). A variável ASAAS_LINK_PARCEIRO_FUNDADOR, se existir, substitui. */
export const LINK_PARCEIRO_FUNDADOR = "https://www.asaas.com/000/c/todukzyb8w1lwc8m";

/** Parceiro fundador: 70% de desconto nos 3 primeiros meses da Contribuição de Parceria. Quem paga entra como parceiro. */
export function faixaDeParceiroFundador(
  linkId: string | null,
  config = process.env.ASAAS_LINK_PARCEIRO_FUNDADOR || LINK_PARCEIRO_FUNDADOR,
): Faixa | null {
  const id = config?.trim() ? (idLinkAsaas(config.trim()) ?? config.trim()) : null;
  if (!linkId || !id || linkId !== id) return null;
  return {
    inicio: "2000-01-01T00:00:00-03:00",
    destino: "",
    rotulo: "Parceiro fundador 70%",
    ciclo: "lancamento_3m",
    valorTotal: VALOR_FUNDADOR,
    parcelas: 3,
    perfil: "parceiro",
  };
}
