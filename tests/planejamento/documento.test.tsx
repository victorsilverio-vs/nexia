import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DocumentoPlanejamento } from "@/components/planejamento/documento";
import { normalizarConteudo } from "@/lib/planejamento/conteudo";
import { PREMISSAS_PADRAO } from "@/lib/planejamento/trajetoria";

const html = (planoAcao: unknown[], etapaAtual: number | null = null) =>
  renderToStaticMarkup(
    createElement(DocumentoPlanejamento, {
      nome: "Ana Souza",
      conteudo: normalizarConteudo({ missao: "M", planoAcao }),
      premissas: PREMISSAS_PADRAO,
      etapaAtual,
    }),
  );

describe("documento do planejamento", () => {
  it("mostra as subetapas e o plano de uma etapa só, sem prazos", () => {
    const h = html([
      { id: "a-um1", etapa: 1, acao: "Levantar matrícula", responsavel: "Membro", prazo: "Semana 2" },
      { id: "a-dois", etapa: 1, acao: "Ler o zoneamento", responsavel: "Assessor" },
    ]);
    expect(h).toContain("due diligence do terreno");
    expect(h).toContain("registro da incorporação");
    expect(h).toContain("4. Plano de ação · Etapa 1. Oportunidades e terrenos");
    expect(h).toContain("(etapa atual)");
    expect(h).not.toContain("Prazo");
    expect(h).not.toContain("Semana 2");
    expect(h).not.toContain("<th>Etapa</th>");
  });

  it("plano antigo com várias etapas ainda mostra a coluna Etapa", () => {
    const h = html([
      { id: "a-um1", etapa: 1, acao: "A", responsavel: "Membro" },
      { id: "a-dois", etapa: 3, acao: "B", responsavel: "Membro" },
    ]);
    expect(h).toContain("<th>Etapa</th>");
  });
});
