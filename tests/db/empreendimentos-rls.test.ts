import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("empreendimentos e participações", () => {
  let b: Banco;
  let admin: string;
  let equipe: string;
  let ana: string;
  let bruno: string;
  let carla: string;
  let empAna: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    equipe = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    carla = await b.criarUsuario("carla@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [equipe]);
    const { rows } = await b.comoServico((db) =>
      db.query<{ id: string }>("insert into public.empreendimentos (nome) values ('Gleba Norte') returning id"),
    );
    empAna = rows[0].id;
    await b.comoServico((db) =>
      db.query(
        "insert into public.participacoes (membro_id, empreendimento_id, papel) values ($1, $3, 'titular'), ($2, $3, 'socio')",
        [ana, bruno, empAna],
      ),
    );
  });

  it("participantes veem o empreendimento e quem participa; outros não", async () => {
    for (const quem of [ana, bruno]) {
      const e = await b.comoUsuario(quem, (db) => db.query("select id from public.empreendimentos"));
      expect(e.rows).toHaveLength(1);
      const p = await b.comoUsuario(quem, (db) => db.query("select membro_id from public.participacoes"));
      expect(p.rows).toHaveLength(2);
    }
    expect((await b.comoUsuario(carla, (db) => db.query("select id from public.empreendimentos"))).rows).toHaveLength(0);
    expect((await b.comoUsuario(carla, (db) => db.query("select * from public.participacoes"))).rows).toHaveLength(0);
  });

  it("participante vê o nome dos sócios; quem não participa não vê ninguém", async () => {
    await b.db.query("update public.perfis set nome = 'Bruno B' where id = $1", [bruno]);
    const doAna = await b.comoUsuario(ana, (db) =>
      db.query<{ nome: string; papel: string }>("select nome, papel from public.participantes_do_empreendimento($1)", [empAna]),
    );
    expect(doAna.rows.map((r) => r.papel).sort()).toEqual(["socio", "titular"]);
    expect(doAna.rows.some((r) => r.nome === "Bruno B")).toBe(true);
    const daCarla = await b.comoUsuario(carla, (db) =>
      db.query("select * from public.participantes_do_empreendimento($1)", [empAna]),
    );
    expect(daCarla.rows).toHaveLength(0);
  });

  it("equipe e admin veem todos", async () => {
    expect((await b.comoUsuario(equipe, (db) => db.query("select id from public.empreendimentos"))).rows).toHaveLength(1);
    expect((await b.comoUsuario(admin, (db) => db.query("select id from public.empreendimentos"))).rows).toHaveLength(1);
  });

  it("membro não cria, não altera e não se inclui em empreendimento", async () => {
    await expect(
      b.comoUsuario(ana, (db) => db.query("insert into public.empreendimentos (nome) values ('Meu')")),
    ).rejects.toThrow(/row-level security/);
    const r = await b.comoUsuario(ana, (db) =>
      db.query("update public.empreendimentos set nome = 'Outro' where id = $1", [empAna]),
    );
    expect(r.affectedRows).toBe(0);
    await expect(
      b.comoUsuario(carla, (db) =>
        db.query("insert into public.participacoes (membro_id, empreendimento_id) values ($1, $2)", [carla, empAna]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("equipe altera dados e inclui participante", async () => {
    await b.comoUsuario(equipe, async (db) => {
      await db.query("update public.empreendimentos set etapa_atual = 2 where id = $1", [empAna]);
      await db.query(
        "insert into public.participacoes (membro_id, empreendimento_id, papel, percentual) values ($1, $2, 'parceiro_projeto', 10)",
        [carla, empAna],
      );
    });
    expect((await b.comoUsuario(carla, (db) => db.query("select id from public.empreendimentos"))).rows).toHaveLength(1);
  });

  it("etapa fora de 1 a 7 é recusada; mesmo item do dossiê não duplica", async () => {
    await expect(
      b.comoServico((db) => db.query("update public.empreendimentos set etapa_atual = 9 where id = $1", [empAna])),
    ).rejects.toThrow(/check/);
    const inserir = () =>
      b.comoServico((db) =>
        db.query(
          "insert into public.empreendimentos (nome, origem_membro_id, origem_item_id) values ('X', $1, 'item-1') on conflict (origem_membro_id, origem_item_id) do nothing returning id",
          [ana],
        ),
      );
    expect((await inserir()).rows).toHaveLength(1);
    expect((await inserir()).rows).toHaveLength(0);
  });
});

describe("pendências da Mesa", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let andre: string;
  let ana: string;
  let bruno: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    andre = await b.criarUsuario("andre@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = any($1)", [[lola, andre]]);
  });

  const solicitar = (quem: string, membro = quem) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string }>(
        "insert into public.pendencias (tipo, membro_id, titulo) values ('solicitacao', $1, 'Incluir sócio') returning id",
        [membro],
      ),
    );

  it("membro cria solicitação só para si e vê só as dele", async () => {
    await solicitar(ana);
    await expect(solicitar(ana, bruno)).rejects.toThrow(/row-level security/);
    await expect(
      b.comoUsuario(ana, (db) =>
        db.query("insert into public.pendencias (tipo, membro_id, titulo) values ('dossie_enviado', $1, 'x')", [ana]),
      ),
    ).rejects.toThrow(/row-level security/);
    expect((await b.comoUsuario(ana, (db) => db.query("select id from public.pendencias"))).rows).toHaveLength(1);
    expect((await b.comoUsuario(bruno, (db) => db.query("select id from public.pendencias"))).rows).toHaveLength(0);
  });

  it("admin vê tudo e delega; a equipe vê e resolve só o que foi delegado a ela", async () => {
    const { rows } = await solicitar(ana);
    const id = rows[0].id;
    expect((await b.comoUsuario(admin, (db) => db.query("select id from public.pendencias"))).rows).toHaveLength(1);
    expect((await b.comoUsuario(lola, (db) => db.query("select id from public.pendencias"))).rows).toHaveLength(0);

    await b.comoUsuario(admin, (db) => db.query("update public.pendencias set atribuida_a = $1 where id = $2", [lola, id]));
    expect((await b.comoUsuario(lola, (db) => db.query("select id from public.pendencias"))).rows).toHaveLength(1);
    expect((await b.comoUsuario(andre, (db) => db.query("select id from public.pendencias"))).rows).toHaveLength(0);

    await b.comoUsuario(lola, (db) =>
      db.query("update public.pendencias set status = 'resolvida', resposta = 'Feito' where id = $1", [id]),
    );
    const { rows: final } = await b.db.query<{ status: string; resolvida_por: string; resolvida_em: string }>(
      "select status, resolvida_por, resolvida_em from public.pendencias where id = $1",
      [id],
    );
    expect(final[0].status).toBe("resolvida");
    expect(final[0].resolvida_por).toBe(lola);
    expect(final[0].resolvida_em).toBeTruthy();
  });

  it("só o admin delega; membro não muda status", async () => {
    const { rows } = await solicitar(ana);
    const id = rows[0].id;
    await b.comoUsuario(admin, (db) => db.query("update public.pendencias set atribuida_a = $1 where id = $2", [lola, id]));
    await expect(
      b.comoUsuario(lola, (db) => db.query("update public.pendencias set atribuida_a = $1 where id = $2", [andre, id])),
    ).rejects.toThrow(/só o admin delega/);
    const r = await b.comoUsuario(ana, (db) => db.query("update public.pendencias set status = 'resolvida' where id = $1", [id]));
    expect(r.affectedRows).toBe(0);
  });

  it("quem resolveu não pode ser forjado", async () => {
    const { rows } = await solicitar(ana);
    await b.comoUsuario(admin, (db) =>
      db.query("update public.pendencias set status = 'recusada', resolvida_por = $1 where id = $2", [lola, rows[0].id]),
    );
    const { rows: r } = await b.db.query<{ resolvida_por: string }>("select resolvida_por from public.pendencias");
    expect(r[0].resolvida_por).toBe(admin);
  });
});
