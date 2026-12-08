/**
 * Turma fundadora: quem entrou pelas ofertas de lançamento (ciclo "lancamento_3m").
 * O número de membro fundador segue a ordem de entrada (data do primeiro pagamento).
 */
export type EntradaFundador = { membroId: string; iniciadaEm: string };

/** Número (1, 2, 3...) deste membro na turma fundadora, ou null se ele não é da turma. */
export function numeroFundador(entradas: EntradaFundador[], membroId: string): number | null {
  const ordem = [...entradas].sort((a, b) => a.iniciadaEm.localeCompare(b.iniciadaEm) || a.membroId.localeCompare(b.membroId));
  const i = ordem.findIndex((e) => e.membroId === membroId);
  return i === -1 ? null : i + 1;
}

/** "007" para o selo. */
export function formatarNumeroFundador(n: number): string {
  return String(n).padStart(3, "0");
}
