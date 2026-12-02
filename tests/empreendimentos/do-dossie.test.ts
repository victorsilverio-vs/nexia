import { describe, expect, it } from "vitest";
import { empreendimentosDoDossie, situacaoTerreno } from "@/lib/empreendimentos/do-dossie";

describe("empreendimentos a partir do dossiê", () => {
  it("sem empreendimentos, nasce o 'Primeiro de <nome>'", () => {
    expect(empreendimentosDoDossie({}, "Pedro Alves")).toEqual([
      expect.objectContaining({ origem_item_id: "primeiro", nome: "Primeiro de Pedro" }),
    ]);
  });

  it("cada item vira um empreendimento com os dados do dossiê", () => {
    const r = empreendimentosDoDossie(
      {
        empreendimentos: [
          {
            id: "item-0001",
            nome: "Gleba Norte",
            cidade: "Goiânia",
            uf: "GO",
            area_terreno: 48000,
            tipologias: ["condominio_lotes"],
            relacao_terreno: "permuta",
            contrato: "permuta",
          },
          { id: "item-0002" },
        ],
      },
      "Ana Souza",
    );
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({
      origem_item_id: "item-0001",
      nome: "Gleba Norte",
      cidade: "Goiânia",
      uf: "GO",
      bairro: null,
      area_terreno: 48000,
      tipologias: ["condominio_lotes"],
      situacao_terreno: "Permuta com o proprietário · Sim, contrato de permuta",
    });
    expect(r[1].nome).toBe("Empreendimento 2 de Ana");
  });

  it("situação do terreno só com o que foi respondido", () => {
    expect(situacaoTerreno({ relacao_terreno: "proprietario" })).toBe("Sou proprietário");
    expect(situacaoTerreno({})).toBeNull();
  });
});
