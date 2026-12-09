/**
 * Comissão (Taxa de Negócio) depois do fechamento: base, prazo e fase. Funções puras, testadas.
 *
 * Regra do Victor (dez/2026):
 *   - Negócio comum: a comissão inteira, sobre o valor total fechado, vence em 3 dias úteis do PRIMEIRO recebimento.
 *   - Serviço por mensalidade (advogado, contador): comissão sobre cada mensalidade recebida, 3 dias úteis depois dela.
 *   - O prestador informa o fechamento em até 3 dias úteis.
 */
import { centavos } from "./regras";

export const DIAS_UTEIS_PARA_INFORMAR = 3;
export const DIAS_UTEIS_PARA_PAGAR = 3;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const dataUTC = (s: string) => new Date(`${s.slice(0, 10)}T12:00:00Z`);

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia, 12));
}

/** Feriados nacionais (fixos, Carnaval e Sexta-feira Santa). */
export function feriadosNacionais(ano: number): Set<string> {
  const fixos = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"].map((md) => `${ano}-${md}`);
  const p = pascoa(ano).getTime();
  const dia = 86_400_000;
  const moveis = [-48, -47, -2].map((n) => iso(new Date(p + n * dia)));
  return new Set([...fixos, ...moveis]);
}

export function ehDiaUtil(data: string): boolean {
  const d = dataUTC(data);
  const semana = d.getUTCDay();
  return semana !== 0 && semana !== 6 && !feriadosNacionais(d.getUTCFullYear()).has(iso(d));
}

/** Data (AAAA-MM-DD) somada de `n` dias úteis. */
export function somarDiasUteis(data: string, n: number): string {
  const d = dataUTC(data);
  let faltam = n;
  while (faltam > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (ehDiaUtil(iso(d))) faltam--;
  }
  return iso(d);
}

export type Recebimento = { valor: number; recebidoEm: string };

export type ComissaoEntrada = {
  recorrente: boolean;
  valorFechado: number;
  percentual: number;
  /** % da taxa que vai para quem indicou (50 normal; 100 quando a VS é a prestadora; 0 sem indicador). */
  parteIndicadorPct: number;
  recebimentos: Recebimento[];
  /** Soma dos Pix de comissão já registrados. */
  pago: number;
};

export type Comissao = {
  base: number;
  taxa: number;
  parteIndicador: number;
  parteVS: number;
  falta: number;
  /** Data limite do que ainda falta pagar; nulo se nada a pagar agora. */
  venceEm: string | null;
};

const ordenar = (r: Recebimento[]) => [...r].sort((a, b) => a.recebidoEm.localeCompare(b.recebidoEm));

/** Quanto de comissão já é devido, quanto falta e até quando pagar. */
export function calcularComissao(e: ComissaoEntrada): Comissao {
  const recebidos = ordenar(e.recebimentos);
  const fator = e.percentual / 100;
  let base = 0;
  let venceEm: string | null = null;
  if (!e.recorrente) {
    base = recebidos.length ? e.valorFechado : 0;
    if (recebidos.length) venceEm = somarDiasUteis(recebidos[0].recebidoEm, DIAS_UTEIS_PARA_PAGAR);
  } else {
    // Mensalidades: vence a primeira mensalidade cuja comissão ainda não foi coberta pelo que já se pagou.
    let acumulado = 0;
    for (const r of recebidos) {
      base += r.valor;
      acumulado = centavos(acumulado + r.valor * fator);
      if (!venceEm && acumulado > e.pago + 0.009) venceEm = somarDiasUteis(r.recebidoEm, DIAS_UTEIS_PARA_PAGAR);
    }
  }
  const taxa = centavos(base * fator);
  const parteIndicador = centavos((taxa * e.parteIndicadorPct) / 100);
  const falta = Math.max(0, centavos(taxa - e.pago));
  return { base, taxa, parteIndicador, parteVS: centavos(taxa - parteIndicador), falta, venceEm: falta > 0 ? venceEm : null };
}

export type Fase = "andamento" | "perdido" | "aguardando_cliente" | "comissao_a_pagar" | "comissao_atrasada" | "comissao_paga";

export const ROTULO_FASE: Record<Fase, string> = {
  andamento: "Em andamento",
  perdido: "Perdido",
  aguardando_cliente: "Aguardando pagamento do cliente",
  comissao_a_pagar: "Comissão a pagar",
  comissao_atrasada: "Comissão em atraso",
  comissao_paga: "Comissão paga",
};

/** Em que ponto o negócio está, para a lista e os avisos. */
export function faseDoNegocio(
  status: string,
  recebimentos: Recebimento[],
  comissao: Pick<Comissao, "falta" | "venceEm" | "taxa"> | null,
  hoje: string,
): Fase {
  if (status === "perdido") return "perdido";
  if (status !== "fechado") return "andamento";
  if (!recebimentos.length) return "aguardando_cliente";
  if (!comissao || comissao.falta <= 0) return "comissao_paga";
  return comissao.venceEm && comissao.venceEm < hoje ? "comissao_atrasada" : "comissao_a_pagar";
}
