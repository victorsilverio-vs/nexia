import { describe, expect, it } from "vitest";
import { decidir, faixaDeTeste, lerAviso, tokenValido, venceEm } from "@/lib/asaas/webhook";
import { faixaPorLinkAsaas, idLinkAsaas } from "@/lib/assinatura/agenda";

const aviso = (event: string, payment: Record<string, unknown>) => lerAviso({ id: "evt_1", event, payment })!;

describe("token do webhook", () => {
  it("aceita só o token combinado", () => {
    expect(tokenValido("segredo-123", "segredo-123")).toBe(true);
    expect(tokenValido("segredo-124", "segredo-123")).toBe(false);
    expect(tokenValido("curto", "segredo-123")).toBe(false);
    expect(tokenValido(null, "segredo-123")).toBe(false);
    expect(tokenValido("qualquer", undefined)).toBe(false);
  });
});

describe("leitura do aviso", () => {
  it("extrai os campos e rejeita lixo", () => {
    expect(
      lerAviso({
        id: "evt_abc",
        event: "PAYMENT_CONFIRMED",
        payment: { id: "pay_1", customer: "cus_1", paymentLink: "78l36cbtjrquuc7l", value: 248.5, installment: "ins_1" },
      }),
    ).toEqual({
      eventoId: "evt_abc",
      tipo: "PAYMENT_CONFIRMED",
      pagamentoId: "pay_1",
      clienteId: "cus_1",
      linkPagamento: "78l36cbtjrquuc7l",
      valor: 248.5,
      parcelamentoId: "ins_1",
    });
    expect(lerAviso(null)).toBeNull();
    expect(lerAviso({ event: "PAYMENT_CONFIRMED" })).toBeNull();
  });
});

describe("links da NEXIA", () => {
  it("reconhece os 6 links e só eles", () => {
    expect(idLinkAsaas("https://www.asaas.com/c/78l36cbtjrquuc7l")).toBe("78l36cbtjrquuc7l");
    expect(faixaPorLinkAsaas("78l36cbtjrquuc7l")?.rotulo).toBe("Lançamento 50%");
    expect(faixaPorLinkAsaas("d1mal9ojfe9q9jxp")?.rotulo).toBe("Lançamento 10%");
    expect(faixaPorLinkAsaas("a29sevxpmglinqwy")?.ciclo).toBe("mensal");
    expect(faixaPorLinkAsaas("outro-produto")).toBeNull();
    expect(faixaPorLinkAsaas(null)).toBeNull();
  });
});

describe("decisão", () => {
  it("pagamento confirmado ou recebido de link da NEXIA é processado", () => {
    for (const evento of ["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]) {
      const d = decidir(aviso(evento, { customer: "cus_1", paymentLink: "qp5drpqryp8ccnd8" }));
      expect(d.acao).toBe("processar");
      if (d.acao === "processar") expect(d.faixa.rotulo).toBe("Lançamento 40%");
    }
  });

  it("ignora outros eventos, outros produtos e aviso sem cliente", () => {
    expect(decidir(aviso("PAYMENT_CREATED", { customer: "cus_1", paymentLink: "qp5drpqryp8ccnd8" })).acao).toBe("ignorar");
    expect(decidir(aviso("PAYMENT_CONFIRMED", { customer: "cus_1", paymentLink: "curso-xyz" })).acao).toBe("ignorar");
    expect(decidir(aviso("PAYMENT_CONFIRMED", { customer: "cus_1" })).acao).toBe("ignorar");
    expect(decidir(aviso("PAYMENT_CONFIRMED", { paymentLink: "qp5drpqryp8ccnd8" })).acao).toBe("ignorar");
  });
});

describe("vencimento", () => {
  it("lançamento vence 3 meses depois; mensal não tem data", () => {
    expect(venceEm("lancamento_3m", new Date("2026-12-09T23:40:00Z"))?.toISOString()).toBe("2027-03-09T23:40:00.000Z");
    expect(venceEm("mensal", new Date())).toBeNull();
  });
});

describe("link de teste", () => {
  it("só vale quando configurado e igual ao id recebido", () => {
    expect(faixaDeTeste("teste123", "teste123")?.rotulo).toBe("Teste");
    expect(faixaDeTeste("teste123", undefined)).toBeNull();
    expect(faixaDeTeste("outro", "teste123")).toBeNull();
    expect(faixaDeTeste(null, "teste123")).toBeNull();
  });
});
