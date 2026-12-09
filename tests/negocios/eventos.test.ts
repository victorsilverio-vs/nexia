import { describe, expect, it } from "vitest";
import { textoEvento } from "@/lib/negocios/eventos";

describe("linha do tempo", () => {
  it("descreve cada passo", () => {
    expect(textoEvento("status", { para: "reuniao_marcada", reuniao_em: "2026-12-15" })).toBe("Reunião marcada para 15/12/2026");
    expect(textoEvento("status", { para: "fechado", valor: 100000, previsao: "2026-12-20", recorrente: true })).toBe(
      "Negócio fechado · R$ 100.000,00 · previsão de recebimento 20/12/2026 · cobrado por mensalidade",
    );
    expect(textoEvento("status", { para: "proposta_enviada" })).toBe("Proposta enviada");
    expect(textoEvento("proposta_pendente", { percentual: 8, motivo: "Cliente grande" })).toBe(
      "Pediu comissão diferenciada de 8%: Cliente grande",
    );
    expect(textoEvento("recebimento", { valor: "30000", recebido_em: "2026-12-10" })).toBe(
      "Cliente pagou R$ 30.000,00 em 10/12/2026",
    );
    expect(textoEvento("comissao_paga", { valor: 2500, destino: "indicador" })).toBe(
      "Comissão paga: R$ 2.500,00 para quem indicou",
    );
    expect(textoEvento("xyz", {})).toBe("Atualização");
  });
});
