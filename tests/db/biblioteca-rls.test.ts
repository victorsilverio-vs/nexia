import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("Biblioteca de modelos", () => {
  let b: Banco;
  let admin: string;
  let lola: string; // equipe
  let ana: string; // membro na etapa 3
  let bia: string; // membro sem empreendimento (etapa 1)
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
    const { rows } = await b.db.query<{ id: string }>(
      "insert into public.empreendimentos (nome, etapa_atual) values ('Ed. Ana', 3), ('Ed. Ana 2', 1) returning id",
    );
    for (const e of rows)
      await b.db.query("insert into public.participacoes (membro_id, empreendimento_id) values ($1, $2)", [ana, e.id]);
  });

  const criar = (quem: string, titulo: string, etapa: number, publicado = true) =>
    b.comoUsuario(quem, (db) =>
      db.query(
        "insert into public.biblioteca_modelos (titulo, etapa_minima, arquivo, nome_arquivo, publicado) values ($1, $2, $3, 'x.docx', $4)",
        [titulo, etapa, `modelos/${titulo}.docx`, publicado],
      ),
    );
  const titulos = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db
        .query<{ titulo: string }>("select titulo from public.biblioteca_modelos order by titulo")
        .then((r) => r.rows.map((x) => x.titulo)),
    );
  const arquivos = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db
        .query<{ name: string }>("select name from storage.objects where bucket_id = 'biblioteca' order by name")
        .then((r) => r.rows.map((x) => x.name)),
    );

  it("só o admin cria, altera e apaga modelos e arquivos", async () => {
    await criar(admin, "Permuta", 1);
    await expect(criar(lola, "Outro", 1)).rejects.toThrow(/row-level security/);
    await expect(criar(ana, "Outro", 1)).rejects.toThrow(/row-level security/);
    const alterados = await b.comoUsuario(lola, (db) =>
      db.query("update public.biblioteca_modelos set titulo = 'Mudado' returning id"),
    );
    expect(alterados.rows).toHaveLength(0);
    await expect(
      b.comoUsuario(ana, (db) =>
        db.query("insert into storage.objects (bucket_id, name) values ('biblioteca', 'modelos/a.pdf')"),
      ),
    ).rejects.toThrow(/row-level security/);
    await b.comoUsuario(admin, (db) =>
      db.query("insert into storage.objects (bucket_id, name) values ('biblioteca', 'modelos/a.pdf')"),
    );
    const apagados = await b.comoUsuario(ana, (db) => db.query("delete from public.biblioteca_modelos returning id"));
    expect(apagados.rows).toHaveLength(0);
  });

  it("membro vê os publicados até a etapa mais avançada dos seus empreendimentos; parceiro não vê", async () => {
    await criar(admin, "Etapa 1", 1);
    await criar(admin, "Etapa 3", 3);
    await criar(admin, "Etapa 5", 5);
    await criar(admin, "Rascunho", 1, false);
    expect(await titulos(ana)).toEqual(["Etapa 1", "Etapa 3"]);
    expect(await titulos(bia)).toEqual(["Etapa 1"]);
    expect(await titulos(paulo)).toEqual([]);
    expect(await titulos(lola)).toEqual(["Etapa 1", "Etapa 3", "Etapa 5", "Rascunho"]);
  });

  it("o membro só lê o arquivo do modelo que vê", async () => {
    await criar(admin, "Etapa1", 1);
    await criar(admin, "Etapa5", 5);
    await criar(admin, "Rascunho", 1, false);
    for (const n of ["Etapa1", "Etapa5", "Rascunho", "solto"])
      await b.comoUsuario(admin, (db) =>
        db.query("insert into storage.objects (bucket_id, name) values ('biblioteca', $1)", [`modelos/${n}.docx`]),
      );
    expect(await arquivos(bia)).toEqual(["modelos/Etapa1.docx"]);
    expect(await arquivos(paulo)).toEqual([]);
    expect(await arquivos(lola)).toHaveLength(4);
  });
});
