import { describe, expect, it } from "vitest";
import { conclusaoDaAnalise, juntarAfinacao, normalizarAnalise, pagamentoFechado, type Afinacao } from "@/lib/mercado/analise";
import { SECAO, pendencias, perguntas } from "@/lib/mercado/calculo";
import { normalizar, vazio } from "@/lib/mercado/estudo";
import { extrairAnalise, montarPedidoAnalise } from "@/lib/mercado/ia-analise";
import { trazerAnalise } from "@/lib/mercado/ia-aplicar";

const HOJE = "2026-12-05";
const AGORA = "2026-12-05T15:00:00.000Z";

const leitura = {
  tipologia: "q2",
  precoM2Min: 6500,
  precoM2Max: 5800, // invertido de propósito
  precoM2Provavel: 6100,
  areaMin: 50,
  areaMax: 65,
  ticketMin: 300000,
  ticketMax: 390000,
  vendasMes: 3,
  oferta: "media",
  demanda: "alta",
  base: "estimativa",
  confianca: "baixa",
  comentario: "Sem lançamentos recentes de 2 quartos no bairro; estimado por bairros vizinhos.",
};

const entradaIA = {
  resumo: "A região compra 2 quartos de até R$ 400 mil.",
  publico: "Famílias jovens, renda de 6 a 10 salários.",
  demanda: "Muita oferta de 3 quartos; 2 quartos vende rápido.",
  mercado: [leitura, { ...leitura, tipologia: "xx" }],
  seuProduto: [
    {
      produto: "2 quartos de 50 m²",
      precoPensadoM2: 7000,
      faixaMin: 5800,
      faixaMax: 6500,
      veredito: "acima",
      comentario: "Lazer igual ao dos vizinhos não justifica o prêmio.",
    },
  ],
  alternativas: [{ produto: "4 quartos", porque: "Pouca oferta", sugestao: "Testar em pesquisa encomendada." }],
  recomendacao: {
    tipologia: "q2",
    area: 55.456,
    precoM2: 6123.4,
    vendasMes: 3.25,
    pagamento: { entrada: 0.1, mensais: 0.3, reforcos: 0.1, chaves: 0.45, pos: null },
    porque: "É o que tem procura.",
  },
  perguntas: [
    { pergunta: "Qual a área de lazer do seu?", porque: "Muda o preço." },
    { pergunta: "O preço anunciado é o real?", porque: "Desconto na mesa." },
  ],
  concorrentes: [
    {
      nome: "Res. Alfa",
      incorporadora: "A",
      bairro: "Centro",
      tipologia: "q2",
      area: 52,
      preco: 330000,
      unidades: 40,
      vendidas: 30,
      lancamento: "2026-01",
      estagio: "obras",
      fonte: "https://exemplo.com/alfa",
      obs: "",
    },
    { ...{ nome: "Sem fonte", fonte: "" } },
  ],
  fontes: ["https://exemplo.com/alfa", "javascript:alert(1)"],
};

const bloco = (input: unknown) => [{ type: "tool_use", name: "registrar_analise", input }];

describe("análise da IA: o que vem da resposta", () => {
  it("valida, ordena faixas e descarta o que não serve", () => {
    const r = extrairAnalise(bloco(entradaIA), 2, AGORA)!;
    expect(r.analise.mercado).toHaveLength(1);
    expect(r.analise.mercado[0]).toMatchObject({ precoM2Min: 5800, precoM2Max: 6500, base: "estimativa", confianca: "baixa" });
    expect(r.analise.fontes).toEqual(["https://exemplo.com/alfa"]);
    expect(r.analise.respostasUsadas).toBe(2);
    expect(r.analise.geradaEm).toBe(AGORA);
    expect(r.concorrentes.map((c) => c.nome)).toEqual(["Res. Alfa"]);
    expect(r.perguntas).toHaveLength(2);
  });

  it("sem registro ou sem conteúdo, não há análise", () => {
    expect(extrairAnalise([], 0, AGORA)).toBeNull();
    expect(extrairAnalise(bloco({ resumo: "", mercado: [] }), 0, AGORA)).toBeNull();
  });

  it("o estudo salvo guarda a análise e as perguntas; lixo vira nulo", () => {
    const r = extrairAnalise(bloco(entradaIA), 0, AGORA)!;
    const e = normalizar({ ...vazio(), analise: r.analise, afinacao: [{ pergunta: "P?", resposta: 5 }, { x: 1 }] });
    expect(e.analise?.resumo).toBe(entradaIA.resumo);
    expect(e.afinacao).toEqual([expect.objectContaining({ pergunta: "P?", resposta: "", naoSei: false })]);
    expect(normalizarAnalise({ resumo: "x" })).toBeNull(); // sem data
  });
});

describe("perguntas de afinação", () => {
  const q = (pergunta: string, resposta = "", naoSei = false): Afinacao => ({
    id: pergunta,
    pergunta,
    porque: "",
    resposta,
    naoSei,
  });

  it("mantém as tratadas, troca as pendentes e não repete", () => {
    const atuais = [q("Lazer?", "Piscina"), q("Vagas?", "", true), q("Acabamento?")];
    const novas = [
      { pergunta: "lazer?", porque: "" },
      { pergunta: "Vista?", porque: "Valoriza" },
    ];
    expect(juntarAfinacao(atuais, novas).map((x) => x.pergunta)).toEqual(["Lazer?", "Vagas?", "Vista?"]);
  });

  it("vão para a IA: respostas, 'não sei' e as ainda sem resposta", () => {
    const e = vazio();
    e.regiao.cidade = "Itajaí";
    e.partida.produtos = [{ id: "1", tipologia: "q2", area: 50, precoM2: 7000, unidades: null }];
    e.afinacao = [q("Lazer?", "Piscina e academia"), q("Vagas?", "", true), q("Vista?")];
    const pedido = montarPedidoAnalise(e, "SC");
    expect(pedido).toContain("Itajaí/SC");
    expect(pedido).toContain("quer vender a R$ 7.000/m²");
    expect(pedido).toContain("R: Piscina e academia");
    expect(pedido).toContain("R: Não sei.");
    expect(pedido).toMatch(/perguntas_ainda_sem_resposta>\nVista\?/);
  });
});

describe("a análise no estudo", () => {
  const r = extrairAnalise(bloco(entradaIA), 0, AGORA)!;

  it("chega direto, com concorrentes a conferir e sem repetir os já cadastrados", () => {
    const e = trazerAnalise(vazio(), r, HOJE);
    expect(e.analise).not.toBeNull();
    expect(e.concorrentes).toHaveLength(1);
    expect(e.concorrentes[0]).toMatchObject({ sugeridoPorIA: true, conferido: false, pesquisadoEm: HOJE });
    expect(e.afinacao).toHaveLength(2);
    expect(trazerAnalise(e, r, HOJE).concorrentes).toHaveLength(1);
  });

  it("responde o roteiro onde a pesquisa ainda não responde, marcando a origem", () => {
    const e = trazerAnalise(vazio(), r, HOJE);
    e.partida.modo = "validar";
    const qs = perguntas(e, HOJE);
    const preco = qs.find((x) => x.id === "preco")!;
    expect(preco).toMatchObject({ daIA: true });
    expect(preco.resposta).toBe("2 quartos: R$ 5.800 a R$ 6.500/m², mais provável R$ 6.100/m² (estimativa)");
    expect(qs.find((x) => x.id === "comprador")?.resposta).toBe(entradaIA.publico);
    expect(qs.find((x) => x.id === "validar")?.resposta).toMatch(/^2 quartos de 50 m²: acima do que a região paga/);
    expect(qs.every((x) => x.resposta !== null)).toBe(true);
  });

  it("não trava o estudo: sem concorrentes conferidos, o envio depende só da conclusão", () => {
    const sem = vazio();
    sem.regiao.cidade = "Itajaí";
    expect(pendencias(sem).find((p) => /concorrentes com área e preço/.test(p.texto))?.grave).toBe(true);
    const e = trazerAnalise(sem, r, HOJE);
    expect(pendencias(e).find((p) => /concorrentes com área e preço/.test(p.texto))?.grave).toBe(false);
    expect(pendencias(e).find((p) => /público-alvo/.test(p.texto))).toBeUndefined();
    const c = conclusaoDaAnalise(e.analise!);
    e.conclusao = {
      ...e.conclusao,
      produtos: [{ id: "x", ...c.produto!, unidades: null }],
      pagamento: { ...e.conclusao.pagamento, ...c.pagamento! },
      velocidade: c.velocidade,
      texto: c.texto,
    };
    expect(pendencias(e).filter((p) => p.grave)).toEqual([]);
    expect(pendencias(e).some((p) => p.secao === SECAO.analise && /sem resposta/.test(p.texto))).toBe(true);
  });

  it("a recomendação vira rascunho da conclusão, com pagamento fechando 100%", () => {
    const c = conclusaoDaAnalise(r.analise);
    expect(c.produto).toEqual({ tipologia: "q2", area: 55.46, precoM2: 6123 });
    expect(c.velocidade).toBe(3.3);
    const soma = Object.values(c.pagamento!).reduce((t: number, v) => t + (v ?? 0), 0);
    expect(Math.abs(soma - 1)).toBeLessThan(1e-9);
    expect(pagamentoFechado({ entrada: 0.1, mensais: 0.1, reforcos: null, chaves: null, pos: null })).toBeNull();
  });
});
