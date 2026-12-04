/**
 * O que a assinatura permite, pelo Termo de Adesão. Função pura (testada).
 *   * 3.4: atraso superior a 5 dias suspende o acesso até o pagamento.
 *   * 4.4: cancelada, a pessoa tem 30 dias para baixar documentos; depois, o acesso acaba.
 * Sem assinatura (fundador, cadastrado pela equipe): acesso normal.
 */

export const TOLERANCIA_ATRASO_DIAS = 5;
export const PRAZO_APOS_CANCELAR_DIAS = 30;

export type MinhaAssinatura = {
  status: "ativa" | "atrasada" | "cancelada";
  atrasada_desde: string | null; // data do vencimento, AAAA-MM-DD
  cancelada_em: string | null;
} | null;

export type Acesso =
  | { tipo: "liberado" }
  | { tipo: "atraso"; suspendeEm: Date } // ainda dentro da tolerância: aviso na tela
  | { tipo: "suspenso"; desde: Date }
  | { tipo: "cancelada"; ate: Date } // dentro dos 30 dias: aviso na tela
  | { tipo: "encerrado"; desde: Date };

const DIA = 86_400_000;

/** Meia-noite de Brasília do dia seguinte ao fim da tolerância (vencimento + 6 dias). */
export function inicioDaSuspensao(vencimento: string): Date {
  return new Date(new Date(`${vencimento.slice(0, 10)}T00:00:00-03:00`).getTime() + (TOLERANCIA_ATRASO_DIAS + 1) * DIA);
}

export function acessoPelaAssinatura(a: MinhaAssinatura, agora = new Date()): Acesso {
  if (!a) return { tipo: "liberado" };
  if (a.status === "cancelada") {
    const ate = new Date(new Date(a.cancelada_em ?? agora).getTime() + PRAZO_APOS_CANCELAR_DIAS * DIA);
    return agora < ate ? { tipo: "cancelada", ate } : { tipo: "encerrado", desde: ate };
  }
  if (a.status === "atrasada" && a.atrasada_desde) {
    const suspendeEm = inicioDaSuspensao(a.atrasada_desde);
    return agora < suspendeEm ? { tipo: "atraso", suspendeEm } : { tipo: "suspenso", desde: suspendeEm };
  }
  return { tipo: "liberado" };
}

/** Acesso bloqueado: só a página de aviso abre. */
export const bloqueado = (a: Acesso) => a.tipo === "suspenso" || a.tipo === "encerrado";
