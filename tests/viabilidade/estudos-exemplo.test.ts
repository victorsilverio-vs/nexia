import { describe, expect, it } from "vitest";
import { TIPOS_ESTUDO } from "@/lib/viabilidade/estudos";

describe("botões de exemplo", () => {
  it("a lista de exemplos da tela bate com os tipos que têm exemplo", () => {
    expect(
      Object.entries(TIPOS_ESTUDO)
        .filter(([, t]) => t.exemplo)
        .map(([k]) => k),
    ).toEqual(["edificio", "loteamento", "hotel"]);
  });
});
