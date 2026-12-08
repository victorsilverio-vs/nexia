import { describe, expect, it } from "vitest";
import { validarAcordo } from "@/lib/acordos/acordo";
import { MODELOS_ACORDO, MODELOS_CONDICAO_PARCEIRO } from "@/lib/acordos/modelos";

describe("modelos de parceiro", () => {
  it("as condições cabem no campo (500 caracteres) e o isento não volta para os R$ 497", () => {
    for (const m of MODELOS_CONDICAO_PARCEIRO) expect(m.texto.length).toBeLessThanOrEqual(500);
    const isento = MODELOS_CONDICAO_PARCEIRO.find((m) => m.id === "isento")!.texto;
    expect(isento).toContain("R$ 5,00");
    expect(isento).toContain("não tem prazo de encerramento");
  });

  it("os acordos-modelo passam na mesma validação do formulário", () => {
    for (const m of MODELOS_ACORDO) {
      const fd = new FormData();
      for (const l of m.linhas) {
        fd.append("servico", l.servico);
        fd.append("percentual", String(l.percentual).replace(".", ","));
        fd.append("base", l.base);
        fd.append("observacao", l.observacao);
      }
      fd.append("condicoes", m.condicoes);
      const r = validarAcordo(fd);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.linhas).toEqual(m.linhas);
    }
  });

  it("crédito: 50% da comissão do parceiro; corretagem: 50% da comissão total", () => {
    const credito = MODELOS_ACORDO.find((m) => m.id === "credito")!.linhas[0];
    expect([credito.percentual, credito.base]).toEqual([50, "comissão efetivamente recebida pelo parceiro"]);
    const corretagem = MODELOS_ACORDO.find((m) => m.id === "corretor")!.linhas[0];
    expect([corretagem.percentual, corretagem.base]).toEqual([50, "comissão total do negócio"]);
  });
});
