import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("estudos de mercado", () => {
  let b: Banco;
  let admin: string;
  let lola: string; // equipe
  let ana: string; // membro do empreendimento
  let bruno: string; // membro de fora
  let emp: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    const { rows } = await b.db.query<{ id: string }>(
      "insert into public.empreendimentos (nome, etapa_atual) values ('Edifício Ana', 2) returning id",
    );
    emp = rows[0].id;
    await b.db.query("insert into public.participacoes (membro_id, empreendimento_id) values ($1, $2)", [ana, emp]);
  });

  const criar = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string; status: string; criado_por: string }>(
        `insert into public.estudos_mercado (empreendimento_id, nome, dados) values ($1, 'Mercado 1', '{"nome":"x"}')
         returning id, status::text, criado_por`,
        [emp],
      ),
    );
  const ver = (quem: string) =>
    b.comoUsuario(quem, (db) => db.query<{ nome: string }>("select nome from public.estudos_mercado"));
  const mudar = (quem: string, id: string, set: string, params: unknown[] = []) =>
    b.comoUsuario(quem, (db) => db.query(`update public.estudos_mercado set ${set} where id = $1`, [id, ...params]));
  const apagar = (quem: string, id: string) =>
    b.comoUsuario(quem, (db) => db.query("delete from public.estudos_mercado where id = $1", [id]));
  const situacao = async (id: string) =>
    (
      await b.db.query<{ status: string; enviado_por: string | null; decidido_por: string | null; parecer: string | null }>(
        "select status::text, enviado_por, decidido_por, parecer from public.estudos_mercado where id = $1",
        [id],
      )
    ).rows[0];
  const pendencias = async () =>
    (
      await b.db.query<{ tipo: string; status: string; membro_id: string | null; resposta: string | null }>(
        "select tipo::text, status::text, membro_id, resposta from public.pendencias order by criada_em",
      )
    ).rows;

  it("só com etapa definida (a partir da 1); quem não participa nem vê", async () => {
    await b.db.query("update public.empreendimentos set etapa_atual = null where id = $1", [emp]);
    await expect(criar(ana)).rejects.toThrow(/row-level security/);
    // Equipe e admin sempre.
    const { rows } = await criar(lola);
    expect((await ver(ana)).rows).toHaveLength(0);
    await b.db.query("update public.empreendimentos set etapa_atual = 2 where id = $1", [emp]);
    expect((await ver(ana)).rows).toHaveLength(1);
    expect((await ver(bruno)).rows).toHaveLength(0);
    await expect(criar(bruno)).rejects.toThrow(/row-level security/);
    await mudar(bruno, rows[0].id, "nome = 'invadido'");
    expect((await ver(admin)).rows[0].nome).toBe("Mercado 1");
  });

  it("nasce em elaboração; ninguém forja status, parecer ou envio", async () => {
    const { rows } = await criar(ana);
    expect(rows[0]).toMatchObject({ status: "em_elaboracao", criado_por: ana });
    await expect(
      b.comoUsuario(ana, (db) =>
        db.query("insert into public.estudos_mercado (empreendimento_id, nome, status) values ($1, 'x', 'aprovado')", [emp]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(mudar(ana, rows[0].id, "parecer = 'ok'")).rejects.toThrow(/parecer/);
    await expect(mudar(ana, rows[0].id, "status = 'enviado'")).rejects.toThrow(/não passa mais pela Mesa/);
    await expect(mudar(admin, rows[0].id, "status = 'devolvido'")).rejects.toThrow(/não passa mais pela Mesa/);
    expect(await pendencias()).toEqual([]);
  });

  it("o membro conclui sozinho, sem a Mesa; concluído congela e não se apaga", async () => {
    const { rows } = await criar(ana);
    const id = rows[0].id;
    await mudar(ana, id, "dados = '{\"nome\":\"y\"}', status = 'aprovado'");
    expect(await situacao(id)).toMatchObject({ status: "aprovado", decidido_por: ana, enviado_por: null });
    expect(await pendencias()).toEqual([]);

    await expect(mudar(ana, id, "nome = 'mudei'")).rejects.toThrow(/concluído não muda/);
    await expect(mudar(admin, id, "nome = 'mudei'")).rejects.toThrow(/concluído não muda/);
    await apagar(ana, id);
    await apagar(admin, id);
    expect((await ver(ana)).rows).toHaveLength(1);
  });

  it("quem edita reabre; a equipe também conclui e reabre", async () => {
    const { rows } = await criar(ana);
    const id = rows[0].id;
    await mudar(ana, id, "status = 'aprovado'");
    await mudar(ana, id, "status = 'em_elaboracao'");
    expect(await situacao(id)).toMatchObject({ status: "em_elaboracao", decidido_por: null });
    await mudar(ana, id, "nome = 'Revisado'");
    expect((await ver(ana)).rows[0].nome).toBe("Revisado");

    await mudar(lola, id, "status = 'aprovado'");
    expect(await situacao(id)).toMatchObject({ status: "aprovado", decidido_por: lola });
    await mudar(lola, id, "status = 'em_elaboracao'");
    expect((await situacao(id)).status).toBe("em_elaboracao");
  });

  it("quem é de fora não conclui", async () => {
    const { rows } = await criar(ana);
    await mudar(bruno, rows[0].id, "status = 'aprovado'");
    expect((await situacao(rows[0].id)).status).toBe("em_elaboracao");
  });
});
