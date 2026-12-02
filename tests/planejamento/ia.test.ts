import { describe, expect, it } from "vitest";
import { dossieEmTexto } from "@/lib/dossie/texto";
import { montarPedido } from "@/lib/planejamento/ia";
import { premissasDoDossie, trajetoriaEmTexto } from "@/lib/planejamento/servidor";

const respostas = {
  pessoa: { cidade: "Goiânia", uf: "GO", profissao: "Engenheira", tem_empresa: true, empresa_cnpj: "12345678000190" },
  momento: { estagio: "ideia", objetivo_12m: "Lançar o primeiro", horas_semana: "5a10", custo_vida_ideal: 100000 },
  capital: { faixa: "ate100k" },
  empreendimentos: [{ id: "item-0001", nome: "Gleba Norte", arquivos: [{ caminho: "x/a.pdf", nome: "matricula.pdf", tamanho: 1, tipo: "application/pdf" }] }],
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
    expect(trajetoriaEmTexto(p)).toContain("Meta de patrimônio: R$ 10.000.000");
  });

  it("orientações do Victor e exemplos entram no sistema; o dossiê na mensagem", () => {
    const { sistema, usuario } = montarPedido({
      primeiroNome: "Ana",
      dossie: "DOSSIE",
      empreendimentos: "",
      trajetoria: "TRAJ",
      orientacoes: "Nunca prazo menor que 2 semanas.",
      exemplos: ['{"missao":"x"}'],
    });
    expect(sistema).toContain("Nunca prazo menor que 2 semanas.");
    expect(sistema).toContain("<exemplo_1>");
    expect(sistema).toContain("Projetos e aprovações");
    expect(usuario).toContain("<dossie>\nDOSSIE");
    expect(usuario).toContain("(nenhum cadastrado)");
  });
});
