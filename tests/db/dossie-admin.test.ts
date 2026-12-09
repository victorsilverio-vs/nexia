import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("admin edita o dossiê na reunião", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let ana: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.dossies set status = 'enviado' where membro_id = $1", [ana]);
  });

  const editar = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query(`update public.dossies set respostas = '{"pessoa":{"cidade":"Goiânia"}}' where membro_id = $1`, [ana]),
    );

  it("admin edita o dossiê enviado e fica registrado", async () => {
    expect((await editar(admin)).affectedRows).toBe(1);
    const { rows } = await b.db.query<{ editado_por: string; editado_em: string; status: string }>(
      "select editado_por, editado_em, status from public.dossies where membro_id = $1",
      [ana],
    );
    expect(rows[0].editado_por).toBe(admin);
    expect(rows[0].editado_em).toBeTruthy();
    expect(rows[0].status).toBe("enviado");
  });

  it("equipe e o próprio membro não editam o dossiê enviado", async () => {
    expect((await editar(lola)).affectedRows).toBe(0);
    expect((await editar(ana)).affectedRows).toBe(0);
  });

  it("quando o membro edita o próprio rascunho, não marca edição da NEXIA", async () => {
    await b.db.query("update public.dossies set status = 'rascunho' where membro_id = $1", [ana]);
    await editar(ana);
    const { rows } = await b.db.query<{ editado_por: string | null }>(
      "select editado_por from public.dossies where membro_id = $1",
      [ana],
    );
    expect(rows[0].editado_por).toBeNull();
  });
});
