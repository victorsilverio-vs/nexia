import { describe, expect, it } from "vitest";
import { aceitaEvidencia, limparUrl, podeConcluir, podeDesfazer, progresso } from "@/lib/execucao/regras";

describe("regras da execução", () => {
  it("transições do membro", () => {
    expect(podeConcluir("a_fazer")).toBe(true);
    expect(podeConcluir("devolvido")).toBe(true);
    expect(podeConcluir("feito_membro")).toBe(false);
    expect(podeConcluir("confirmado")).toBe(false);
    expect(podeDesfazer("feito_membro")).toBe(true);
    expect(podeDesfazer("confirmado")).toBe(false);
    expect(aceitaEvidencia("confirmado")).toBe(false);
    expect(aceitaEvidencia("devolvido")).toBe(true);
  });

  it("progresso conta só os confirmados", () => {
    expect(progresso(["confirmado", "feito_membro", "a_fazer", "devolvido"])).toEqual({
      total: 4,
      confirmados: 1,
      aguardando: 1,
      devolvidos: 1,
      pct: 25,
    });
    expect(progresso([]).pct).toBe(0);
  });

  it("links de evidência", () => {
    expect(limparUrl("drive.google.com/x")).toBe("https://drive.google.com/x");
    expect(limparUrl("http://exemplo.com.br")).toBe("http://exemplo.com.br/");
    expect(limparUrl("javascript:alert(1)")).toBeNull();
    expect(limparUrl("ftp://x.com")).toBeNull();
    expect(limparUrl("abc")).toBeNull();
    expect(limparUrl("")).toBeNull();
  });
});
