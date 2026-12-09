import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("salas dos encontros e Cúpula", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let ana: string;
  let bruno: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
  });

  const tipos = async (quem: string) =>
    (
      await b.comoUsuario(quem, (db) => db.query<{ tipo: string }>("select tipo from public.salas_encontro order by ordem"))
    ).rows.map((r) => r.tipo);

  it("Conselho só aparece para a Cúpula, equipe e admin", async () => {
    expect(await tipos(ana)).toEqual(["live", "board"]);
    expect(await tipos(lola)).toEqual(["live", "board", "conselho"]);
    expect(await tipos(admin)).toEqual(["live", "board", "conselho"]);
    await b.comoUsuario(admin, (db) => db.query("insert into public.membros_cupula (perfil_id) values ($1)", [ana]));
    expect(await tipos(ana)).toEqual(["live", "board", "conselho"]);
    expect(await tipos(bruno)).toEqual(["live", "board"]);
  });

  it("só o admin inclui na Cúpula e altera as salas", async () => {
    await expect(
      b.comoUsuario(lola, (db) => db.query("insert into public.membros_cupula (perfil_id) values ($1)", [ana])),
    ).rejects.toThrow(/row-level security/);
    await expect(
      b.comoUsuario(ana, (db) => db.query("insert into public.membros_cupula (perfil_id) values ($1)", [ana])),
    ).rejects.toThrow(/row-level security/);
    const pelaLola = await b.comoUsuario(lola, (db) =>
      db.query("update public.salas_encontro set link = 'https://x.zoom.us/j/1' returning tipo"),
    );
    expect(pelaLola.rows).toHaveLength(0);
    await b.comoUsuario(admin, (db) =>
      db.query("update public.salas_encontro set link = 'https://us06web.zoom.us/j/1' where tipo = 'live'"),
    );
    const r = await b.comoUsuario(ana, (db) =>
      db.query<{ link: string }>("select link from public.salas_encontro where tipo = 'live'"),
    );
    expect(r.rows[0].link).toBe("https://us06web.zoom.us/j/1");
    await expect(
      b.comoUsuario(admin, (db) => db.query("update public.salas_encontro set link = 'javascript:alert(1)' where tipo = 'live'")),
    ).rejects.toThrow(/check constraint/);
  });
});
