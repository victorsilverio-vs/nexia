import { describe, expect, it } from "vitest";
import {
  diferencaParaMediana,
  estatistica,
  estoque,
  mesesDeVenda,
  pagamentoTipico,
  pendencias,
  podeEnviar,
  precoM2,
  resumoDaOferta,
  somaPagamento,
  velocidadeMensal,
} from "@/lib/mercado/calculo";
import { concorrenteVazio, normalizar, recomendacaoVazia, vazio, type Concorrente } from "@/lib/mercado/estudo";
import { aplicarNoEdificio, paraViabilidade, prazoDeVendas, resumoParaBusinessPlan } from "@/lib/mercado/integracao";
import { exemplo } from "@/lib/viabilidade/edificio/premissas";

const conc = (x: Partial<Concorrente>): Concorrente => ({ ...concorrenteVazio(), ...x });

const lista = [
  conc({
    tipologia: "q2",
    area: 70,
    preco: 700000,
    unidades: 40,
    vendidas: 20,
    lancamento: "2026-01",
    pesquisadoEm: "2026-11-10",
  }),
  conc({
    tipologia: "q2",
    area: 80,
    preco: 960000,
    unidades: 30,
    vendidas: 30,
    lancamento: "2026-05",
    pesquisadoEm: "2026-11-10",
  }),
  conc({ tipologia: "q2", area: 60, preco: 660000 }),
  conc({
    tipologia: "q3",
    area: 100,
    preco: 1300000,
    unidades: 20,
    vendidas: 5,
    lancamento: "2026-11",
    pesquisadoEm: "2026-11-20",
  }),
];

describe("cálculo do estudo de mercado", () => {
  it("estatística: média, mediana (par e ímpar), mínimo e máximo", () => {
    expect(estatistica([])).toBeNull();
    expect(estatistica([3, 1, 2])).toEqual({ n: 3, media: 2, mediana: 2, min: 1, max: 3 });
    expect(estatistica([10, 40, 20, 30])).toMatchObject({ mediana: 25, media: 25 });
  });

  it("preço por m², meses de venda e velocidade", () => {
    expect(precoM2(lista[0])).toBe(10000);
    expect(precoM2(conc({ preco: 100 }))).toBeNull();
    expect(mesesDeVenda("2026-01", "2026-11-10")).toBe(10);
    expect(mesesDeVenda("2026-11", "2026-11-20")).toBe(1); // lançado no mês: conta 1
    expect(mesesDeVenda("2027-01", "2026-11-20")).toBeNull();
    expect(velocidadeMensal(lista[0], "2026-12-01")).toBeCloseTo(20 / 10 / 40); // 5% ao mês
    // Sem data da pesquisa, usa hoje.
    expect(velocidadeMensal(conc({ unidades: 10, vendidas: 5, lancamento: "2026-07" }), "2026-12-05")).toBeCloseTo(0.1);
  });

  it("resumo por tipologia e geral", () => {
    const { porTipologia, geral } = resumoDaOferta(lista, "2026-12-01");
    expect(porTipologia.map((r) => r.rotulo)).toEqual(["2 quartos", "3 quartos"]);
    expect(porTipologia[0].precoM2).toMatchObject({ n: 3, mediana: 11000, min: 10000, max: 12000 });
    expect(porTipologia[0].vendasMes!.n).toBe(2);
    expect(geral.n).toBe(4);
    expect(geral.precoM2!.mediana).toBe(11500);
  });

  it("estoque e pagamento típico", () => {
    expect(estoque(lista)).toEqual({ unidades: 90, vendidas: 55, disponiveis: 35, vendido: 55 / 90 });
    const p = pagamentoTipico([
      conc({ pagamento: { entrada: 0.1, mensais: 0.3, reforcos: null, chaves: 0.6, nMensais: 36 } }),
      conc({ pagamento: { entrada: 0.2, mensais: 0.2, reforcos: 0.1, chaves: 0.5, nMensais: 24 } }),
    ]);
    expect(p.entrada!.media).toBeCloseTo(0.15);
    expect(p.reforcos!.n).toBe(1);
    expect(p.nMensais!.mediana).toBe(30);
    expect(somaPagamento({ entrada: 0.1, mensais: 0.3, chaves: 0.6 })).toBeCloseTo(1);
  });

  it("diferença do preço recomendado para a mediana", () => {
    const { porTipologia } = resumoDaOferta(lista, "2026-12-01");
    expect(diferencaParaMediana(11550, porTipologia[0])).toBeCloseTo(0.05);
    expect(diferencaParaMediana(null, porTipologia[0])).toBeNull();
    expect(diferencaParaMediana(11000, undefined)).toBeNull();
  });

  it("pendências: o que impede o envio e o que é só aviso", () => {
    const e = vazio("Mercado");
    expect(podeEnviar(e)).toBe(false);
    e.regiao.cidade = "Imbituba";
    e.partida.modo = "descobrir";
    e.publico.perfil = "Famílias jovens";
    e.concorrentes = lista;
    e.conclusao.produtos = [{ ...recomendacaoVazia(), tipologia: "q2", area: 70, precoM2: 11000 }];
    e.conclusao.pagamento = { entrada: 0.1, mensais: 0.3, reforcos: 0, chaves: 0.6, nMensais: 36, pos: 0 };
    e.conclusao.texto = "Há espaço para 2 quartos.";
    expect(pendencias(e).filter((p) => p.grave)).toEqual([]);
    expect(podeEnviar(e)).toBe(true);
    e.conclusao.pagamento.chaves = 0.5;
    expect(podeEnviar(e)).toBe(false);
  });
});

describe("normalizar o estudo de mercado", () => {
  it("descarta lixo, mantém o que é válido", () => {
    const e = normalizar({
      nome: "M",
      regiao: { cidade: "X", raioKm: -1 },
      publico: { uso: "invalido", compra: "mcmv" },
      concorrentes: [{ id: "a1", tipologia: "q2", area: "70", preco: 500000, lancamento: "2026-13", pagamento: { entrada: 2 } }],
      conclusao: { pagamento: { entrada: 0.2, pos: 0.1 }, velocidade: 3 },
      extra: "fora",
    });
    expect(e.regiao).toMatchObject({ cidade: "X", raioKm: null });
    expect(e.publico).toMatchObject({ uso: "", compra: "mcmv" });
    expect(e.concorrentes[0]).toMatchObject({ id: "a1", tipologia: "q2", area: null, preco: 500000, lancamento: "" });
    expect(e.concorrentes[0].pagamento.entrada).toBeNull();
    expect(e.conclusao.pagamento).toMatchObject({ entrada: 0.2, pos: 0.1 });
    expect(e.conclusao.velocidade).toBe(3);
    expect("extra" in e).toBe(false);
    expect(normalizar(null)).toEqual(vazio());
  });
});

describe("estudo de mercado aprovado nas outras ferramentas", () => {
  const m = vazio("Mercado Imbituba");
  m.regiao = { ...m.regiao, cidade: "Imbituba", bairro: "Centro", raioKm: 2 };
  m.publico.perfil = "Famílias jovens";
  m.concorrentes = lista.map((c) => ({ ...c, pesquisadoEm: c.pesquisadoEm || "2026-11-15" }));
  m.conclusao.produtos = [
    { id: "p2", tipologia: "q2", area: 75, precoM2: 11500, unidades: 20 },
    { id: "p3", tipologia: "q3", area: 95, precoM2: 12500, unidades: 10 },
  ];
  m.conclusao.pagamento = { entrada: 0.1, mensais: 0.25, reforcos: 0.05, chaves: 0.6, nMensais: 30, pos: 0 };
  m.conclusao.velocidade = 2.5;
  m.conclusao.texto = "Demanda firme por 2 quartos.";
  const mv = paraViabilidade("id1", m.nome, "2026-12-01T15:00:00Z", m);

  it("leva só produtos completos e a forma de pagamento que fecha 100%", () => {
    expect(mv.produtos.map((p) => p.rotulo)).toEqual(["2 quartos · 75 m²", "3 quartos · 95 m²"]);
    expect(mv.pagamento).toEqual({ entrada: 0.1, parcelas: 0.25, reforcos: 0.05, chaves: 0.6, pos: 0 });
    const torto = { ...m, conclusao: { ...m.conclusao, pagamento: { ...m.conclusao.pagamento, chaves: 0.5 } } };
    expect(paraViabilidade("x", "x", "2026-12-01", torto).pagamento).toBeNull();
  });

  it("aplica no edifício só o que a pessoa escolheu", () => {
    const v = exemplo(); // 2 tipologias, 16 + 16 unidades, R$ 11.000/m²
    const r = aplicarNoEdificio(v, mv, { precos: ["", "p3"], pagamento: true, prazo: true });
    expect(r.tip.map((t) => t.p)).toEqual([11000, 12500]);
    expect(r.vendas).toMatchObject({ entrada: 0.1, parcelas: 0.25, reforcos: 0.05, chaves: 0.6, pos: 0, durBase: 13 });
    expect(r.exemplo).toBe(false);
    expect(prazoDeVendas(v, 2.5)).toBe(13); // 32 ÷ 2,5 = 12,8 → 13 meses
    const so = aplicarNoEdificio(v, mv, { precos: ["p2", ""], pagamento: false, prazo: false });
    expect(so.vendas).toEqual(v.vendas);
    expect(so.tip[0].p).toBe(11500);
    // Viabilidade sem tipologias: cria uma por produto, unidades a preencher.
    const vazia = aplicarNoEdificio({ ...v, tip: [] }, mv, { precos: [], pagamento: false, prazo: false });
    expect(vazia.tip).toEqual([
      { n: "2 quartos · 75 m²", u: 0, a: 75, p: 11500, perm: 0 },
      { n: "3 quartos · 95 m²", u: 0, a: 95, p: 12500, perm: 0 },
    ]);
  });

  it("resumo do business plan com números calculados, fonte e data", () => {
    const t = resumoParaBusinessPlan(m, "2026-12-01T15:00:00Z", "2026-12-05");
    expect(t).toContain("Pesquisa de mercado em Centro, Imbituba, num raio de 2,0 km: 4 empreendimento(s)");
    expect(t).toContain("entre 10/11/2026 e 20/11/2026");
    expect(t).toContain("• 2 quartos: R$ 11.000/m² (R$ 10.000 a R$ 12.000; 3 amostra(s))");
    expect(t).toContain("Produto recomendado: 2 quartos · 75 m² a R$ 11.500/m²");
    expect(t).toContain("10% entrada, 25% mensais (30x), 5% reforços, 60% chaves/financiamento.");
    expect(t).toContain("aprovado em 01/12/2026.");
  });
});
