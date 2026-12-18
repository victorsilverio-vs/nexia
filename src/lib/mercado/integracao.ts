/**
 * Estudo de mercado APROVADO alimentando as outras ferramentas, sempre por clique da pessoa:
 *   * viabilidade do edifício: preço por m² de cada tipologia, forma de pagamento e prazo de vendas;
 *   * business plan: texto-resumo do bloco Mercado, com fonte e data (a pessoa edita depois).
 */
import type { Estudo } from "@/lib/viabilidade/edificio/premissas";
import { brl, num, pc } from "@/lib/viabilidade/formato";
import { estoque, resumoDaOferta } from "./calculo";
import { COMPRAS, TIPOLOGIAS_MERCADO, USOS, type EstudoMercado, type Recomendacao } from "./estudo";

/** O que vai do estudo de mercado para a viabilidade (só os campos que existem lá). */
export type MercadoParaViabilidade = {
  id: string;
  nome: string;
  aprovadoEm: string;
  produtos: { id: string; rotulo: string; area: number; precoM2: number }[];
  /** Frações; nulo quando o estudo não fecha 100%. */
  pagamento: { entrada: number; parcelas: number; reforcos: number; chaves: number; pos: number } | null;
  velocidade: number | null;
};

export function rotuloProduto(p: Pick<Recomendacao, "tipologia" | "area">): string {
  const t = p.tipologia ? TIPOLOGIAS_MERCADO[p.tipologia] : "Produto";
  return p.area ? `${t} · ${num(p.area, 0)} m²` : t;
}

export function paraViabilidade(id: string, nome: string, aprovadoEm: string, e: EstudoMercado): MercadoParaViabilidade {
  const pg = e.conclusao.pagamento;
  const partes = [pg.entrada, pg.mensais, pg.reforcos, pg.chaves, pg.pos].map((x) => x ?? 0);
  const soma = partes.reduce((s, x) => s + x, 0);
  return {
    id,
    nome,
    aprovadoEm,
    produtos: e.conclusao.produtos
      .filter((p) => p.tipologia && p.area && p.precoM2)
      .map((p) => ({ id: p.id, rotulo: rotuloProduto(p), area: p.area!, precoM2: p.precoM2! })),
    pagamento:
      Math.abs(soma - 1) < 0.005
        ? { entrada: partes[0], parcelas: partes[1], reforcos: partes[2], chaves: partes[3], pos: partes[4] }
        : null,
    velocidade: e.conclusao.velocidade && e.conclusao.velocidade > 0 ? e.conclusao.velocidade : null,
  };
}

export type EscolhaAplicacao = {
  /** Para cada tipologia da viabilidade (pelo índice), o produto do mercado cujo preço por m² usar ("" = não mexe). */
  precos: string[];
  pagamento: boolean;
  prazo: boolean;
};

/** Total de unidades à venda no estudo de viabilidade. */
const unidades = (v: Estudo) => v.tip.reduce((s, t) => s + (t.u || 0), 0);

/** Prazo de vendas (meses) no cenário base: unidades ÷ velocidade, arredondado para cima. */
export function prazoDeVendas(v: Estudo, velocidade: number | null): number | null {
  const u = unidades(v);
  return velocidade && u > 0 ? Math.max(1, Math.ceil(u / velocidade)) : null;
}

/**
 * Aplica o estudo de mercado no estudo do edifício. Pura: devolve um novo estudo.
 * Sem tipologias na viabilidade, cria uma por produto recomendado (unidades a preencher).
 */
export function aplicarNoEdificio(v: Estudo, m: MercadoParaViabilidade, escolha: EscolhaAplicacao): Estudo {
  const tip = v.tip.length
    ? v.tip.map((t, i) => {
        const prod = m.produtos.find((p) => p.id === escolha.precos[i]);
        return prod ? { ...t, p: prod.precoM2 } : t;
      })
    : m.produtos.map((p) => ({ n: p.rotulo, u: 0, a: p.area, p: p.precoM2, perm: 0 }));
  const vendas = { ...v.vendas };
  if (escolha.pagamento && m.pagamento) {
    vendas.entrada = m.pagamento.entrada;
    vendas.parcelas = m.pagamento.parcelas;
    vendas.reforcos = m.pagamento.reforcos;
    vendas.chaves = m.pagamento.chaves;
    vendas.pos = m.pagamento.pos;
  }
  const novo = { ...v, tip, vendas, exemplo: false };
  if (escolha.prazo) {
    const prazo = prazoDeVendas(novo, m.velocidade);
    if (prazo) novo.vendas = { ...novo.vendas, durBase: prazo };
  }
  return novo;
}

const dataBR = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** Texto do bloco Mercado do business plan, a partir do estudo concluído. Leva a ressalva de que a VS não valida. */
export function resumoParaBusinessPlan(e: EstudoMercado, aprovadoEm: string, hoje: string): string {
  const L: string[] = [];
  const local = [e.regiao.bairro, e.regiao.cidade].filter(Boolean).join(", ");
  const { porTipologia, geral } = resumoDaOferta(e.concorrentes, hoje);
  const datas = e.concorrentes
    .map((c) => c.pesquisadoEm)
    .filter(Boolean)
    .sort();
  const periodo = datas.length
    ? datas[0] === datas[datas.length - 1]
      ? `em ${dataBR(datas[0])}`
      : `entre ${dataBR(datas[0])} e ${dataBR(datas[datas.length - 1])}`
    : "";

  L.push(
    `Pesquisa de mercado${local ? ` em ${local}` : ""}${e.regiao.raioKm ? `, num raio de ${num(e.regiao.raioKm, 1)} km` : ""}: ` +
      `${geral.n} empreendimento(s) concorrente(s) pesquisado(s)${periodo ? ` ${periodo}` : ""}.`,
  );
  if (e.publico.perfil.trim()) {
    const extras = [
      e.publico.renda && `renda ${e.publico.renda}`,
      e.publico.uso && USOS[e.publico.uso].toLowerCase(),
      e.publico.compra && `compra ${COMPRAS[e.publico.compra].toLowerCase()}`,
    ].filter(Boolean);
    L.push(`Público-alvo: ${e.publico.perfil.trim().replace(/[.;]+$/, "")}${extras.length ? ` (${extras.join("; ")})` : ""}.`);
  }
  if (porTipologia.length) {
    L.push("Preço por m² privativo na região (mediana, faixa):");
    for (const r of porTipologia)
      if (r.precoM2)
        L.push(
          `• ${r.rotulo}: ${brl(r.precoM2.mediana)}/m² (${brl(r.precoM2.min)} a ${brl(r.precoM2.max)}; ${r.precoM2.n} amostra(s))` +
            (r.velocidade ? `; vendas de ${pc(r.velocidade.media)} do estoque ao mês` : "") +
            ".",
        );
  }
  const est = estoque(e.concorrentes);
  if (est) L.push(`Estoque pesquisado: ${num(est.disponiveis)} unidade(s) à venda, ${pc(est.vendido, 0)} já vendido.`);
  const prods = e.conclusao.produtos.filter((p) => p.tipologia && p.precoM2);
  if (prods.length)
    L.push(
      "Produto recomendado: " +
        prods.map((p) => `${rotuloProduto(p)} a ${brl(p.precoM2)}/m²`).join("; ") +
        (e.conclusao.velocidade ? `, com venda esperada de ${num(e.conclusao.velocidade, 1)} unidade(s) por mês` : "") +
        ".",
    );
  const pg = e.conclusao.pagamento;
  const partes = (
    [
      ["entrada", pg.entrada],
      [`mensais${pg.nMensais ? ` (${num(pg.nMensais)}x)` : ""}`, pg.mensais],
      ["reforços", pg.reforcos],
      ["chaves/financiamento", pg.chaves],
      ["pós-chaves", pg.pos],
    ] as const
  ).filter(([, v]) => v);
  if (partes.length) L.push(`Forma de pagamento: ${partes.map(([r, v]) => `${pc(v, 0)} ${r}`).join(", ")}.`);
  if (e.conclusao.texto.trim()) L.push(e.conclusao.texto.trim());
  L.push(
    `Fonte: estudo de mercado "${e.nome || "sem nome"}", concluído em ${dataBR(aprovadoEm)}, elaborado pelo incorporador com apoio de inteligência artificial e não validado pela VS Desenvolvimento Imobiliário.`,
  );
  return L.join("\n").slice(0, 6000);
}
