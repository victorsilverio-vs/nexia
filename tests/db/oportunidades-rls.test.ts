import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("Oportunidades", () => {
  let b: Banco;
  let admin: string;
  let lola: string; // equipe
  let ana: string; // membro, autora
  let bia: string; // membro
  let paulo: string; // parceiro

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bia = await b.criarUsuario("bia@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
  });

  const criar = (quem: string, titulo = "Terreno no Setor Bueno") =>
    b
      .comoUsuario(quem, (db) =>
        db.query<{ id: string; status: string }>(
          `insert into public.oportunidades (autor_id, tipo, titulo, resumo, uf, cidade, bairro, dados)
           values ($1, 'terreno', $2, 'Terreno de esquina com opção de permuta assinada.', 'GO', 'Goiânia', 'Setor Bueno', '{}')
           returning id, status`,
          [quem, titulo],
        ),
      )
      .then((r) => r.rows[0]);
  const ver = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string }>("select id from public.oportunidades").then((r) => r.rows.map((x) => x.id)),
    );
  const aprovar = (id: string, preferenciaHoras: number) =>
    b.comoUsuario(admin, (db) =>
      db.query(
        `update public.oportunidades set status = 'publicada',
           preferencia_ate = now() + make_interval(hours => $2), expira_em = now() + interval '90 days' where id = $1 returning id`,
        [id, preferenciaHoras],
      ),
    );
  const interessar = (quem: string, id: string) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string }>(
        "insert into public.oportunidades_interesses (oportunidade_id, interessado_id, mensagem) values ($1, $2, 'Tenho interesse em conversar.') returning id",
        [id, quem],
      ),
    );

  it("membro e parceiro publicam até 3 ativas; equipe não publica; nasce em análise", async () => {
    const o = await criar(ana);
    expect(o.status).toBe("em_analise");
    await criar(ana, "Segundo terreno");
    await criar(ana, "Terceiro terreno");
    await expect(criar(ana, "Quarto terreno")).rejects.toThrow(/Limite de 3/);
    await criar(paulo);
    await expect(criar(lola)).rejects.toThrow(/row-level security/);
    // Encerrar libera a vaga.
    await b.comoUsuario(ana, (db) => db.query("update public.oportunidades set status = 'encerrada' where id = $1", [o.id]));
    await criar(ana, "Quarto terreno");
  });

  it("em análise e na preferência da VS só autor e equipe/admin veem; depois abre para membros e parceiros", async () => {
    const { id } = await criar(ana);
    expect(await ver(bia)).toEqual([]);
    expect(await ver(lola)).toEqual([id]);
    await aprovar(id, 72);
    expect(await ver(bia)).toEqual([]);
    expect(await ver(paulo)).toEqual([]);
    expect(await ver(admin)).toEqual([id]);
    await b.db.query("update public.oportunidades set preferencia_ate = now() - interval '1 minute' where id = $1", [id]);
    expect(await ver(bia)).toEqual([id]);
    expect(await ver(paulo)).toEqual([id]);
    await b.db.query("update public.oportunidades set expira_em = now() - interval '1 minute' where id = $1", [id]);
    expect(await ver(bia)).toEqual([]);
  });

  it("só o admin aprova; o admin não mexe no conteúdo; o autor não muda a publicada", async () => {
    const { id } = await criar(ana);
    const r = await b.comoUsuario(bia, (db) =>
      db.query("update public.oportunidades set status = 'publicada' where id = $1 returning id", [id]),
    );
    expect(r.rows).toHaveLength(0);
    await expect(
      b.comoUsuario(admin, (db) => db.query("update public.oportunidades set titulo = 'Outro' where id = $1", [id])),
    ).rejects.toThrow(/conteúdo da oportunidade é do autor/);
    await aprovar(id, 0);
    await expect(
      b.comoUsuario(ana, (db) => db.query("update public.oportunidades set titulo = 'Outro título' where id = $1", [id])),
    ).rejects.toThrow(/publicada não muda/);
    // O autor tentando se aprovar a partir do ajuste volta para análise.
    const { id: id2 } = await criar(ana, "Outro terreno");
    await b.comoUsuario(admin, (db) =>
      db.query("update public.oportunidades set status = 'pedido_ajuste', nota_admin = 'Falta a área' where id = $1", [id2]),
    );
    await b.comoUsuario(ana, (db) =>
      db.query("update public.oportunidades set status = 'publicada', titulo = 'Outro terreno ajustado' where id = $1", [id2]),
    );
    const { rows } = await b.db.query("select status, nota_admin from public.oportunidades where id = $1", [id2]);
    expect(rows[0]).toEqual({ status: "em_analise", nota_admin: "Falta a área" });
  });

  it("endereço e anexos só para o autor, equipe/admin e quem teve o interesse aceito", async () => {
    const { id } = await criar(ana);
    await b.comoUsuario(ana, (db) =>
      db.query("insert into public.oportunidades_privado (oportunidade_id, endereco) values ($1, 'Rua 1, 100')", [id]),
    );
    await expect(
      b.comoUsuario(bia, (db) =>
        db.query("insert into storage.objects (bucket_id, name) values ('oportunidades', $1)", [`${id}/matricula.pdf`]),
      ),
    ).rejects.toThrow(/row-level security/);
    await b.comoUsuario(ana, (db) =>
      db.query("insert into storage.objects (bucket_id, name) values ('oportunidades', $1)", [`${id}/matricula.pdf`]),
    );
    await aprovar(id, 0);
    const endereco = (quem: string) =>
      b.comoUsuario(quem, (db) => db.query("select endereco from public.oportunidades_privado").then((r) => r.rows.length));
    const anexos = (quem: string) =>
      b.comoUsuario(quem, (db) =>
        db.query("select name from storage.objects where bucket_id = 'oportunidades'").then((r) => r.rows.length),
      );
    expect(await endereco(bia)).toBe(0);
    expect(await anexos(bia)).toBe(0);
    expect(await endereco(lola)).toBe(1);
    const { rows } = await interessar(bia, id);
    expect(await endereco(bia)).toBe(0);
    // Só a autora responde.
    const r = await b.comoUsuario(paulo, (db) =>
      db.query("update public.oportunidades_interesses set status = 'aceito' where id = $1 returning id", [rows[0].id]),
    );
    expect(r.rows).toHaveLength(0);
    await b.comoUsuario(ana, (db) =>
      db.query("update public.oportunidades_interesses set status = 'aceito' where id = $1", [rows[0].id]),
    );
    expect(await endereco(bia)).toBe(1);
    expect(await anexos(bia)).toBe(1);
    expect(await endereco(paulo)).toBe(0);
    // Publicada, o autor não muda mais os dados privados.
    const alterado = await b.comoUsuario(ana, (db) =>
      db.query("update public.oportunidades_privado set endereco = 'Outra' returning oportunidade_id"),
    );
    expect(alterado.rows).toHaveLength(0);
  });

  it("interesse: só com a oportunidade na vitrine (o admin já na preferência); nunca no próprio; um por pessoa", async () => {
    const { id } = await criar(ana);
    await expect(interessar(bia, id)).rejects.toThrow(/row-level security/);
    await aprovar(id, 72);
    await expect(interessar(bia, id)).rejects.toThrow(/row-level security/);
    await interessar(admin, id);
    await b.db.query("update public.oportunidades set preferencia_ate = now() where id = $1", [id]);
    await interessar(bia, id);
    await expect(interessar(bia, id)).rejects.toThrow(/duplicate|unique/);
    await expect(interessar(ana, id)).rejects.toThrow(/row-level security/);
    // Quem se interessou continua vendo a oportunidade depois que ela sai da vitrine; os demais não.
    await interessar(paulo, id);
    await b.db.query("update public.oportunidades set expira_em = now() - interval '1 minute' where id = $1", [id]);
    expect(await ver(bia)).toEqual([id]);
    const lista = await b.comoUsuario(bia, (db) => db.query("select interessado_id from public.oportunidades_interesses"));
    expect(lista.rows).toEqual([{ interessado_id: bia }]);
  });
});
