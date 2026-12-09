import { describe, expect, it } from "vitest";
import { calcularComissao, ehDiaUtil, faseDoNegocio, somarDiasUteis } from "@/lib/negocios/comissao";

describe("dias úteis", () => {
  it("pula fim de semana", () => {
    expect(somarDiasUteis("2026-12-10", 3)).toBe("2026-12-15"); // qui → ter
  });
  it("pula feriados nacionais, inclusive Natal, Carnaval e Sexta-feira Santa", () => {
    expect(somarDiasUteis("2026-12-23", 3)).toBe("2026-12-29"); // 25/12 é feriado
    expect(ehDiaUtil("2027-02-08")).toBe(false); // Carnaval 2027 (segunda)
    expect(ehDiaUtil("2027-03-26")).toBe(false); // Sexta-feira Santa 2027
    expect(ehDiaUtil("2027-03-29")).toBe(true);
  });
});

describe("comissão", () => {
  const base = { valorFechado: 100000, percentual: 5, parteIndicadorPct: 50, pago: 0 };

  it("antes do cliente pagar, nada é devido", () => {
    expect(calcularComissao({ ...base, recorrente: false, recebimentos: [] })).toMatchObject({
      taxa: 0,
      falta: 0,
      venceEm: null,
    });
  });

  it("negócio comum: comissão inteira sobre o total no primeiro recebimento, mesmo que o cliente pague só a entrada", () => {
    const c = calcularComissao({ ...base, recorrente: false, recebimentos: [{ valor: 30000, recebidoEm: "2026-12-10" }] });
    expect(c).toEqual({ base: 100000, taxa: 5000, parteIndicador: 2500, parteVS: 2500, falta: 5000, venceEm: "2026-12-15" });
  });

  it("pago tudo: nada falta e não há vencimento", () => {
    const c = calcularComissao({
      ...base,
      recorrente: false,
      pago: 5000,
      recebimentos: [{ valor: 30000, recebidoEm: "2026-12-10" }],
    });
    expect(c).toMatchObject({ falta: 0, venceEm: null });
  });

  it("mensalidade: comissão sobre cada mensalidade; vence a primeira ainda não coberta", () => {
    const recebimentos = [
      { valor: 2000, recebidoEm: "2027-01-05" },
      { valor: 2000, recebidoEm: "2027-02-05" },
    ];
    const c = calcularComissao({ ...base, recorrente: true, pago: 100, recebimentos });
    // 05/02/2027 é sexta; 08 e 09 são Carnaval: vence na sexta seguinte.
    expect(c).toMatchObject({ base: 4000, taxa: 200, falta: 100, venceEm: "2027-02-12" });
  });

  it("indicação para a VS: 10% e tudo para quem indicou", () => {
    const c = calcularComissao({
      recorrente: false,
      valorFechado: 20000,
      percentual: 10,
      parteIndicadorPct: 100,
      pago: 0,
      recebimentos: [{ valor: 20000, recebidoEm: "2026-12-10" }],
    });
    expect(c).toMatchObject({ taxa: 2000, parteIndicador: 2000, parteVS: 0 });
  });
});

describe("fase", () => {
  const r = [{ valor: 1, recebidoEm: "2026-12-10" }];
  it("acompanha o negócio do andamento até a comissão paga", () => {
    expect(faseDoNegocio("em_contato", [], null, "2026-12-20")).toBe("andamento");
    expect(faseDoNegocio("fechado", [], null, "2026-12-20")).toBe("aguardando_cliente");
    expect(faseDoNegocio("fechado", r, { taxa: 10, falta: 10, venceEm: "2026-12-15" }, "2026-12-14")).toBe("comissao_a_pagar");
    expect(faseDoNegocio("fechado", r, { taxa: 10, falta: 10, venceEm: "2026-12-15" }, "2026-12-16")).toBe("comissao_atrasada");
    expect(faseDoNegocio("fechado", r, { taxa: 10, falta: 0, venceEm: null }, "2026-12-16")).toBe("comissao_paga");
    expect(faseDoNegocio("perdido", [], null, "2026-12-16")).toBe("perdido");
  });
});
