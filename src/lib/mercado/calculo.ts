/**
 * Cálculos do estudo de mercado. Funções puras e testadas: todo número mostrado sai daqui,
 * a partir do que a pessoa pesquisou (nunca da IA).
 */
import { TIPOLOGIAS_MERCADO, type Concorrente, type EstudoMercado, type Pagamento, type TipologiaMercado } from "./estudo";

export type Estatistica = { n: number; media: number; mediana: number; min: number; max: number };

export function estatistica(valores: number[]): Estatistica | null {
  const v = valores.filter((x) => isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const meio = Math.floor(v.length / 2);
  return {
    n: v.length,
    media: v.reduce((s, x) => s + x, 0) / v.length,
    mediana: v.length % 2 ? v[meio] : (v[meio - 1] + v[meio]) / 2,
    min: v[0],
    max: v[v.length - 1],
  };
}

const positivo = (x: number | null): x is number => x !== null && x > 0;

/** Preço por m² privativo da unidade pesquisada. */
export function precoM2(c: Pick<Concorrente, "preco" | "area">): number | null {
  return positivo(c.preco) && positivo(c.area) ? c.preco / c.area : null;
}

/** Fração já vendida (0 a 1). */
export function vendido(c: Pick<Concorrente, "unidades" | "vendidas">): number | null {
  if (!positivo(c.unidades) || c.vendidas === null) return null;
  return Math.min(1, c.vendidas / c.unidades);
}

/** Meses entre o lançamento (AAAA-MM) e a data da pesquisa (ou a de referência). Mínimo 1. */
export function mesesDeVenda(lancamento: string, referencia: string): number | null {
  const a = /^(\d{4})-(\d{2})/.exec(lancamento);
  const b = /^(\d{4})-(\d{2})/.exec(referencia);
  if (!a || !b) return null;
  const meses = (+b[1] - +a[1]) * 12 + (+b[2] - +a[2]);
  if (meses < 0) return null;
  return Math.max(1, meses);
}

/** Unidades vendidas por mês desde o lançamento. */
export function vendasPorMes(c: Concorrente, hoje: string): number | null {
  if (c.vendidas === null) return null;
  const m = mesesDeVenda(c.lancamento, c.pesquisadoEm || hoje);
  return m ? c.vendidas / m : null;
}

/** Velocidade de vendas: fração do total vendida por mês desde o lançamento (0,05 = 5% ao mês). */
export function velocidadeMensal(c: Concorrente, hoje: string): number | null {
  const v = vendasPorMes(c, hoje);
  return v !== null && positivo(c.unidades) ? v / c.unidades : null;
}

export type ResumoTipologia = {
  tipologia: TipologiaMercado | "";
  rotulo: string;
  n: number;
  area: Estatistica | null;
  preco: Estatistica | null;
  precoM2: Estatistica | null;
  vendasMes: Estatistica | null;
  velocidade: Estatistica | null;
};

function resumir(lista: Concorrente[], hoje: string, tipologia: TipologiaMercado | ""): ResumoTipologia {
  const nums = (f: (c: Concorrente) => number | null) => lista.map(f).filter((x): x is number => x !== null);
  return {
    tipologia,
    rotulo: tipologia ? TIPOLOGIAS_MERCADO[tipologia] : "Todas",
    n: lista.length,
    area: estatistica(nums((c) => (positivo(c.area) ? c.area : null))),
    preco: estatistica(nums((c) => (positivo(c.preco) ? c.preco : null))),
    precoM2: estatistica(nums(precoM2)),
    vendasMes: estatistica(nums((c) => vendasPorMes(c, hoje))),
    velocidade: estatistica(nums((c) => velocidadeMensal(c, hoje))),
  };
}

/** Resumo por tipologia (na ordem da lista de tipologias) e o geral. */
export function resumoDaOferta(
  concorrentes: Concorrente[],
  hoje: string,
): { porTipologia: ResumoTipologia[]; geral: ResumoTipologia } {
  const porTipologia = (Object.keys(TIPOLOGIAS_MERCADO) as TipologiaMercado[])
    .map((t) =>
      resumir(
        concorrentes.filter((c) => c.tipologia === t),
        hoje,
        t,
      ),
    )
    .filter((r) => r.n > 0);
  return { porTipologia, geral: resumir(concorrentes, hoje, "") };
}

/** Estoque: unidades à venda e fração vendida no conjunto pesquisado (só quem informou total e vendidas). */
export function estoque(
  concorrentes: Concorrente[],
): { unidades: number; vendidas: number; disponiveis: number; vendido: number } | null {
  const com = concorrentes.filter((c) => positivo(c.unidades) && c.vendidas !== null);
  if (!com.length) return null;
  const unidades = com.reduce((s, c) => s + c.unidades!, 0);
  const vendidas = com.reduce((s, c) => s + Math.min(c.vendidas!, c.unidades!), 0);
  return { unidades, vendidas, disponiveis: unidades - vendidas, vendido: vendidas / unidades };
}

const CAMPOS_PAGAMENTO = ["entrada", "mensais", "reforcos", "chaves"] as const;

/** Forma de pagamento típica: média de cada parte entre quem informou. */
export function pagamentoTipico(concorrentes: Concorrente[]): {
  entrada: Estatistica | null;
  mensais: Estatistica | null;
  reforcos: Estatistica | null;
  chaves: Estatistica | null;
  nMensais: Estatistica | null;
} {
  const col = (k: keyof Pagamento) => estatistica(concorrentes.map((c) => c.pagamento[k]).filter((x): x is number => x !== null));
  return {
    entrada: col("entrada"),
    mensais: col("mensais"),
    reforcos: col("reforcos"),
    chaves: col("chaves"),
    nMensais: col("nMensais"),
  };
}

/** Soma das partes da forma de pagamento (deve fechar 100%). */
export function somaPagamento(p: Partial<Record<(typeof CAMPOS_PAGAMENTO)[number] | "pos", number | null>>): number {
  return [...CAMPOS_PAGAMENTO, "pos" as const].reduce((s, k) => s + (p[k] ?? 0), 0);
}

export const fechaCem = (soma: number) => Math.abs(soma - 1) < 0.005;

/** Preço recomendado em relação à mediana pesquisada da mesma tipologia (0,05 = 5% acima). */
export function diferencaParaMediana(precoM2Recomendado: number | null, resumo: ResumoTipologia | undefined): number | null {
  const med = resumo?.precoM2?.mediana;
  return positivo(precoM2Recomendado) && med ? precoM2Recomendado / med - 1 : null;
}

export type Pendencia = { texto: string; secao: number; grave: boolean };

/** Mínimo para enviar ao Victor: sem pendência grave. Avisos não impedem. */
export const MINIMO_CONCORRENTES = 3;

export function pendencias(e: EstudoMercado): Pendencia[] {
  const l: Pendencia[] = [];
  if (!e.regiao.cidade.trim()) l.push({ texto: "Informe a cidade.", secao: 0, grave: true });
  if (!e.regiao.socioeconomico.trim())
    l.push({ texto: "Dados de população e renda da região (com fonte e data).", secao: 0, grave: false });
  if (!e.publico.perfil.trim()) l.push({ texto: "Descreva o público-alvo.", secao: 0, grave: true });

  const comPreco = e.concorrentes.filter((c) => precoM2(c) !== null);
  if (comPreco.length < MINIMO_CONCORRENTES)
    l.push({
      texto: `Pesquise ao menos ${MINIMO_CONCORRENTES} concorrentes com área e preço (hoje: ${comPreco.length}).`,
      secao: 1,
      grave: true,
    });
  const semFonte = e.concorrentes.filter((c) => !c.fonte.trim() || !c.pesquisadoEm).length;
  if (semFonte) l.push({ texto: `${semFonte} concorrente(s) sem fonte ou data da pesquisa.`, secao: 1, grave: false });
  const semTipo = e.concorrentes.filter((c) => !c.tipologia).length;
  if (semTipo) l.push({ texto: `${semTipo} concorrente(s) sem tipologia.`, secao: 1, grave: false });
  const semVendas = e.concorrentes.filter((c) => c.vendidas === null || !c.lancamento).length;
  if (semVendas)
    l.push({ texto: `${semVendas} concorrente(s) sem vendidas ou mês de lançamento (sem velocidade).`, secao: 1, grave: false });
  if (!e.concorrentes.some((c) => CAMPOS_PAGAMENTO.some((k) => c.pagamento[k] !== null)))
    l.push({ texto: "Anote a forma de pagamento de algum concorrente.", secao: 3, grave: false });

  if (!e.demanda.texto.trim())
    l.push({ texto: "Registre o que corretores e plantões dizem da procura.", secao: 4, grave: false });

  const produtos = e.conclusao.produtos.filter((p) => p.tipologia && positivo(p.area) && positivo(p.precoM2));
  if (!produtos.length)
    l.push({ texto: "Recomende ao menos um produto (tipologia, área e preço por m²).", secao: 5, grave: true });
  const pg = e.conclusao.pagamento;
  if (!fechaCem(somaPagamento(pg)))
    l.push({ texto: "A forma de pagamento recomendada precisa somar 100%.", secao: 5, grave: true });
  if (!positivo(e.conclusao.velocidade))
    l.push({ texto: "Informe a velocidade de vendas esperada (unidades por mês).", secao: 5, grave: false });
  if (!e.conclusao.texto.trim()) l.push({ texto: "Escreva a conclusão.", secao: 5, grave: true });
  return l;
}

export const podeEnviar = (e: EstudoMercado) => !pendencias(e).some((p) => p.grave);
