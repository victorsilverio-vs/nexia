import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("pesquisa de cidade (empreendimento em ideia)", () => {
  let b: Banco;
  let ana: string;
  let bruno: string;
  let paulo: string;

  beforeEach(async () => {
    b = await criarBanco();
    await b.criarUsuario("contato@ecossistemavs.com.br");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    paulo = await b.criarUsuario("paulo@exemplo.com");
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
  });

  const abrir = (quem: string, cidade = "Araxá", uf = "MG") =>
    b.comoUsuario(quem, (db) =>
      db.query<{ empreendimento_id: string; estudo_id: string }>(
        "select * from public.criar_pesquisa_de_cidade($1, $2, 'Centro', '{\"nome\":\"x\"}'::jsonb)",
        [cidade, uf],
      ),
    );

  it("cria empreendimento em ideia na etapa 1, com o membro titular e o estudo aberto", async () => {
    const { rows } = await abrir(ana);
    const emp = await b.db.query(
      "select nome, cidade, uf, bairro, etapa_atual, ideia, origem_membro_id from public.empreendimentos where id = $1",
      [rows[0].empreendimento_id],
    );
    expect(emp.rows[0]).toEqual({
      nome: "Pesquisa preliminar · Araxá/MG",
      cidade: "Araxá",
      uf: "MG",
      bairro: "Centro",
      etapa_atual: 1,
      ideia: true,
      origem_membro_id: ana,
    });
    // O membro vê e edita o estudo (mercado liberado na etapa 1); outro membro não vê nada.
    const meu = await b.comoUsuario(ana, (db) => db.query<{ status: string }>("select status::text from public.estudos_mercado"));
    expect(meu.rows).toEqual([{ status: "em_elaboracao" }]);
    await b.comoUsuario(ana, (db) =>
      db.query("update public.estudos_mercado set nome = 'Araxá 2' where id = $1", [rows[0].estudo_id]),
    );
    expect((await b.db.query<{ nome: string }>("select nome from public.estudos_mercado")).rows[0].nome).toBe("Araxá 2");
    expect((await b.comoUsuario(bruno, (db) => db.query("select 1 from public.estudos_mercado"))).rows).toHaveLength(0);
    expect((await b.comoUsuario(bruno, (db) => db.query("select 1 from public.empreendimentos"))).rows).toHaveLength(0);
  });

  it("só membro abre; cidade e estado válidos; no máximo 10", async () => {
    await expect(abrir(paulo)).rejects.toThrow(/Só membros/);
    await expect(abrir(ana, " ")).rejects.toThrow(/cidade/);
    await expect(abrir(ana, "Araxá", "M1")).rejects.toThrow(/estado/);
    for (let i = 0; i < 10; i++) await abrir(ana, `Cidade ${i}`);
    await expect(abrir(ana, "Mais uma")).rejects.toThrow(/10 pesquisas/);
    // Membro não marca nem desmarca ideia por conta própria (empreendimento só a equipe altera).
    await b.comoUsuario(ana, (db) => db.query("update public.empreendimentos set ideia = false"));
    expect((await b.db.query("select 1 from public.empreendimentos where not ideia")).rows).toHaveLength(0);
  });

  describe("mover a pesquisa preliminar para um empreendimento", () => {
    const criarEmp = async (dono: string, nome = "Edifício Ana") => {
      const { rows } = await b.db.query<{ id: string }>(
        "insert into public.empreendimentos (nome, etapa_atual) values ($1, 2) returning id",
        [nome],
      );
      await b.db.query("insert into public.participacoes (membro_id, empreendimento_id, papel) values ($1, $2, 'titular')", [
        dono,
        rows[0].id,
      ]);
      return rows[0].id;
    };
    const mover = (quem: string, origem: string, destino: string) =>
      b.comoUsuario(quem, (db) =>
        db.query<{ n: number }>("select public.mover_pesquisa_preliminar($1, $2) as n", [origem, destino]),
      );

    it("o dono move os estudos, a pesquisa vazia some e o estudo segue editável", async () => {
      const { rows } = await abrir(ana);
      const destino = await criarEmp(ana);
      const r = await mover(ana, rows[0].empreendimento_id, destino);
      expect(r.rows[0].n).toBe(1);
      const est = await b.db.query<{ empreendimento_id: string }>("select empreendimento_id from public.estudos_mercado");
      expect(est.rows).toEqual([{ empreendimento_id: destino }]);
      expect((await b.db.query("select 1 from public.empreendimentos where ideia")).rows).toHaveLength(0);
      await b.comoUsuario(ana, (db) =>
        db.query("update public.estudos_mercado set nome = 'No edifício' where id = $1", [rows[0].estudo_id]),
      );
    });

    it("só o dono dos dois (ou a equipe); destino precisa ser empreendimento de verdade", async () => {
      const { rows } = await abrir(ana);
      const origem = rows[0].empreendimento_id;
      const deBruno = await criarEmp(bruno, "Edifício Bruno");
      await expect(mover(ana, origem, deBruno)).rejects.toThrow(/Só o dono/);
      await expect(mover(bruno, origem, deBruno)).rejects.toThrow(/Só o dono/);
      const outra = (await abrir(ana, "Uberaba")).rows[0].empreendimento_id;
      await expect(mover(ana, origem, outra)).rejects.toThrow(/Escolha um empreendimento/);
      const destino = await criarEmp(ana);
      await expect(mover(ana, destino, origem)).rejects.toThrow(/não encontrada/);
      // Fora da função, o estudo não troca de empreendimento.
      await expect(
        b.comoUsuario(ana, (db) =>
          db.query("update public.estudos_mercado set empreendimento_id = $1 where id = $2", [destino, rows[0].estudo_id]),
        ),
      ).rejects.toThrow(/não mudam|permission denied/);
      const admin = (await b.db.query<{ id: string }>("select id from public.perfis where papel = 'admin'")).rows[0].id;
      expect((await mover(admin, origem, deBruno)).rows[0].n).toBe(1);
    });
  });
});
