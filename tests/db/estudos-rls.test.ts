import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("estudos de viabilidade", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let ana: string;
  let bruno: string;
  let emp: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    const { rows } = await b.db.query<{ id: string }>(
      "insert into public.empreendimentos (nome, etapa_atual) values ('Edifício Ana', 3) returning id",
    );
    emp = rows[0].id;
    await b.db.query("insert into public.participacoes (membro_id, empreendimento_id) values ($1, $2)", [ana, emp]);
  });

  const criar = (quem: string, travado = false) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string; travado: boolean; criado_por: string }>(
        `insert into public.estudos_viabilidade (empreendimento_id, tipo, nome, dados${travado ? ", travado" : ""})
         values ($1, 'edificio', 'Estudo 1', '{"nome":"x"}'${travado ? ", true" : ""}) returning id, travado, criado_por`,
        [emp],
      ),
    );
  const ver = (quem: string) =>
    b.comoUsuario(quem, (db) => db.query<{ nome: string }>("select nome from public.estudos_viabilidade"));
  const mudar = (quem: string, id: string, set: string) =>
    b.comoUsuario(quem, (db) => db.query(`update public.estudos_viabilidade set ${set} where id = $1`, [id]));
  const apagar = (quem: string, id: string) =>
    b.comoUsuario(quem, (db) => db.query("delete from public.estudos_viabilidade where id = $1", [id]));

  it("quem participa cria e edita; quem não participa nem vê", async () => {
    await expect(criar(bruno)).rejects.toThrow(/row-level security/);
    await expect(criar(ana, true)).rejects.toThrow(/permission denied/);
    const { rows } = await criar(ana);
    expect(rows[0]).toMatchObject({ travado: false, criado_por: ana });
    expect((await ver(bruno)).rows).toHaveLength(0);
    expect((await ver(lola)).rows).toHaveLength(1);
    await mudar(ana, rows[0].id, `nome = 'Estudo da Ana', dados = '{"nome":"y"}'`);
    expect((await ver(ana)).rows).toEqual([{ nome: "Estudo da Ana" }]);
    expect((await mudar(bruno, rows[0].id, "nome = 'invasão'")).affectedRows ?? 0).toBe(0);
    await expect(mudar(ana, rows[0].id, "empreendimento_id = gen_random_uuid()")).rejects.toThrow(/permission denied/);
  });

  it("só o admin trava; travado ninguém altera nem apaga até destravar", async () => {
    const { rows } = await criar(ana);
    const id = rows[0].id;
    await expect(mudar(ana, id, "travado = true")).rejects.toThrow(/Só o admin/);
    await expect(mudar(lola, id, "travado = true")).rejects.toThrow(/Só o admin/);
    await mudar(admin, id, "travado = true");
    const { rows: r } = await b.db.query<{ travado_por: string; travado_em: string | null }>(
      "select travado_por, travado_em from public.estudos_viabilidade where id = $1",
      [id],
    );
    expect(r[0].travado_por).toBe(admin);
    expect(r[0].travado_em).not.toBeNull();
    expect((await mudar(ana, id, "nome = 'mudei'")).affectedRows ?? 0).toBe(0);
    expect((await mudar(lola, id, "nome = 'mudei'")).affectedRows ?? 0).toBe(0);
    expect((await apagar(ana, id)).affectedRows ?? 0).toBe(0);
    await expect(mudar(admin, id, "nome = 'mudei'")).rejects.toThrow(/destrave/);
    await mudar(admin, id, "travado = false");
    await mudar(ana, id, "nome = 'agora pode'");
    expect((await apagar(ana, id)).affectedRows).toBe(1);
  });

  it("o membro só vê e cria estudos a partir da etapa 3; a equipe vê sempre", async () => {
    const { rows } = await criar(ana);
    await b.db.query("update public.empreendimentos set etapa_atual = 2 where id = $1", [emp]);
    expect((await ver(ana)).rows).toHaveLength(0);
    expect((await ver(lola)).rows).toHaveLength(1);
    await expect(criar(ana)).rejects.toThrow(/row-level security/);
    expect((await mudar(ana, rows[0].id, "nome = 'antes da hora'")).affectedRows ?? 0).toBe(0);
    await b.db.query("update public.empreendimentos set etapa_atual = null where id = $1", [emp]);
    expect((await ver(ana)).rows).toHaveLength(0);
    await b.db.query("update public.empreendimentos set etapa_atual = 4 where id = $1", [emp]);
    expect((await ver(ana)).rows).toHaveLength(1);
  });
});
