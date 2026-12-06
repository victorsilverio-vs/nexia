/**
 * Condições da mensalidade lançadas pelo admin na ficha de membro ou parceiro (decisão do Victor).
 * Regras puras, testadas:
 *   * desconto: X% nas mensalidades que vencem nos meses escolhidos; volta ao normal sozinho depois;
 *   * isenção: nenhuma cobrança nos meses escolhidos (o Asaas não cobra R$ 0: a cobrança do mês é apagada);
 *   * começar a cobrança: para quem está sem mensalidade (permuta, isento), cria a mensalidade numa data e valor.
 * Descontos de condição somam com os de indicação, até zerar. Mensalidade abaixo do mínimo do Asaas não é cobrada.
 */
import { DESCONTO_INDICADO, DESCONTO_POR_AMIGO, VALOR_MINIMO_ASAAS } from "@/lib/indicacoes/desconto";
import { DIA_VENCIMENTO, MENSALIDADE, dataBrasilia } from "./virada";

export type TipoCondicao = "desconto" | "isencao" | "inicio_cobranca";

export type Condicao = {
  id: number;
  tipo: TipoCondicao;
  percentual: number | null;
  valor: number | null;
  /** AAAA-MM-DD. Desconto e isenção: 1º dia do primeiro mês. Início de cobrança: 1º vencimento. */
  desde: string;
  /** AAAA-MM-DD, último dia do último mês (desconto e isenção). */
  ate: string | null;
  motivo: string;
  cancelada_em: string | null;
  aplicada_em: string | null;
  erro?: string | null;
};

export const MAX_MESES_CONDICAO = 24;
const centavos = (v: number) => Math.round(v * 100) / 100;

/** "2027-01" → "2027-01-01" */
export const inicioDoMes = (mes: string) => `${mes}-01`;

/** Último dia do mês que fica `meses - 1` meses depois de `mes` ("2027-01", 2 → "2027-02-28"). */
export function fimDoPeriodo(mes: string, meses: number): string {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + meses, 0)).toISOString().slice(0, 10);
}

/** Vencimento do mês ("2027-04" → "2027-04-15"). */
export const vencimentoDoMes = (mes: string) => `${mes}-${String(DIA_VENCIMENTO).padStart(2, "0")}`;

/** Mês (AAAA-MM) do próximo vencimento a partir de hoje: o próprio mês até o dia 15, senão o seguinte. */
export function mesDoProximoVencimento(agora = new Date()): string {
  const [a, m, d] = dataBrasilia(agora).split("-").map(Number);
  return new Date(Date.UTC(a, d <= DIA_VENCIMENTO ? m - 1 : m, 1)).toISOString().slice(0, 7);
}

/** Próximo vencimento (dia 15) a partir de hoje, nunca antes do 1º vencimento da mensalidade. */
export function proximoVencimento(agora = new Date(), mensalDesde: string | null = null): string {
  const v = vencimentoDoMes(mesDoProximoVencimento(agora));
  return mensalDesde && mensalDesde > v ? mensalDesde : v;
}

export const vigente = (c: Condicao) => !c.cancelada_em;

/** Soma dos descontos de condição (0 a 1) que valem para uma cobrança com este vencimento. */
export function percentualCondicoes(condicoes: Condicao[], vencimento: string): number {
  let total = 0;
  for (const c of condicoes) {
    if (!vigente(c) || c.tipo === "inicio_cobranca" || !c.ate) continue;
    if (vencimento < c.desde || vencimento > c.ate) continue;
    total += c.tipo === "isencao" ? 1 : (c.percentual ?? 0) / 100;
  }
  return Math.min(1, total);
}

/** Valor da mensalidade que vence nesta data: cheia, menos indicações e condições, até zerar. */
export function valorNoVencimento(p: {
  cheia?: number | null;
  amigosPagando: number;
  restanteIndicado: number;
  condicoes: Condicao[];
  vencimento: string;
}): number {
  const cheia = p.cheia ?? MENSALIDADE;
  const amigos = Math.max(0, Math.floor(p.amigosPagando || 0));
  const pct = amigos * DESCONTO_POR_AMIGO + (p.restanteIndicado > 0 ? DESCONTO_INDICADO : 0);
  return centavos(cheia * (1 - Math.min(1, pct + percentualCondicoes(p.condicoes, p.vencimento))));
}

/** Abaixo do mínimo do Asaas, a cobrança daquele mês não é feita (é apagada no Asaas). */
export const naoCobrar = (valor: number) => valor < VALOR_MINIMO_ASAAS;

/** A pessoa tem desconto ou isenção que ainda pesa em alguma cobrança (até 40 dias depois do fim)? */
export function temCondicaoAtiva(condicoes: Condicao[], agora = new Date()): boolean {
  const limite = new Date(agora.getTime() - 40 * 86_400_000).toISOString().slice(0, 10);
  return condicoes.some((c) => vigente(c) && c.tipo !== "inicio_cobranca" && Boolean(c.ate) && c.ate! >= limite);
}

/** "2027-01-15" + 1 mês → "2027-02-15" (dias até 28). */
export function somarUmMes(data: string): string {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m, Math.min(d, 28))).toISOString().slice(0, 10);
}

/**
 * Primeiro vencimento a partir de `vencimento` que tem cobrança de fato (pula meses isentos ou zerados),
 * até 24 meses à frente. Se todos ficarem zerados (indicações), devolve o próprio `vencimento`.
 */
export function primeiroVencimentoCobrado(
  vencimento: string,
  valorEm: (v: string) => number,
): { vencimento: string; valor: number } {
  let v = vencimento;
  for (let i = 0; i <= MAX_MESES_CONDICAO; i++) {
    const valor = valorEm(v);
    if (!naoCobrar(valor)) return { vencimento: v, valor };
    v = somarUmMes(v);
  }
  return { vencimento, valor: valorEm(vencimento) };
}

/** Antecedência para criar a mensalidade no Asaas antes do 1º vencimento (a cobrança sai com folga). */
export const ANTECEDENCIA_INICIO_DIAS = 10;

/** Hora de criar a mensalidade de uma condição "começar a cobrança"? */
export function horaDoInicio(c: Condicao, agora = new Date()): boolean {
  if (c.tipo !== "inicio_cobranca" || !vigente(c) || c.aplicada_em) return false;
  const limite = new Date(agora.getTime() + ANTECEDENCIA_INICIO_DIAS * 86_400_000);
  return c.desde <= dataBrasilia(limite);
}

/** 1º vencimento de verdade: o combinado, ou o próximo dia 15 a partir de amanhã se a rotina chegou atrasada. */
export function vencimentoDoInicio(c: Condicao, agora = new Date()): string {
  const amanha = dataBrasilia(new Date(agora.getTime() + 86_400_000));
  if (c.desde >= amanha) return c.desde;
  return proximoVencimento(new Date(agora.getTime() + 86_400_000));
}

const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const mesAno = (data: string) => {
  const [a, m] = data.split("-");
  return `${m}/${a}`;
};
const dataBr = (data: string) => data.split("-").reverse().join("/");

/** Quantos meses o período cobre. */
export function mesesDoPeriodo(desde: string, ate: string): number {
  const [a1, m1] = desde.split("-").map(Number);
  const [a2, m2] = ate.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1) + 1;
}

/** Texto da condição, para a ficha e para o e-mail à pessoa. */
export function descreverCondicao(c: Condicao, parceiro = false): string {
  const coisa = parceiro ? "Contribuição de Parceria" : "mensalidade";
  const coisas = parceiro ? "Contribuições de Parceria" : "mensalidades";
  if (c.tipo === "inicio_cobranca")
    return `A ${coisa} de ${reais(c.valor ?? MENSALIDADE)} por mês começa com vencimento em ${dataBr(c.desde)}.`;
  const n = mesesDoPeriodo(c.desde, c.ate!);
  const periodo = n === 1 ? `de ${mesAno(c.desde)}` : `de ${mesAno(c.desde)} a ${mesAno(c.ate!)} (${n} meses)`;
  if (c.tipo === "isencao") return `Isenção das ${coisas} com vencimento ${periodo}.`;
  return `Desconto de ${String(c.percentual).replace(".", ",")}% nas ${coisas} com vencimento ${periodo}.`;
}

export type NovaCondicao =
  | {
      ok: true;
      tipo: TipoCondicao;
      percentual: number | null;
      valor: number | null;
      desde: string;
      ate: string | null;
      motivo: string;
    }
  | { ok: false; erro: string };

const numero = (s: string) =>
  Number(
    s
      .replace(/\s|R\$/g, "")
      .replace(/\.(?=\d{3}(\D|$))/g, "")
      .replace(",", "."),
  );

/** Lê e confere o formulário da condição. `agora` define o primeiro mês aceito (o do próximo vencimento). */
export function lerCondicao(
  campos: { tipo: string; mes: string; meses: string; percentual: string; valor: string; motivo: string },
  agora = new Date(),
): NovaCondicao {
  const tipo = campos.tipo as TipoCondicao;
  if (!["desconto", "isencao", "inicio_cobranca"].includes(tipo)) return { ok: false, erro: "Escolha o tipo de condição." };
  const motivo = campos.motivo.trim();
  if (motivo.length < 3 || motivo.length > 500)
    return { ok: false, erro: "Escreva o motivo (fica registrado aqui; não vai para a pessoa)." };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(campos.mes)) return { ok: false, erro: "Escolha o mês." };
  const primeiro = mesDoProximoVencimento(agora);
  if (campos.mes < primeiro)
    return { ok: false, erro: `O primeiro mês possível é ${mesAno(primeiro + "-01")} (o próximo vencimento).` };

  if (tipo === "inicio_cobranca") {
    const valor = campos.valor.trim() ? numero(campos.valor) : MENSALIDADE;
    if (!Number.isFinite(valor) || valor < VALOR_MINIMO_ASAAS || valor > 100_000)
      return { ok: false, erro: `Valor mensal entre ${reais(VALOR_MINIMO_ASAAS)} e ${reais(100_000)}.` };
    const desde = vencimentoDoMes(campos.mes);
    if (desde <= dataBrasilia(agora)) return { ok: false, erro: "O 1º vencimento precisa ser depois de hoje." };
    return { ok: true, tipo, percentual: null, valor: centavos(valor), desde, ate: null, motivo };
  }

  const meses = Number(campos.meses);
  if (!Number.isInteger(meses) || meses < 1 || meses > MAX_MESES_CONDICAO)
    return { ok: false, erro: `Número de meses entre 1 e ${MAX_MESES_CONDICAO}.` };
  let percentual: number | null = null;
  if (tipo === "desconto") {
    percentual = numero(campos.percentual.replace("%", ""));
    if (!Number.isFinite(percentual) || percentual <= 0 || percentual >= 100)
      return { ok: false, erro: "Desconto entre 1% e 99%. Para 100%, use isenção." };
    percentual = centavos(percentual);
  }
  return {
    ok: true,
    tipo,
    percentual,
    valor: null,
    desde: inicioDoMes(campos.mes),
    ate: fimDoPeriodo(campos.mes, meses),
    motivo,
  };
}
