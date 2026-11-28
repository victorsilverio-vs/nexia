/**
 * Para onde o endereço fixo de assinatura (/assinar) manda a pessoa, conforme o momento.
 * Horários em Brasília (UTC-3; o Brasil não tem horário de verão desde 2019).
 *
 * Para mudar um link ou um horário, edite só esta lista. Cada faixa vale do seu `inicio`
 * até o `inicio` da próxima; a última vale para sempre.
 */

export type Faixa = { inicio: string; destino: string; rotulo: string };

const GRUPO_WHATSAPP = "https://chat.whatsapp.com/H298uWOEuJZ1dox3rUaKmJ";

export const AGENDA: Faixa[] = [
  { inicio: "2000-01-01T00:00:00-03:00", destino: GRUPO_WHATSAPP, rotulo: "Antes da abertura: grupo da live" },
  { inicio: "2026-12-09T20:30:00-03:00", destino: "https://www.asaas.com/c/78l36cbtjrquuc7l", rotulo: "Lançamento 50%" },
  { inicio: "2026-12-10T00:00:00-03:00", destino: "https://www.asaas.com/c/qp5drpqryp8ccnd8", rotulo: "Lançamento 40%" },
  { inicio: "2026-12-11T00:00:00-03:00", destino: "https://www.asaas.com/c/b0ycmo4shgsbcj8h", rotulo: "Lançamento 30%" },
  { inicio: "2026-12-12T00:00:00-03:00", destino: "https://www.asaas.com/c/dgril81tu2fwupb8", rotulo: "Lançamento 20%" },
  { inicio: "2026-12-13T00:00:00-03:00", destino: "https://www.asaas.com/c/d1mal9ojfe9q9jxp", rotulo: "Lançamento 10%" },
  { inicio: "2026-12-14T00:00:00-03:00", destino: "https://www.asaas.com/c/a29sevxpmglinqwy", rotulo: "Assinatura mensal R$ 497" },
];

export function faixaVigente(agora: Date, agenda: Faixa[] = AGENDA): Faixa {
  let vigente = agenda[0];
  for (const faixa of agenda) {
    if (agora.getTime() >= new Date(faixa.inicio).getTime()) vigente = faixa;
  }
  return vigente;
}
