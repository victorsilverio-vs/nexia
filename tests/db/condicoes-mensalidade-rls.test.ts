import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("Condições da mensalidade", () => {
  let b: Banco;
  let admin: string;
  let lola: string; // equipe
  let ana: string; // membro
  let paulo: string; // parceiro

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
  });

  const lancar = (quem: string, perfil: string, extra = "'desconto', 30, null, '2099-01-01', '2099-02-28'") =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: number; criado_por: string }>(
        `insert into public.condicoes_mensalidade (perfil_id, tipo, percentual, valor, desde, ate, motivo)
         values ($1, ${extra}, 'compensação') returning id, criado_por`,
        [perfil],
      ),
    );

  it("só o admin lança; registra quem lançou; equipe vê; a própria pessoa e outros não veem", async () => {
    await expect(lancar(lola, ana)).rejects.toThrow();
    await expect(lancar(ana, ana)).rejects.toThrow();
    const { rows } = await lancar(admin, ana);
    expect(rows[0].criado_por).toBe(admin);
    const ver = (quem: string) =>
      b.comoUsuario(quem, (db) => db.query("select id from public.condicoes_mensalidade")).then((r) => r.rows.length);
    expect(await ver(lola)).toBe(1);
    expect(await ver(ana)).toBe(0);
    expect(await ver(paulo)).toBe(0);
  });

  it("só para membro ou parceiro; regras de cada tipo", async () => {
    await expect(lancar(admin, lola)).rejects.toThrow(/membro ou parceiro/);
    await lancar(admin, paulo, "'isencao', null, null, '2099-03-01', '2099-05-31'");
    await lancar(admin, paulo, "'inicio_cobranca', null, 497, '2099-04-15', null");
    await expect(lancar(admin, paulo, "'desconto', 100, null, '2099-01-01', '2099-01-31'")).rejects.toThrow();
    await expect(lancar(admin, paulo, "'isencao', null, null, '2099-03-15', '2099-05-31'")).rejects.toThrow();
    await expect(lancar(admin, paulo, "'inicio_cobranca', null, 2, '2099-04-15', null")).rejects.toThrow();
    await expect(lancar(admin, paulo, "'inicio_cobranca', null, 497, '2020-04-15', null")).rejects.toThrow(/depois de hoje/);
  });

  it("não muda depois de lançada: só o admin cancela, uma vez; aplicada não cancela", async () => {
    const { rows } = await lancar(admin, ana);
    const id = rows[0].id;
    await expect(
      b.comoUsuario(admin, (db) => db.query("update public.condicoes_mensalidade set percentual = 50 where id = $1", [id])),
    ).rejects.toThrow();
    const r = await b.comoUsuario(lola, (db) =>
      db.query("update public.condicoes_mensalidade set cancelada_em = now() where id = $1 returning id", [id]),
    );
    expect(r.rows.length).toBe(0);
    await b.comoUsuario(admin, (db) =>
      db.query("update public.condicoes_mensalidade set cancelada_em = now() where id = $1", [id]),
    );
    const { rows: c } = await b.db.query<{ cancelada_por: string }>(
      "select cancelada_por from public.condicoes_mensalidade where id = $1",
      [id],
    );
    expect(c[0].cancelada_por).toBe(admin);

    const { rows: r2 } = await lancar(admin, paulo, "'inicio_cobranca', null, 497, '2099-04-15', null");
    await b.db.query("update public.condicoes_mensalidade set aplicada_em = now() where id = $1", [r2[0].id]);
    await expect(
      b.comoUsuario(admin, (db) =>
        db.query("update public.condicoes_mensalidade set cancelada_em = now() where id = $1", [r2[0].id]),
      ),
    ).rejects.toThrow(/Asaas/);
  });
});
