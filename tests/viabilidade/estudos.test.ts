import { describe, expect, it } from "vitest";
import { estudoInicial, normalizarPorTipo, resumir } from "@/lib/viabilidade/estudos";
import { normalizar } from "@/lib/viabilidade/loteamento/premissas";

describe("estudos por tipo", () => {
  it("loteamento começa em branco, com o nome do empreendimento", () => {
    const d = estudoInicial("loteamento", "branco", "Gleba Norte") as ReturnType<typeof normalizar>;
    expect(d.nome).toBe("Gleba Norte");
    expect(d.gleba).toBe(0);
    const r = resumir("loteamento", d);
    expect(r.bloqueado).toBe(true);
    expect(r.lucro).toBeNull();
  });

  it("normaliza pelo tipo certo: chaves do edifício somem num loteamento", () => {
    const d = normalizarPorTipo("loteamento", { nome: "X", tip: [1], gleba: 1000, etapas: 9 }) as Record<string, unknown>;
    expect(d.tip).toBeUndefined();
    expect(d.gleba).toBe(1000);
    expect(d.etapas).toBe(3);
  });

  it("resumo do loteamento usa o cenário ativo quando dá para calcular", () => {
    const d = normalizar({
      nome: "Teste",
      gleba: 300000,
      precoBase: 400,
      lotes: [{ nome: "Padrão", etapa: 1, qtd: 600, area: 250, agio: 0 }],
    });
    const r = resumir("loteamento", d);
    expect(r.bloqueado).toBe(false);
    expect(r.vgv).toBeGreaterThan(0);
    expect(typeof r.lucro).toBe("number");
  });
});
