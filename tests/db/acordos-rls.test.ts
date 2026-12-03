import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("acordos comerciais", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let ana: string;
  let paulo: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
  });

  const criar = (quem: string, para: string, versao = 1) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string }>(
        `insert into public.acordos_comerciais (perfil_id, versao, linhas) values ($1, $2, '[{"servico":"Crédito","percentual":1.5,"base":"valor"}]') returning id`,
        [para, versao],
      ),
    );
  const ver = (quem: string) =>
    b.comoUsuario(quem, (db) => db.query<{ status: string }>("select status from public.acordos_comerciais"));
  const mudar = (quem: string, id: string, set: string) =>
    b.comoUsuario(quem, (db) => db.query(`update public.acordos_comerciais set ${set} where id = $1`, [id]));

  it("só equipe/admin cria; a pessoa só vê depois de enviado, e só os dela", async () => {
    await expect(criar(paulo, paulo)).rejects.toThrow(/row-level security/);
    await expect(criar(ana, paulo)).rejects.toThrow(/row-level security/);
    const { rows } = await criar(lola, paulo);
    expect((await ver(paulo)).rows).toHaveLength(0);
    await mudar(lola, rows[0].id, "status = 'enviado', enviado_em = now()");
    expect((await ver(paulo)).rows).toEqual([{ status: "enviado" }]);
    expect((await ver(ana)).rows).toHaveLength(0);
    expect((await ver(admin)).rows).toHaveLength(1);
    // A pessoa não altera o próprio acordo.
    const r = await mudar(paulo, rows[0].id, "condicoes = 'quero 0%'");
    expect(r.affectedRows ?? 0).toBe(0);
  });

  it("aceite só pelo servidor; acordo aceito não muda de conteúdo", async () => {
    const { rows } = await criar(admin, paulo);
    const id = rows[0].id;
    await expect(mudar(admin, id, "status = 'aceito'")).rejects.toThrow(/não permitida/);
    await mudar(admin, id, "status = 'enviado'");
    await expect(mudar(admin, id, "linhas = '[]'")).rejects.toThrow(/só o rascunho/);
    await expect(mudar(admin, id, "aceito_em = now()")).rejects.toThrow(/permission denied/);
    await b.comoServico((db) =>
      db.query("update public.acordos_comerciais set status = 'aceito', aceito_em = now() where id = $1", [id]),
    );
    await expect(mudar(admin, id, "condicoes = 'outra'")).rejects.toThrow(/só o rascunho/);
    await mudar(admin, id, "status = 'cancelado', encerrado_em = now()");
    expect((await ver(paulo)).rows).toEqual([{ status: "cancelado" }]);
  });

  it("acordo novo nasce rascunho; versão não repete; só rascunho é apagado", async () => {
    await expect(
      b.comoUsuario(admin, (db) =>
        db.query("insert into public.acordos_comerciais (perfil_id, versao, status) values ($1, 1, 'aceito')", [paulo]),
      ),
    ).rejects.toThrow(/permission denied/);
    const { rows } = await criar(admin, paulo);
    await expect(criar(admin, paulo, 1)).rejects.toThrow(/duplicate key/);
    await mudar(admin, rows[0].id, "status = 'enviado'");
    const apagou = await b.comoUsuario(admin, (db) =>
      db.query("delete from public.acordos_comerciais where id = $1", [rows[0].id]),
    );
    expect(apagou.affectedRows ?? 0).toBe(0);
    await mudar(admin, rows[0].id, "status = 'rascunho'");
    const apagou2 = await b.comoUsuario(admin, (db) =>
      db.query("delete from public.acordos_comerciais where id = $1", [rows[0].id]),
    );
    expect(apagou2.affectedRows).toBe(1);
  });
});
