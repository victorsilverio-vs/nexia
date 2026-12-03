import { describe, expect, it } from "vitest";
import { estudoInicial, normalizarPorTipo, resumir } from "@/lib/viabilidade/estudos";
import { analisar, ativo, exemplo } from "@/lib/viabilidade/hotel/premissas";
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

  it("hotel em branco fica com pendências; o exemplo calcula pelo motor", () => {
    const b = estudoInicial("hotel", "branco", "Pousada Sul") as { nome: string };
    expect(b.nome).toBe("Pousada Sul");
    const rb = resumir("hotel", b);
    expect(rb.bloqueado).toBe(true);
    expect(rb.lucro).toBeNull();

    const ex = estudoInicial("hotel", "exemplo", "ignorado");
    const a = analisar(exemplo());
    const at = ativo(exemplo(), a.r!);
    const r = resumir("hotel", ex);
    expect(r.rotuloValor).toBe("Investimento");
    expect(r.vgv).toBe(a.r!.investimento);
    expect(r.tirA).toBe(at.ind.tir);
    expect(r.lucro).toBe(at.ind.lucro);
    expect(r.lucroUsd).toBe(true);
  });

  it("normaliza o hotel pelo tipo: chaves de outros modelos somem", () => {
    const d = normalizarPorTipo("hotel", { nome: "H", gleba: 1000, chaves: 80 }) as Record<string, unknown>;
    expect(d.gleba).toBeUndefined();
    expect(d.chaves).toBe(80);
  });
});
