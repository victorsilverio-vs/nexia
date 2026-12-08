import { describe, expect, it } from "vitest";
import { dossieEmTexto } from "@/lib/dossie/texto";
import { montarPedido } from "@/lib/planejamento/ia";
import { premissasDoDossie, trajetoriaEmTexto } from "@/lib/planejamento/servidor";

const respostas = {
  pessoa: { cidade: "Goiânia", uf: "GO", profissao_area: "engenheiro", tem_empresa: true, empresa_cnpj: "12345678000190" },
  momento: { estagio: "ideia", objetivo_12m: "Lançar o primeiro", horas_semana: "5a10", custo_vida_ideal_mil: 100 },
  capital: { faixa: "ate100k" },
  empreendimentos: [
    {
      id: "item-0001",
      nome: "Gleba Norte",
      arquivos: [{ caminho: "x/a.pdf", nome: "matricula.pdf", tamanho: 1, tipo: "application/pdf" }],
    },
  ],
};

describe("pedido à IA", () => {
  it("dossiê em texto não leva CNPJ nem anexos", () => {
    const t = dossieEmTexto(respostas);
    expect(t).toContain("Goiânia");
    expect(t).toContain("Gleba Norte");
    expect(t).not.toContain("12345678000190");
    expect(t).not.toContain("matricula.pdf");
  });

  it("premissas partem do custo de vida do dossiê; a trajetória vai calculada", () => {
    const p = premissasDoDossie(respostas);
    expect(p.custoVidaMensal).toBe(100000);
    // Plano novo nasce com rendimento de 0,75% a.m. e 50% de reserva para reinvestir:
    // R$ 100 mil ÷ 0,75% = R$ 13,3 milhões para o padrão de vida, e o mesmo para reinvestir.
    expect(p.rendaMensalPct).toBe(0.75);
    expect(trajetoriaEmTexto(p)).toContain("Meta de patrimônio: R$ 26.666.667");
    expect(trajetoriaEmTexto(p)).toContain("R$ 13.333.333 aplicados para pagar o padrão de vida");
  });

  it("respostas antigas do padrão de vida (em reais) continuam valendo", () => {
    expect(premissasDoDossie({ momento: { custo_vida_ideal: 80000 } }).custoVidaMensal).toBe(80000);
    // Valor inteiro digitado no campo em mil (20000 querendo dizer R$ 20 mil) vale como reais.
    expect(premissasDoDossie({ momento: { custo_vida_ideal_mil: 20000 } }).custoVidaMensal).toBe(20000);
    expect(premissasDoDossie({ momento: { custo_vida_ideal_mil: 20 } }).custoVidaMensal).toBe(20000);
  });

  it("orientações do Victor e exemplos entram no sistema; o dossiê na mensagem", () => {
    const { sistema, usuario } = montarPedido({
      primeiroNome: "Ana",
      dossie: "DOSSIE",
      empreendimentos: "",
      trajetoria: "TRAJ",
      etapaAtual: 2,
      orientacoes: "Nunca prazo menor que 2 semanas.",
      exemplos: ['{"missao":"x"}'],
    });
    expect(sistema).toContain("Nunca prazo menor que 2 semanas.");
    expect(sistema).toContain("<exemplo_1>");
    expect(sistema).toContain("Projetos e aprovações");
    expect(usuario).toContain("<dossie>\nDOSSIE");
    expect(usuario).toContain("(nenhum cadastrado)");
    expect(usuario).toContain("<etapa_atual>\n2. Mercado e produto");
    // Subetapas entram nas diretrizes; o plano de ação não pede prazo.
    expect(sistema).toContain("Registro da incorporação");
    expect(sistema).toContain("Não coloque prazos");
  });

  it("dica do Victor entra na mensagem, prevalece e leva o rascunho anterior; sem dica, nada disso", () => {
    const base = {
      primeiroNome: "Ana",
      dossie: "d",
      empreendimentos: "",
      trajetoria: "",
      etapaAtual: 1,
      orientacoes: "",
      exemplos: [],
    };
    const { usuario } = montarPedido({ ...base, dica: "Quer loteamento, não prédio.", rascunhoAtual: '{"missao":"x"}' });
    expect(usuario).toContain("<ajuste_do_victor>\nQuer loteamento, não prédio.\n</ajuste_do_victor>");
    expect(usuario).toContain("prevalece sobre o dossiê");
    expect(usuario).toContain('<rascunho_anterior>\n{"missao":"x"}');
    expect(montarPedido({ ...base, dica: "Quer loteamento." }).usuario).not.toContain("rascunho_anterior");
    const sem = montarPedido({ ...base, dica: "  ", rascunhoAtual: '{"missao":"x"}' }).usuario;
    expect(sem).not.toContain("ajuste_do_victor");
    expect(sem).not.toContain("rascunho_anterior");
  });

  it("encontros configurados vão para a mensagem; o monitoramento põe o Board antes da Live", () => {
    const base = {
      primeiroNome: "Ana",
      dossie: "d",
      empreendimentos: "",
      trajetoria: "",
      etapaAtual: 1,
      orientacoes: "",
      exemplos: [],
    };
    const { sistema, usuario } = montarPedido({ ...base, encontros: "- Board NEXIA: Segundas, das 15h às 18h, a cada 15 dias." });
    expect(usuario).toContain("<encontros>\n- Board NEXIA: Segundas, das 15h às 18h");
    expect(sistema.indexOf("participação no Board NEXIA")).toBeLessThan(sistema.indexOf("participação na Live NEXIA"));
    expect(sistema).toContain("candidatá-lo como estudo de caso");
    expect(montarPedido(base).usuario).not.toContain("<encontros>");
  });

  it("sem etapa definida, a IA deduz pelo dossiê", () => {
    const { usuario } = montarPedido({
      primeiroNome: "Ana",
      dossie: "",
      empreendimentos: "",
      trajetoria: "",
      etapaAtual: null,
      orientacoes: "",
      exemplos: [],
    });
    expect(usuario).toContain("Não definida pela equipe");
  });
});

describe("campos numéricos inteiros do dossiê", () => {
  it("padrão de vida em mil e VGV em milhões não aceitam fração", async () => {
    const { limparValor } = await import("@/lib/dossie/validacao");
    const { secaoPorId } = await import("@/lib/dossie/perguntas");
    const secao = secaoPorId("momento");
    const pergunta = secao && "perguntas" in secao ? secao.perguntas.find((p) => p.id === "custo_vida_ideal_mil") : undefined;
    expect(pergunta).toBeDefined();
    expect(limparValor(pergunta!, "50,7", "x")).toBe(51);
    expect(limparValor(pergunta!, "100", "x")).toBe(100);
    expect(secao && "perguntas" in secao && secao.perguntas.some((p) => p.id === "meta_5anos")).toBe(false);
  });
});

describe("traduzirErro", () => {
  it("reconhece erros pelo status, mesmo sem instanceof", async () => {
    const { traduzirErro } = await import("@/lib/planejamento/ia");
    expect(traduzirErro({ status: 401, message: "x" })).toBe("Chave da Anthropic inválida.");
    expect(traduzirErro({ status: 400, message: "Your credit balance is too low" })).toMatch(/Sem crédito/);
    expect(traduzirErro({ status: 404, message: "model not found" })).toBe("A IA respondeu com erro (404): model not found");
  });
  it("mostra o motivo de erros desconhecidos e esconde a chave", async () => {
    const { traduzirErro } = await import("@/lib/planejamento/ia");
    const r = traduzirErro(new TypeError("fetch failed sk-ant-abc123"));
    expect(r).toContain("TypeError");
    expect(r).toContain("fetch failed");
    expect(r).not.toContain("abc123");
  });
});
