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
      nome: "Pesquisa · Araxá/MG",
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
});
