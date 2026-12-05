/**
 * Virada do lançamento (3 meses pagos de uma vez → mensalidade). Regras puras, testadas.
 */

/** Com quantos dias de antecedência a assinatura mensal é criada no Asaas (a 1ª cobrança já sai com folga). */
export const ANTECEDENCIA_VIRADA_DIAS = 10;
/** Mensalidade da NEXIA e Contribuição de Parceria (Termo de Adesão 3.1; Termo de Parceria 6.7). */
export const MENSALIDADE = 497;
/** Dia de vencimento da Contribuição de Parceria (Termo de Parceria 6.7). */
export const DIA_VENCIMENTO_PARCEIRO = 3;

const DIA = 86_400_000;

/** Data (AAAA-MM-DD) em Brasília. */
export const dataBrasilia = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  return new Date(d.getTime() + dias * DIA).toISOString().slice(0, 10);
}

/**
 * 1º vencimento da mensalidade. Membro: o dia em que acaba o lançamento. Parceiro: o primeiro dia 3 a partir daí.
 * Nunca antes de amanhã (o Asaas não aceita vencimento no passado, e a rotina pode rodar atrasada).
 */
export function primeiroVencimento(venceEm: Date | string, parceiro: boolean, agora = new Date()): string {
  let data = dataBrasilia(new Date(venceEm));
  const amanha = somarDias(dataBrasilia(agora), 1);
  if (data < amanha) data = amanha;
  if (!parceiro) return data;
  const [a, m, d] = data.split("-").map(Number);
  if (d <= DIA_VENCIMENTO_PARCEIRO) return `${a}-${String(m).padStart(2, "0")}-0${DIA_VENCIMENTO_PARCEIRO}`;
  const prox = new Date(Date.UTC(a, m, DIA_VENCIMENTO_PARCEIRO));
  return prox.toISOString().slice(0, 10);
}

export type AssinaturaParaVirada = {
  ciclo: string;
  status: string;
  vence_em: string | null;
  asaas_assinatura_id: string | null;
};

/** Está na hora de criar a mensalidade no Asaas? Lançamento ativo ou em atraso, sem mensal criada, a 10 dias do fim. */
export function horaDaVirada(a: AssinaturaParaVirada, agora = new Date()): boolean {
  if (a.ciclo !== "lancamento_3m" || a.asaas_assinatura_id || !a.vence_em) return false;
  if (a.status !== "ativa" && a.status !== "atrasada") return false;
  return new Date(a.vence_em).getTime() - agora.getTime() <= ANTECEDENCIA_VIRADA_DIAS * DIA;
}
