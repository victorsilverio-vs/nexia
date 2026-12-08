/**
 * Trajetória de crescimento do planejamento estratégico.
 * Os números saem daqui, das premissas que o Victor ajusta, nunca da IA.
 */

export type Premissas = {
  /** Custo de vida mensal do padrão de vida ideal (R$). */
  custoVidaMensal: number;
  /** Renda mensal que o patrimônio rende, em % ao mês (1 = 1% a.m.). Patrimônio para o padrão de vida = custo ÷ taxa. */
  rendaMensalPct: number;
  /**
   * Parte da meta de patrimônio reservada para seguir reinvestindo em novos empreendimentos (%).
   * O resto fica aplicado para sustentar o padrão de vida. 50 = metade e metade; 0 = só o padrão de vida.
   */
  reinvestimentoPct: number;
  /** Prazo para atingir a meta, em anos. */
  prazoAnos: number;
  /** Duração de cada ciclo (um empreendimento), em anos. */
  anosPorCiclo: number;
  /** VGV do empreendimento de referência (R$). */
  vgv: number;
  /** Lucro estimado do empreendimento de referência (R$). A margem sai de lucro ÷ VGV. */
  lucro: number;
  /** Parte do lucro que vai para os investidores (%). */
  investidoresPct: number;
  /** Participação do membro no lado do originador nos primeiros ciclos (%). */
  participacaoInicialPct: number;
  /** Participação a partir do ciclo da virada (%). */
  participacaoAvancadaPct: number;
  /** Ciclo em que a participação avança (ex.: 3 = a partir do 3º empreendimento). */
  cicloVirada: number;
  /** Crescimento do VGV a cada ciclo (%). 0 = todos iguais. */
  crescimentoVgvPct: number;
  /** Patrimônio que o membro já tem (R$). */
  patrimonioInicial: number;
};

export const PREMISSAS_PADRAO: Premissas = {
  custoVidaMensal: 50_000,
  rendaMensalPct: 0.75,
  reinvestimentoPct: 50,
  prazoAnos: 10,
  anosPorCiclo: 2,
  vgv: 60_000_000,
  lucro: 8_000_000,
  investidoresPct: 50,
  participacaoInicialPct: 50,
  participacaoAvancadaPct: 70,
  cicloVirada: 3,
  crescimentoVgvPct: 0,
  patrimonioInicial: 0,
};

export const LIMITES: Record<keyof Premissas, [number, number]> = {
  custoVidaMensal: [0, 10_000_000],
  rendaMensalPct: [0.1, 5],
  reinvestimentoPct: [0, 90],
  prazoAnos: [1, 40],
  anosPorCiclo: [0.5, 10],
  vgv: [0, 10_000_000_000],
  lucro: [0, 10_000_000_000],
  investidoresPct: [0, 100],
  participacaoInicialPct: [0, 100],
  participacaoAvancadaPct: [0, 100],
  cicloVirada: [1, 50],
  crescimentoVgvPct: [-50, 100],
  patrimonioInicial: [0, 10_000_000_000],
};

/** Completa e limita premissas vindas do banco ou do formulário. */
export function normalizarPremissas(entrada: unknown): Premissas {
  const e = (entrada && typeof entrada === "object" ? entrada : {}) as Record<string, unknown>;
  const p = { ...PREMISSAS_PADRAO };
  for (const chave of Object.keys(PREMISSAS_PADRAO) as (keyof Premissas)[]) {
    const v = Number(e[chave]);
    if (e[chave] !== undefined && e[chave] !== null && e[chave] !== "" && Number.isFinite(v)) {
      const [min, max] = LIMITES[chave];
      p[chave] = Math.min(max, Math.max(min, v));
    }
  }
  // Planejamentos salvos antes da reserva para reinvestir não tinham o campo: continuam com a meta só do padrão de vida,
  // para não mudar um número já aprovado. O admin aplica a reserva ao editar as premissas.
  if (e.reinvestimentoPct === undefined || e.reinvestimentoPct === null || e.reinvestimentoPct === "") p.reinvestimentoPct = 0;
  return p;
}

export type LinhaTrajetoria = {
  ciclo: number;
  anoInicio: number;
  anoFim: number;
  vgv: number;
  lucro: number;
  participacaoPct: number;
  lucroMembro: number;
  acumulado: number;
};

export type Trajetoria = {
  /** Meta total: o patrimônio para o padrão de vida mais a reserva para reinvestir. */
  metaPatrimonio: number;
  /** Patrimônio aplicado que paga o padrão de vida (custo ÷ rendimento). */
  metaPadraoVida: number;
  /** Patrimônio reservado para seguir reinvestindo em novos empreendimentos. */
  metaReinvestimento: number;
  linhas: LinhaTrajetoria[];
  /** Ciclo em que o acumulado alcança a meta (null se não alcança no prazo). */
  cicloMeta: number | null;
  /** Ano (fim do ciclo) em que a meta é alcançada. */
  anoMeta: number | null;
};

const centavos = (n: number) => Math.round(n * 100) / 100;

/** Margem do empreendimento de referência (fração: 0,1333 = 13,33%). */
export function margem(p: Premissas): number {
  return p.vgv > 0 ? Math.min(1, p.lucro / p.vgv) : 0;
}

export function calcularTrajetoria(premissas: Premissas): Trajetoria {
  const p = normalizarPremissas(premissas);
  const metaPadraoVida = centavos(p.custoVidaMensal / (p.rendaMensalPct / 100));
  const metaPatrimonio = centavos(metaPadraoVida / (1 - p.reinvestimentoPct / 100));
  const metaReinvestimento = centavos(metaPatrimonio - metaPadraoVida);
  const ciclos = Math.max(1, Math.ceil(p.prazoAnos / p.anosPorCiclo - 1e-9));
  const linhas: LinhaTrajetoria[] = [];
  let acumulado = p.patrimonioInicial;
  let cicloMeta: number | null = acumulado >= metaPatrimonio && metaPatrimonio > 0 ? 0 : null;

  for (let c = 1; c <= ciclos; c++) {
    const vgv = centavos(p.vgv * Math.pow(1 + p.crescimentoVgvPct / 100, c - 1));
    const lucro = centavos(vgv * margem(p));
    const participacaoPct = c >= p.cicloVirada ? p.participacaoAvancadaPct : p.participacaoInicialPct;
    const lucroMembro = centavos(lucro * (1 - p.investidoresPct / 100) * (participacaoPct / 100));
    acumulado = centavos(acumulado + lucroMembro);
    const anoInicio = Math.round(((c - 1) * p.anosPorCiclo + 1) * 10) / 10;
    const anoFim = Math.round(c * p.anosPorCiclo * 10) / 10;
    linhas.push({ ciclo: c, anoInicio, anoFim, vgv, lucro, participacaoPct, lucroMembro, acumulado });
    if (cicloMeta === null && acumulado >= metaPatrimonio) cicloMeta = c;
  }

  const anoMeta = cicloMeta === null ? null : cicloMeta === 0 ? 0 : linhas[cicloMeta - 1].anoFim;
  return { metaPatrimonio, metaPadraoVida, metaReinvestimento, linhas, cicloMeta, anoMeta };
}

export function formatarReais(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).replace(/ /g, " ");
}

/** "R$ 10 milhões", "R$ 850 mil" — para textos. */
export function reaisPorExtenso(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    const t = Number.isInteger(m) ? String(m) : m.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    return `R$ ${t} ${m === 1 ? "milhão" : "milhões"}`;
  }
  if (n >= 1_000) return `R$ ${Math.round(n / 1_000)} mil`;
  return formatarReais(n);
}
