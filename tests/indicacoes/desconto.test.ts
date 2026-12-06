import { describe, expect, it } from "vitest";
import {
  ajusteDaMensalidade,
  consomeDescontoIndicado,
  emailValido,
  percentualDesconto,
  valorMensal,
} from "@/lib/indicacoes/desconto";

describe("desconto por indicação", () => {
  it("10% por amigo pagando, somando sem teto até zerar", () => {
    expect(valorMensal(0, 0)).toBe(497);
    expect(valorMensal(1, 0)).toBe(447.3);
    expect(valorMensal(3, 0)).toBe(347.9);
    expect(valorMensal(10, 0)).toBe(0);
    expect(valorMensal(14, 0)).toBe(0);
    expect(percentualDesconto(-2, 0)).toBe(0);
  });

  it("20% de indicado nas mensalidades com saldo, somado aos amigos", () => {
    expect(valorMensal(0, 3)).toBe(397.6);
    expect(valorMensal(2, 1)).toBe(298.2);
    expect(valorMensal(9, 1)).toBe(0);
    expect(valorMensal(0, 0)).toBe(497);
  });

  it("ajuste no Asaas: só quando muda; abaixo de R$ 5 a equipe pausa", () => {
    expect(ajusteDaMensalidade(null, 0, 0)).toEqual({ acao: "nada" });
    expect(ajusteDaMensalidade(497, 1, 0)).toEqual({ acao: "atualizar", valor: 447.3 });
    expect(ajusteDaMensalidade(447.3, 1, 0)).toEqual({ acao: "nada" });
    expect(ajusteDaMensalidade(447.3, 0, 0)).toEqual({ acao: "atualizar", valor: 497 });
    expect(ajusteDaMensalidade(49.7, 10, 0)).toEqual({ acao: "zerada", valor: 0 });
    expect(ajusteDaMensalidade(0, 10, 0)).toEqual({ acao: "nada" });
    expect(ajusteDaMensalidade(0, 9, 0)).toEqual({ acao: "atualizar", valor: 49.7 });
  });

  it("consome uma das 3 mensalidades só na cobrança mensal com desconto, uma vez", () => {
    const base = { restante: 3, assinaturaDoAviso: "sub_1", assinaturaMensal: "sub_1", valorPago: 397.6, jaContada: false };
    expect(consomeDescontoIndicado(base)).toBe(true);
    expect(consomeDescontoIndicado({ ...base, jaContada: true })).toBe(false);
    expect(consomeDescontoIndicado({ ...base, restante: 0 })).toBe(false);
    // Parcela do lançamento (sem assinatura mensal) ou primeira mensalidade cheia pelo link não contam.
    expect(consomeDescontoIndicado({ ...base, assinaturaDoAviso: null })).toBe(false);
    expect(consomeDescontoIndicado({ ...base, assinaturaDoAviso: "sub_outro" })).toBe(false);
    expect(consomeDescontoIndicado({ ...base, valorPago: 497 })).toBe(false);
  });

  it("e-mail do link normalizado", () => {
    expect(emailValido("  Clara@Amiga.COM ")).toBe("clara@amiga.com");
    expect(emailValido("sem-arroba")).toBeNull();
  });
});
