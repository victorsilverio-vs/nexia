/**
 * Desconto por indicação de assinantes. Regras puras, testadas (decisão do Victor):
 *   * quem indica: 10% por pessoa indicada que está pagando, somando sem teto, até zerar;
 *   * quem foi indicado: 20% nas 3 mensalidades seguintes à entrada (soma com promoção de lançamento);
 *   * os dois descontos se somam na mesma pessoa; nunca vira crédito nem dinheiro.
 */
import { MENSALIDADE } from "@/lib/assinatura/virada";

export const DESCONTO_POR_AMIGO = 0.1;
export const DESCONTO_INDICADO = 0.2;
export const MENSALIDADES_COM_DESCONTO_INDICADO = 3;
/** Menor cobrança que o Asaas aceita. Abaixo disso, a mensalidade fica zerada e a equipe pausa a cobrança. */
export const VALOR_MINIMO_ASAAS = 5;

const centavos = (v: number) => Math.round(v * 100) / 100;

export function percentualDesconto(amigosPagando: number, restanteIndicado: number): number {
  const amigos = Math.max(0, Math.floor(amigosPagando || 0));
  return Math.min(1, amigos * DESCONTO_POR_AMIGO + (restanteIndicado > 0 ? DESCONTO_INDICADO : 0));
}

/** Valor da mensalidade com os descontos. */
export function valorMensal(amigosPagando: number, restanteIndicado: number, cheia = MENSALIDADE): number {
  return centavos(cheia * (1 - percentualDesconto(amigosPagando, restanteIndicado)));
}

/** O Asaas não cobra menos que R$ 5: mensalidade zerada (ou quase) precisa ser pausada à mão. */
export const zerada = (valor: number) => valor < VALOR_MINIMO_ASAAS;

export type AjusteMensalidade = { acao: "nada" } | { acao: "atualizar"; valor: number } | { acao: "zerada"; valor: number };

/** O que fazer com a assinatura mensal no Asaas, comparando o valor certo com o que está lá. */
export function ajusteDaMensalidade(atual: number | null, amigosPagando: number, restanteIndicado: number): AjusteMensalidade {
  const certo = valorMensal(amigosPagando, restanteIndicado);
  const vigente = atual ?? MENSALIDADE;
  if (zerada(certo)) return vigente === certo ? { acao: "nada" } : { acao: "zerada", valor: certo };
  return Math.abs(certo - vigente) < 0.005 ? { acao: "nada" } : { acao: "atualizar", valor: certo };
}

/**
 * Cobrança paga conta como uma das 3 com desconto de indicado? Só cobrança da assinatura mensal, com valor
 * abaixo da mensalidade cheia, enquanto houver saldo, e uma vez por cobrança (o Asaas avisa mais de uma vez).
 */
export function consomeDescontoIndicado(p: {
  restante: number;
  assinaturaDoAviso: string | null;
  assinaturaMensal: string | null;
  valorPago: number | null;
  jaContada: boolean;
}): boolean {
  return (
    p.restante > 0 &&
    !p.jaContada &&
    Boolean(p.assinaturaDoAviso) &&
    p.assinaturaDoAviso === p.assinaturaMensal &&
    p.valorPago !== null &&
    p.valorPago < MENSALIDADE - 0.005
  );
}

/** Texto curto do desconto, para a tela. */
export function resumoDesconto(amigosPagando: number, restanteIndicado: number): string {
  const partes: string[] = [];
  if (amigosPagando > 0)
    partes.push(`${amigosPagando} indicação(ões) pagando: ${Math.round(Math.min(1, amigosPagando * DESCONTO_POR_AMIGO) * 100)}%`);
  if (restanteIndicado > 0) partes.push(`você foi indicado: 20% em mais ${restanteIndicado} mensalidade(s)`);
  return partes.length ? partes.join(" · ") : "Sem desconto por indicação ainda.";
}

/** E-mail que chega pelo link pessoal: normalizado e conferido. */
export function emailValido(email: string): string | null {
  const e = email.trim().toLowerCase();
  return e.length <= 200 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : null;
}

export const CODIGO_INDICACAO = /^[a-z0-9]{8}$/;
