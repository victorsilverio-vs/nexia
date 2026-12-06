import { describe, expect, it } from "vitest";
import { exibirChave, lerChavePix, normalizarChave, situacaoDasPartes } from "@/lib/pagamentos/pix";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("chave Pix", () => {
  it("normaliza e confere cada tipo", () => {
    expect(normalizarChave("cpf", "529.982.247-25")).toEqual({ ok: true, chave: "52998224725" });
    expect(normalizarChave("cpf", "111.111.111-11").ok).toBe(false);
    expect(normalizarChave("cnpj", "54.867.919/0001-06")).toEqual({ ok: true, chave: "54867919000106" });
    expect(normalizarChave("cnpj", "54.867.919/0001-07").ok).toBe(false);
    expect(normalizarChave("email", " Ana@Pix.COM ")).toEqual({ ok: true, chave: "ana@pix.com" });
    expect(normalizarChave("telefone", "(61) 98160-9038")).toEqual({ ok: true, chave: "+5561981609038" });
    expect(normalizarChave("telefone", "+55 61 98160-9038")).toEqual({ ok: true, chave: "+5561981609038" });
    expect(normalizarChave("telefone", "61 3333-4444").ok).toBe(false);
    expect(normalizarChave("aleatoria", "123E4567-E89B-12D3-A456-426614174000")).toEqual({
      ok: true,
      chave: "123e4567-e89b-12d3-a456-426614174000",
    });
  });

  it("formulário exige tipo, chave e titular", () => {
    expect(lerChavePix(fd({ tipo: "email", chave: "a@b.com", titular: "Ana Souza" }))).toEqual({
      ok: true,
      dados: { tipo: "email", chave: "a@b.com", titular: "Ana Souza" },
    });
    const r = lerChavePix(fd({ tipo: "xpto", chave: "", titular: "" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erros).sort()).toEqual(["tipo", "titular"]);
  });

  it("exibe com pontuação", () => {
    expect(exibirChave("cpf", "52998224725")).toBe("529.982.247-25");
    expect(exibirChave("cnpj", "54867919000106")).toBe("54.867.919/0001-06");
    expect(exibirChave("telefone", "+5561981609038")).toBe("(61) 98160-9038");
  });

  it("situação das partes: pago, confirmado e o que falta, sem erro de centavos", () => {
    const s = situacaoDasPartes(
      [
        { destino: "vs", devido: 1000.1 },
        { destino: "indicador", devido: 1000.1 },
      ],
      [
        { destino: "vs", valor: 500.05, confirmado: true },
        { destino: "vs", valor: 500.05, confirmado: false },
        { destino: "indicador", valor: 300.03, confirmado: false },
      ],
    );
    expect(s[0]).toEqual({ destino: "vs", devido: 1000.1, pago: 1000.1, confirmado: 500.05, falta: 0 });
    expect(s[1]).toEqual({ destino: "indicador", devido: 1000.1, pago: 300.03, confirmado: 0, falta: 700.07 });
  });
});
