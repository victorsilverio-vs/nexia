import { describe, expect, it } from "vitest";
import { formatarNumeroFundador, numeroFundador } from "@/lib/assinatura/fundador";

describe("turma fundadora", () => {
  const entradas = [
    { membroId: "c", iniciadaEm: "2026-12-09T23:40:00Z" },
    { membroId: "a", iniciadaEm: "2026-12-05T14:00:00Z" },
    { membroId: "b", iniciadaEm: "2026-12-07T10:00:00Z" },
  ];
  it("numera pela ordem de entrada; quem não é da turma fica sem número", () => {
    expect(numeroFundador(entradas, "a")).toBe(1);
    expect(numeroFundador(entradas, "c")).toBe(3);
    expect(numeroFundador(entradas, "x")).toBeNull();
    expect(formatarNumeroFundador(7)).toBe("007");
  });
});
