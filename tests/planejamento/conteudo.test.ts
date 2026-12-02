import { describe, expect, it } from "vitest";
import { conteudoVazio, linhas, normalizarConteudo } from "@/lib/planejamento/conteudo";

describe("conteúdo do planejamento", () => {
  it("limpa entradas estranhas e mantém o que é válido", () => {
    const c = normalizarConteudo({
      missao: "  Crescer  ",
      forcas: ["Rede", "", 3],
      kpis: "- Estudo entregue\n• Permuta assinada\n\n",
      planoAcao: [
        { id: "x1x1", etapa: 9, acao: "Analisar terreno", responsavel: "Assessor", prazo: "Semana 2" },
        { id: "x1x1", etapa: 3, acao: "EVTF" },
        { etapa: 2, acao: "" },
      ],
      extra: "ignorado",
    });
    expect(c.missao).toBe("Crescer");
    expect(c.forcas).toEqual(["Rede"]);
    expect(c.kpis).toEqual(["Estudo entregue", "Permuta assinada"]);
    expect(c.planoAcao).toHaveLength(2);
    expect(c.planoAcao[0].etapa).toBe(1);
    expect(c.planoAcao[1].id).not.toBe("x1x1");
    expect("extra" in c).toBe(false);
  });

  it("vazio", () => {
    expect(conteudoVazio(normalizarConteudo(null))).toBe(true);
    expect(conteudoVazio(normalizarConteudo({ visao: "x" }))).toBe(false);
    expect(linhas("a\n\n - b")).toEqual(["a", "b"]);
  });
});
