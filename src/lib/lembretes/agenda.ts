/**
 * Cálculo das próximas datas dos encontros recorrentes, no horário de Brasília (UTC−3, sem horário de verão).
 * Funções puras, testadas.
 */

const OFFSET_MS = 3 * 60 * 60 * 1000; // Brasília = UTC−3
const DIA_MS = 24 * 60 * 60 * 1000;
const SEMANA_MS = 7 * DIA_MS;

export const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;

export type Recorrencia = {
  diaSemana: number | null; // 0 = domingo
  hora: string | null; // "18:00" ou "18:00:00"
  aCadaSemanas: number; // 1 ou 2
  referencia: string | null; // "2026-12-08" (para quinzenal)
};

function minutosDaHora(hora: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hora);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** Instante (UTC) de um dia de calendário de Brasília (yyyy-mm-dd) numa hora de Brasília. */
function instanteBrasilia(ano: number, mes: number, dia: number, minutos: number): number {
  return Date.UTC(ano, mes - 1, dia, 0, minutos) + OFFSET_MS;
}

/** Próxima ocorrência a partir de `agora` (inclusive). Null se a recorrência estiver incompleta. */
export function proximaOcorrencia(r: Recorrencia, agora: Date): Date | null {
  if (r.diaSemana === null || r.diaSemana < 0 || r.diaSemana > 6 || !r.hora) return null;
  const minutos = minutosDaHora(r.hora);
  if (minutos === null) return null;
  const quinzenal = r.aCadaSemanas === 2;
  if (quinzenal && !/^\d{4}-\d{2}-\d{2}$/.test(r.referencia ?? "")) return null;

  // "Hoje" no calendário de Brasília.
  const local = new Date(agora.getTime() - OFFSET_MS);
  const base = instanteBrasilia(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate(), minutos);
  let diasAte = (r.diaSemana - local.getUTCDay() + 7) % 7;
  let candidato = base + diasAte * DIA_MS;
  if (candidato < agora.getTime()) {
    diasAte += 7;
    candidato = base + diasAte * DIA_MS;
  }
  if (!quinzenal) return new Date(candidato);

  // Quinzenal: conta as semanas desde a data de referência (arredonda se ela não cair no mesmo dia da semana).
  const [a, m, d] = r.referencia!.split("-").map(Number);
  const semanas = Math.round((candidato - instanteBrasilia(a, m, d, minutos)) / SEMANA_MS);
  return new Date(Math.abs(semanas) % 2 === 0 ? candidato : candidato + SEMANA_MS);
}

/** "quarta, 10/12, às 18h" (ou "às 17h30"). */
export function descreverData(d: Date): string {
  const local = new Date(d.getTime() - OFFSET_MS);
  const dia = String(local.getUTCDate()).padStart(2, "0");
  const mes = String(local.getUTCMonth() + 1).padStart(2, "0");
  const h = local.getUTCHours();
  const min = local.getUTCMinutes();
  return `${DIAS_SEMANA[local.getUTCDay()]}, ${dia}/${mes}, às ${h}h${min ? String(min).padStart(2, "0") : ""}`;
}

/** Data e hora de Brasília (para decidir o resumo diário). */
export function agoraEmBrasilia(agora: Date): { data: string; hora: number } {
  const local = new Date(agora.getTime() - OFFSET_MS);
  return { data: local.toISOString().slice(0, 10), hora: local.getUTCHours() };
}

export type JanelaLembrete = "vespera" | "uma_hora" | null;

/**
 * Qual lembrete cabe agora para um encontro: véspera (de 24h a 3h antes) ou 1 hora antes (até 75 min antes).
 * A rotina roda de hora em hora; a chave na tabela de notificações evita repetir.
 */
export function janelaDoLembrete(encontro: Date, agora: Date): JanelaLembrete {
  const falta = encontro.getTime() - agora.getTime();
  if (falta <= 0) return null;
  if (falta <= 75 * 60 * 1000) return "uma_hora";
  if (falta <= DIA_MS && falta > 3 * 60 * 60 * 1000) return "vespera";
  return null;
}

/** Quantos lembretes de dossiê incompleto já cabem: 2, 5 e 8 dias após o convite (no máximo 3). */
export function lembretesDossieDevidos(convidadoEm: Date, agora: Date): number {
  const dias = (agora.getTime() - convidadoEm.getTime()) / DIA_MS;
  return [2, 5, 8].filter((d) => dias >= d).length;
}
