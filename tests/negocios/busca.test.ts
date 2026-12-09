import { describe, expect, it } from "vitest";
import { filtrarPessoas, normalizarBusca } from "@/lib/negocios/busca";

const P = [
  "Lucas Lima (membro)",
  "Ana Lúcia (parceiro)",
  "Luciano Reis (membro)",
  "Lucileide (membro)",
  "Paulo Faluca (membro)",
  "Bruno",
].map((nome, i) => ({ id: String(i), nome }));

describe("busca de pessoas", () => {
  it("ignora acento e maiúsculas", () => {
    expect(normalizarBusca("  LÚCIA ")).toBe("lucia");
  });

  it("LUC traz quem tem palavra começando por luc, depois quem contém", () => {
    expect(filtrarPessoas(P, "LUC").map((p) => p.nome)).toEqual([
      "Lucas Lima (membro)",
      "Ana Lúcia (parceiro)",
      "Luciano Reis (membro)",
      "Lucileide (membro)",
      "Paulo Faluca (membro)",
    ]);
  });

  it("vazio devolve os primeiros, até o limite", () => {
    expect(filtrarPessoas(P, "", 3)).toHaveLength(3);
  });

  it("sem resultado devolve lista vazia", () => {
    expect(filtrarPessoas(P, "xyz")).toEqual([]);
  });
});
