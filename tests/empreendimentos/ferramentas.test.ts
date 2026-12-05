import { describe, expect, it } from "vitest";
import { membroPodeUsar, situacaoBusinessPlan } from "@/lib/empreendimentos/ferramentas";

describe("ferramentas por etapa", () => {
  it("mercado a partir da 1, viabilidade a partir da 3", () => {
    expect(membroPodeUsar("mercado", null, false)).toBe(false);
    expect(membroPodeUsar("mercado", 1, false)).toBe(true);
    expect(membroPodeUsar("viabilidade", 2, true)).toBe(false);
    expect(membroPodeUsar("viabilidade", 3, false)).toBe(true);
    expect(membroPodeUsar("viabilidade", null, false)).toBe(false);
  });
  it("business plan exige etapa 3 e liberação do admin", () => {
    expect(membroPodeUsar("business_plan", 3, false)).toBe(false);
    expect(membroPodeUsar("business_plan", 2, true)).toBe(false);
    expect(membroPodeUsar("business_plan", 5, true)).toBe(true);
    expect(situacaoBusinessPlan(4, true)).toMatch(/^Liberado para/);
    expect(situacaoBusinessPlan(2, true)).toMatch(/etapa 3/);
    expect(situacaoBusinessPlan(4, false)).toMatch(/ainda não vê/);
  });
});
