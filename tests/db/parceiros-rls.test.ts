import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("Hub de Parceiros", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let ana: string;
  let paulo: string;
  let rita: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    rita = await b.criarUsuario("rita@arquitetura.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = any($1)", [[paulo, rita]]);
  });

  const criarPerfil = (quem: string, extra = "") =>
    b.comoUsuario(quem, (db) =>
      db.query(
        `insert into public.parceiros (perfil_id, nome_publico, servicos${extra ? ", visivel" : ""}) values ($1, 'Crédito Já', '{credito}'${extra})`,
        [quem],
      ),
    );
  const lista = (quem: string) =>
    b.comoUsuario(quem, (db) => db.query<{ perfil_id: string }>("select perfil_id from public.parceiros"));

  it("parceiro cria e edita o próprio perfil; membro não cria perfil de parceiro", async () => {
    await criarPerfil(paulo);
    await b.comoUsuario(paulo, (db) =>
      db.query("update public.parceiros set descricao = 'Funding para incorporação' where perfil_id = $1", [paulo]),
    );
    await expect(criarPerfil(ana)).rejects.toThrow(/row-level security/);
    // Outro parceiro não mexe no perfil do Paulo.
    const r = await b.comoUsuario(rita, (db) =>
      db.query("update public.parceiros set descricao = 'x' where perfil_id = $1", [paulo]),
    );
    expect(r.affectedRows ?? 0).toBe(0);
  });

  it("só a equipe publica no Hub; membros veem só os visíveis", async () => {
    await expect(criarPerfil(paulo, ", true")).rejects.toThrow(/permission denied/);
    await criarPerfil(paulo);
    await expect(
      b.comoUsuario(paulo, (db) => db.query("update public.parceiros set visivel = true where perfil_id = $1", [paulo])),
    ).rejects.toThrow(/só a equipe publica/);

    expect((await lista(ana)).rows).toHaveLength(0);
    expect((await lista(rita)).rows).toHaveLength(0);
    expect((await lista(paulo)).rows).toHaveLength(1);
    expect((await lista(lola)).rows).toHaveLength(1);

    await b.comoUsuario(lola, (db) => db.query("update public.parceiros set visivel = true where perfil_id = $1", [paulo]));
    expect((await lista(ana)).rows).toHaveLength(1);
    expect((await lista(rita)).rows).toHaveLength(1);
    const { rows } = await b.comoUsuario(admin, (db) =>
      db.query<{ visivel_por: string; visivel_em: string | null }>("select visivel_por, visivel_em from public.parceiros"),
    );
    expect(rows[0].visivel_por).toBe(lola);
    expect(rows[0].visivel_em).not.toBeNull();
  });

  it("parceiro não vê dossiês nem dados de outras pessoas", async () => {
    expect((await b.comoServico((db) => db.query("select * from public.dossies where membro_id = $1", [ana]))).rows).toHaveLength(
      1,
    );
    expect(
      (await b.comoUsuario(paulo, (db) => db.query("select * from public.dossies where membro_id <> $1", [paulo]))).rows,
    ).toHaveLength(0);
    expect((await b.comoUsuario(paulo, (db) => db.query("select * from public.perfis"))).rows).toHaveLength(1);
    expect((await b.comoUsuario(paulo, (db) => db.query("select public.eh_parceiro() as p"))).rows[0]).toEqual({ p: true });
    expect((await b.comoUsuario(ana, (db) => db.query("select public.eh_parceiro() as p"))).rows[0]).toEqual({ p: false });
  });
});
