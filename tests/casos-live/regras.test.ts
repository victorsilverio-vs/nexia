import { describe, expect, it } from "vitest";
import { fraseDecisao, lerCaso, lerDecisao } from "@/lib/casos-live/regras";

const agora = new Date("2026-12-08T15:00:00-03:00");

describe("casos para a Live", () => {
  it("confere o pedido do membro", () => {
    const base = {
      titulo: "Terreno",
      pedido: "Terreno de 1.200 m² com permuta.",
      duvida: "Fecha?",
      exposicao: "com_nome",
      empreendimento: "",
    };
    expect(lerCaso(base)).toMatchObject({ ok: true, empreendimento_id: null });
    expect(lerCaso({ ...base, pedido: "curto" }).ok).toBe(false);
    expect(lerCaso({ ...base, exposicao: "outra" }).ok).toBe(false);
    expect(lerCaso({ ...base, empreendimento: "x" }).ok).toBe(false);
  });

  it("agendado pede data da Live a partir de hoje; recusar pede resposta", () => {
    expect(lerDecisao({ status: "agendado", data: "2026-12-09", resposta: "" }, agora)).toEqual({
      ok: true,
      status: "agendado",
      data_live: "2026-12-09",
      resposta: null,
    });
    expect(lerDecisao({ status: "agendado", data: "2026-12-01", resposta: "" }, agora).ok).toBe(false);
    expect(lerDecisao({ status: "agendado", data: "", resposta: "" }, agora).ok).toBe(false);
    expect(lerDecisao({ status: "recusado", data: "", resposta: "" }, agora).ok).toBe(false);
    expect(lerDecisao({ status: "depois", data: "2026-12-09", resposta: "Na próxima" }, agora)).toMatchObject({
      data_live: null,
    });
    expect(lerDecisao({ status: "enviado", data: "", resposta: "" }, agora).ok).toBe(false);
  });

  it("frase da decisão", () => {
    expect(fraseDecisao("agendado", "2026-12-16")).toBe("Seu caso vai para a Live de 16/12, quarta às 18h.");
    expect(fraseDecisao("depois", null)).toMatch(/próxima/);
  });
});
