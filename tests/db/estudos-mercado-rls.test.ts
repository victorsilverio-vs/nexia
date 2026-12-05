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

  it("nasce em elaboração, sem dar para forjar envio ou aprovação", async () => {
    const { rows } = await criar(ana);
    expect(rows[0]).toMatchObject({ status: "em_elaboracao", criado_por: ana });
    await expect(
      b.comoUsuario(ana, (db) =>
        db.query("insert into public.estudos_mercado (empreendimento_id, nome, status) values ($1, 'x', 'aprovado')", [emp]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(mudar(ana, rows[0].id, "status = 'aprovado'")).rejects.toThrow(/Só o admin/);
    await expect(mudar(ana, rows[0].id, "parecer = 'ok'")).rejects.toThrow(/parecer/);
    await expect(mudar(lola, rows[0].id, "status = 'aprovado'")).rejects.toThrow(/Só o admin/);
  });

  it("enviar abre pendência na Mesa; enviado, só o admin mexe", async () => {
    const { rows } = await criar(ana);
    const id = rows[0].id;
    await mudar(ana, id, "dados = '{\"nome\":\"y\"}', status = 'enviado'");
    expect(await situacao(id)).toMatchObject({ status: "enviado", enviado_por: ana });
    expect(await pendencias()).toEqual([{ tipo: "estudo_mercado", status: "aberta", membro_id: ana, resposta: null }]);
    // Pendência fica com o admin; o membro não a vê (não é solicitação dele).
    const vistas = await b.comoUsuario(ana, (db) => db.query("select id from public.pendencias"));
    expect(vistas.rows).toHaveLength(0);

    // Enviado: membro e equipe não alteram nem apagam (a linha some do alcance deles).
    await mudar(ana, id, "nome = 'mudei'");
    await mudar(lola, id, "nome = 'mudei'");
    await apagar(ana, id);
    expect((await ver(admin)).rows[0].nome).toBe("Mercado 1");
    // Admin ajusta antes de decidir.
    await mudar(admin, id, "nome = 'Mercado ajustado'");
    expect((await ver(admin)).rows[0].nome).toBe("Mercado ajustado");
  });

  it("devolver exige parecer e fecha a pendência; o membro corrige e reenvia", async () => {
    const { rows } = await criar(ana);
    const id = rows[0].id;
    await mudar(ana, id, "status = 'enviado'");
    await expect(mudar(admin, id, "status = 'devolvido'")).rejects.toThrow(/parecer/);
    await mudar(admin, id, "status = 'devolvido', parecer = 'Faltam concorrentes de 2 quartos.'");
    expect(await situacao(id)).toMatchObject({ status: "devolvido", decidido_por: admin });
    expect((await pendencias())[0]).toMatchObject({ status: "recusada", resposta: "Faltam concorrentes de 2 quartos." });

    await mudar(ana, id, "nome = 'Mercado 2'");
    await mudar(ana, id, "status = 'enviado'");
    const lista = await pendencias();
    expect(lista).toHaveLength(2);
    expect(lista[1].status).toBe("aberta");
  });

  it("aprovado congela para todos; só o admin reabre", async () => {
    const { rows } = await criar(ana);
    const id = rows[0].id;
    await mudar(ana, id, "status = 'enviado'");
    await mudar(admin, id, "status = 'aprovado', parecer = 'Bom estudo.'");
    expect(await situacao(id)).toMatchObject({ status: "aprovado", decidido_por: admin, parecer: "Bom estudo." });
    expect((await pendencias())[0]).toMatchObject({ status: "resolvida", resposta: "Bom estudo." });

    await mudar(ana, id, "nome = 'mudei'");
    await expect(mudar(admin, id, "nome = 'mudei'")).rejects.toThrow(/aprovado não muda/);
    await apagar(ana, id);
    await apagar(admin, id);
    expect((await ver(ana)).rows).toHaveLength(1);

    await mudar(admin, id, "status = 'em_elaboracao'");
    await mudar(ana, id, "nome = 'Revisado'");
    expect((await ver(ana)).rows[0].nome).toBe("Revisado");
  });

  it("apagar um estudo enviado fecha a pendência", async () => {
    const { rows } = await criar(ana);
    await mudar(ana, rows[0].id, "status = 'enviado'");
    await apagar(admin, rows[0].id);
    expect((await pendencias())[0]).toMatchObject({ status: "resolvida", resposta: "Estudo apagado." });
  });
});
