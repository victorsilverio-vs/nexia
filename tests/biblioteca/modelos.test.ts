import { describe, expect, it } from "vitest";
import {
  caminhoModelo,
  caminhoValido,
  lerModelo,
  nomeParaBaixar,
  porCategoria,
  problemaNoModelo,
} from "@/lib/biblioteca/modelos";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

describe("biblioteca de modelos", () => {
  it("aceita PDF e Word até 20 MB", () => {
    expect(problemaNoModelo({ type: DOCX, size: 1000 })).toBeNull();
    expect(problemaNoModelo({ type: "application/pdf", size: 20 * 1024 * 1024 })).toBeNull();
    expect(problemaNoModelo({ type: "image/png", size: 1000 })).toMatch(/PDF ou Word/);
    expect(problemaNoModelo({ type: "application/pdf", size: 20 * 1024 * 1024 + 1 })).toMatch(/20 MB/);
    expect(problemaNoModelo({ type: "application/pdf", size: 0 })).toMatch(/vazio/);
  });

  it("caminho no formato da plataforma, e só ele é aceito", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(caminhoModelo(DOCX, id)).toBe(`modelos/${id}.docx`);
    expect(caminhoValido(caminhoModelo(DOCX, id))).toBe(true);
    expect(caminhoValido(`modelos/../${id}.docx`)).toBe(false);
    expect(caminhoValido(`outra/${id}.pdf`)).toBe(false);
  });

  it("confere os campos", () => {
    const base = { titulo: "Contrato de permuta", descricao: "", categoria: "", etapa: "1", publicado: true };
    expect(lerModelo(base)).toEqual({
      ok: true,
      titulo: "Contrato de permuta",
      descricao: null,
      categoria: "Contratos",
      etapa_minima: 1,
      publicado: true,
      tipo: null,
    });
    expect(lerModelo({ ...base, tipo: "nda" })).toMatchObject({ ok: true, tipo: "nda" });
    expect(lerModelo({ ...base, tipo: "inventado" }).ok).toBe(false);
    expect(lerModelo({ ...base, titulo: "ab" }).ok).toBe(false);
    expect(lerModelo({ ...base, etapa: "8" }).ok).toBe(false);
    expect(lerModelo({ ...base, etapa: "0" }).ok).toBe(false);
  });

  it("nome do arquivo para baixar e agrupamento por categoria", () => {
    expect(nomeParaBaixar('Contrato: "permuta"/terreno', "modelos/x.docx")).toBe("Contrato permuta terreno.docx");
    const g = porCategoria([
      { categoria: "Contratos", titulo: "Permuta" },
      { categoria: "Checklists", titulo: "Due diligence" },
      { categoria: "Contratos", titulo: "Compra e venda" },
    ]);
    expect(g.map(([c, l]) => [c, l.map((x) => x.titulo)])).toEqual([
      ["Checklists", ["Due diligence"]],
      ["Contratos", ["Compra e venda", "Permuta"]],
    ]);
  });
});

describe("lista de contratos", () => {
  it("mostra só os tipos sem modelo, na ordem das etapas, com chaves únicas", async () => {
    const { TIPOS_CONTRATO, tiposSemModelo } = await import("@/lib/biblioteca/tipos");
    expect(new Set(TIPOS_CONTRATO.map((t) => t.chave)).size).toBe(TIPOS_CONTRATO.length);
    const faltam = tiposSemModelo([{ tipo: "nda" }, { tipo: null }]);
    expect(faltam).toHaveLength(TIPOS_CONTRATO.length - 1);
    expect(faltam.map((t) => t.chave)).not.toContain("nda");
    expect(faltam.map((t) => t.etapa)).toEqual([...faltam.map((t) => t.etapa)].sort((a, b) => a - b));
  });
});
