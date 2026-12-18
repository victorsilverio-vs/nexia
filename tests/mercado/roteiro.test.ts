import { describe, expect, it } from "vitest";
import { SECAO, demandaPorTipologia, pendencias, perguntas, resumoDaOferta, validarProduto } from "@/lib/mercado/calculo";
import { concorrenteVazio, normalizar, produtoPensadoVazio, vazio, type Concorrente } from "@/lib/mercado/estudo";

const conc = (x: Partial<Concorrente>): Concorrente => ({ ...concorrenteVazio(), pesquisadoEm: "2026-11-01", ...x });
const HOJE = "2026-12-05";

// 2 quartos: 20 vendidas em 10 meses (2/mês), 20 à venda → 10 meses de estoque.
// 3 quartos: 30 vendidas em 10 meses (3/mês), 6 à venda → 2 meses de estoque: mais procura.
// Studio: sem vendidas → sem como medir procura.
const lista = [
  conc({ tipologia: "q2", area: 60, preco: 420000, unidades: 40, vendidas: 20, lancamento: "2026-01" }),
  conc({ tipologia: "q3", area: 90, preco: 720000, unidades: 36, vendidas: 30, lancamento: "2026-01" }),
  conc({ tipologia: "studio", area: 30, preco: 270000 }),
];

describe("demanda por tipologia", () => {
  it("ordena pelo tempo para vender o estoque; sem dado, por último", () => {
    const d = demandaPorTipologia(lista, HOJE);
    expect(d.map((x) => x.tipologia)).toEqual(["q3", "q2", "studio"]);
    expect(d[0]).toMatchObject({ n: 1, absorcao: 3, disponiveis: 6, mesesDeEstoque: 2 });
    expect(d[0].vso).toBeCloseTo(3 / 9);
    expect(d[1]).toMatchObject({ absorcao: 2, disponiveis: 20, mesesDeEstoque: 10 });
    expect(d[2]).toMatchObject({ absorcao: null, disponiveis: null, mesesDeEstoque: null, vso: null });
  });

  it("soma o ritmo dos concorrentes da mesma tipologia", () => {
    const d = demandaPorTipologia(
      [...lista, conc({ tipologia: "q2", area: 65, preco: 455000, unidades: 20, vendidas: 10, lancamento: "2026-06" })],
      HOJE,
    );
    const q2 = d.find((x) => x.tipologia === "q2")!;
    expect(q2.absorcao).toBe(4); // 2 + 10/5
    expect(q2.disponiveis).toBe(30);
    expect(q2.mesesDeEstoque).toBe(7.5);
  });
});

describe("validar o produto pensado", () => {
  const { porTipologia } = resumoDaOferta(lista, HOJE);
  it("compara área, preço por m² e valor da unidade com o mercado da mesma tipologia", () => {
    const v = validarProduto({ ...produtoPensadoVazio(), tipologia: "q2", area: 70, precoM2: 7700 }, porTipologia);
    expect(v.area).toBe("acima");
    expect(v.precoM2).toBe(7700);
    expect(v.diferenca).toBeCloseTo(0.1); // mediana 7.000/m²
    expect(v.ticket).toBe(539000);
    expect(v.ticketNaFaixa).toBe(false);
  });
  it("sem preço pretendido, usa a mediana do mercado", () => {
    const v = validarProduto({ ...produtoPensadoVazio(), tipologia: "q2", area: 60 }, porTipologia);
    expect(v).toMatchObject({ area: "dentro", precoM2: 7000, diferenca: null, ticket: 420000, ticketNaFaixa: true });
  });
  it("tipologia sem concorrente fica sem comparação", () => {
    const v = validarProduto({ ...produtoPensadoVazio(), tipologia: "q4", area: 120 }, porTipologia);
    expect(v).toMatchObject({ area: null, precoM2: null, ticket: null, ticketNaFaixa: null });
  });
});

describe("roteiro de perguntas", () => {
  it("responde com números calculados e diz o que falta", () => {
    const e = vazio();
    let q = perguntas(e, HOJE);
    expect(q.map((x) => x.id)).toEqual(["demanda", "preco", "tamanho", "ticket", "velocidade", "comprador"]);
    expect(q.every((x) => x.resposta === null && x.falta)).toBe(true);

    e.concorrentes = lista;
    e.publico.perfil = "Famílias com filhos";
    q = perguntas(e, HOJE);
    expect(q.find((x) => x.id === "demanda")!.resposta).toMatch(/^1º 3 quartos: estoque vende em 2 meses/);
    expect(q.find((x) => x.id === "preco")!.resposta).toContain("2 quartos: R$ 7.000/m²");
    expect(q.find((x) => x.id === "comprador")!.resposta).toBe("Famílias com filhos");
  });

  it("no caminho de validar, pergunta se o produto se sustenta", () => {
    const e = vazio();
    e.partida.modo = "validar";
    expect(perguntas(e, HOJE).at(-1)).toMatchObject({ id: "validar", resposta: null, secao: SECAO.partida, daIA: false });
    e.partida.produtos = [{ ...produtoPensadoVazio(), tipologia: "q2", area: 60, precoM2: 6300 }];
    e.concorrentes = lista;
    expect(perguntas(e, HOJE).at(-1)!.resposta).toBe(
      "2 quartos de 60 m²: área dentro da faixa, preço 10% abaixo da mediana; unidade a R$ 378.000.",
    );
  });
});

describe("ponto de partida", () => {
  it("só a cidade é obrigatória; caminho e produto são recomendados, sem travar", () => {
    const e = vazio();
    const daPartida = () => pendencias(e).filter((p) => p.secao === SECAO.partida);
    expect(
      daPartida()
        .filter((p) => p.grave)
        .map((p) => p.texto),
    ).toEqual(["Informe a cidade."]);
    expect(daPartida().find((p) => /validar um produto ou descobrir/.test(p.texto))?.grave).toBe(false);
    e.regiao.cidade = "Itajaí";
    e.partida.modo = "validar";
    expect(daPartida().find((p) => /produto que quer validar/.test(p.texto))?.grave).toBe(false);
    e.partida.produtos = [{ ...produtoPensadoVazio(), tipologia: "q2", area: 60 }];
    expect(daPartida().some((p) => p.grave)).toBe(false);
  });

  it("normaliza o que vem do navegador", () => {
    const e = normalizar({
      partida: { modo: "validar", padrao: "luxo", projeto: "xx", terreno: "tem", produtos: [{ tipologia: "q3", area: -5 }] },
    });
    expect(e.partida).toMatchObject({ modo: "validar", padrao: "luxo", projeto: "", terreno: "tem", descricao: "" });
    expect(e.partida.produtos[0]).toMatchObject({ tipologia: "q3", area: null });
    expect(normalizar({}).partida.modo).toBe("");
  });
});
