/**
 * Ferramentas liberadas para o MEMBRO conforme a etapa (metodologia: um passo de cada vez).
 * Espelho da função do banco public.membro_pode_usar; quem garante de verdade é o RLS.
 * Equipe e admin sempre veem tudo.
 */
export const ETAPA_MINIMA = { mercado: 1, viabilidade: 3, business_plan: 3 } as const;
export type Ferramenta = keyof typeof ETAPA_MINIMA;

export function membroPodeUsar(ferramenta: Ferramenta, etapa: number | null, businessPlanLiberado: boolean): boolean {
  if ((etapa ?? 0) < ETAPA_MINIMA[ferramenta]) return false;
  return ferramenta === "business_plan" ? businessPlanLiberado : true;
}

/** Situação do business plan para o membro, em uma frase (mostrada à equipe e ao admin). */
export function situacaoBusinessPlan(etapa: number | null, liberado: boolean): string {
  if (membroPodeUsar("business_plan", etapa, liberado)) return "Liberado para o membro.";
  if (liberado) return `Liberado, mas o membro só vê a partir da etapa ${ETAPA_MINIMA.business_plan}.`;
  return "O membro ainda não vê. Libere quando a viabilidade estiver acertada.";
}
