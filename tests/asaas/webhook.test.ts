import { describe, expect, it } from "vitest";
import {
  decidir,
  faixaDeFundador,
  faixaDeParceiroFundador,
  faixaDeParceiro,
  faixaDePermuta,
  faixaDeIsento,
  faixaDeTeste,
  lerAviso,
  tokenValido,
  venceEm,
} from "@/lib/asaas/webhook";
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
        payment: {
          id: "pay_1",
          customer: "cus_1",
          paymentLink: "78l36cbtjrquuc7l",
          value: 248.5,
          installment: "ins_1",
          subscription: "sub_9",
          dueDate: "2026-12-10",
        },
      }),
    ).toEqual({
      eventoId: "evt_abc",
      tipo: "PAYMENT_CONFIRMED",
      pagamentoId: "pay_1",
      clienteId: "cus_1",
      linkPagamento: "78l36cbtjrquuc7l",
      valor: 248.5,
      parcelamentoId: "ins_1",
      assinaturaId: "sub_9",
      vencimento: "2026-12-10",
    });
    expect(lerAviso({ id: "e", event: "PAYMENT_OVERDUE", payment: { dueDate: "10/12/2026" } })?.vencimento).toBeNull();
    expect(lerAviso(null)).toBeNull();
    expect(lerAviso({ event: "PAYMENT_CONFIRMED" })).toBeNull();
  });
});

describe("links da NEXIA", () => {
  it("reconhece os 6 links e só eles", () => {
    expect(idLinkAsaas("https://www.asaas.com/c/78l36cbtjrquuc7l")).toBe("78l36cbtjrquuc7l");
    expect(faixaPorLinkAsaas("78l36cbtjrquuc7l")?.rotulo).toBe("Lançamento 50%");
    expect(faixaPorLinkAsaas("dgril81tu2fwupb8")?.rotulo).toBe("Lançamento 20%");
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

describe("link dos parceiros", () => {
  it("aceita o endereço completo ou só o id, e marca a faixa como parceiro", () => {
    const f = faixaDeParceiro("parc123", "https://www.asaas.com/c/parc123");
    expect(f).toMatchObject({ perfil: "parceiro", ciclo: "mensal", valorTotal: 497 });
    expect(faixaDeParceiro("parc123", " parc123 ")?.perfil).toBe("parceiro");
    expect(faixaDeParceiro("outro", "parc123")).toBeNull();
    expect(faixaDeParceiro("parc123", undefined)).toBeNull();
    expect(faixaDeParceiro(null, "parc123")).toBeNull();
    expect(faixaDeParceiro("hqbbnz8qoranb1m2")?.perfil).toBe("parceiro");
  });
});

describe("aviso real do Asaas (formato conferido em produção)", () => {
  // Cópia de um aviso real de PAYMENT_CONFIRMED, com ids trocados.
  const real = {
    id: "evt_teste&123",
    event: "PAYMENT_CONFIRMED",
    dateCreated: "2026-11-30 23:27:56",
    account: { id: "conta", ownerId: null },
    payment: {
      object: "payment",
      id: "pay_teste",
      customer: "cus_teste",
      checkoutSession: null,
      paymentLink: "78l36cbtjrquuc7l",
      value: 248.5,
      netValue: 240,
      billingType: "CREDIT_CARD",
      status: "CONFIRMED",
      installmentNumber: null,
      creditCard: { creditCardNumber: "4300", creditCardBrand: "MASTERCARD" },
    },
  };

  it("é lido e reconhecido como link da NEXIA", () => {
    const a = lerAviso(real)!;
    expect(a.linkPagamento).toBe("78l36cbtjrquuc7l");
    expect(a.clienteId).toBe("cus_teste");
    const d = decidir(a);
    expect(d.acao).toBe("processar");
    if (d.acao === "processar") expect(d.faixa.rotulo).toBe("Lançamento 50%");
  });

  it("endereço de link com prefixo /000/c/ também é reconhecido", () => {
    expect(idLinkAsaas("https://www.asaas.com/000/c/inzlogl7v4ppl3wb")).toBe("inzlogl7v4ppl3wb");
    expect(idLinkAsaas("https://www.asaas.com/c/78l36cbtjrquuc7l")).toBe("78l36cbtjrquuc7l");
    expect(idLinkAsaas("https://www.asaas.com/i/0_abc")).toBeNull();
  });
});

describe("turma fundadora", () => {
  it("reconhece o link configurado (endereço ou id) como lançamento de 3 meses com 70% de desconto", () => {
    expect(faixaDeFundador("fund123", "https://www.asaas.com/c/fund123")).toMatchObject({
      rotulo: "Turma fundadora 70%",
      ciclo: "lancamento_3m",
      valorTotal: 447.3,
      parcelas: 3,
    });
    expect(faixaDeFundador("fund123", "fund123")?.ciclo).toBe("lancamento_3m");
    expect(faixaDeFundador("outro", "fund123")).toBeNull();
    expect(faixaDeFundador("fund123", "")).toBeNull();
    // Sem variável, vale o link criado no Asaas.
    expect(faixaDeFundador("py8zivala0w2j003")?.perfil).toBe("conforme_cadastro");
    expect(Math.round(497 * 3 * 0.3 * 100) / 100).toBe(447.3);
  });
});

describe("permuta", () => {
  it("link de permuta: entra como parceiro, pagamento único, sem condição de lançamento", () => {
    expect(faixaDePermuta("perm5", "https://www.asaas.com/c/perm5")).toMatchObject({
      rotulo: "Parceiro permuta",
      perfil: "parceiro",
      ciclo: "mensal",
    });
    expect(faixaDePermuta("outro", "perm5")).toBeNull();
    expect(faixaDePermuta("perm5", "")).toBeNull();
    expect(faixaDePermuta("k2xcyuqw2y4l9q33")?.perfil).toBe("parceiro");
  });
});

describe("parceiro fundador", () => {
  it("link próprio: entra como parceiro, com a condição de lançamento de 70%", () => {
    expect(faixaDeParceiroFundador("todukzyb8w1lwc8m")).toMatchObject({
      rotulo: "Parceiro fundador 70%",
      ciclo: "lancamento_3m",
      valorTotal: 447.3,
      perfil: "parceiro",
    });
    expect(faixaDeParceiroFundador("py8zivala0w2j003")).toBeNull();
    const d = decidir({
      eventoId: "e",
      tipo: "PAYMENT_CONFIRMED",
      pagamentoId: "p",
      clienteId: "c",
      linkPagamento: "todukzyb8w1lwc8m",
      valor: 447.3,
      parcelamentoId: null,
      assinaturaId: null,
      vencimento: null,
    });
    expect(d.acao === "processar" && d.faixa.perfil).toBe("parceiro");
  });
});

describe("parceiro isento", () => {
  it("link próprio: entra como parceiro, sem mensalidade; sem link configurado, não vale", () => {
    expect(faixaDeIsento("ise5", "https://www.asaas.com/c/ise5")).toMatchObject({
      rotulo: "Parceiro isento",
      perfil: "parceiro",
    });
    expect(faixaDeIsento("outro", "ise5")).toBeNull();
    expect(faixaDeIsento("ise5", "")).toBeNull();
  });
});

describe("link do parceiro isento em produção", () => {
  it("o link criado no Asaas entra como parceiro isento", () => {
    expect(faixaDeIsento("5e0xxve9z3z3c6vc")).toMatchObject({ rotulo: "Parceiro isento", perfil: "parceiro", ciclo: "mensal" });
  });
});
