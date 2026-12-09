import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("termo de adesão: dados, aceites e códigos", () => {
  let b: Banco;
  let membroA: string;
  let membroB: string;
  let equipe: string;

  beforeEach(async () => {
    b = await criarBanco();
    membroA = await b.criarUsuario("a@exemplo.com");
    membroB = await b.criarUsuario("b@exemplo.com");
    equipe = await b.criarUsuario("e@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [equipe]);
  });

  const inserirDados = (quem: string, perfil: string, extra = "") =>
    b.comoUsuario(quem, (db) =>
      db.query(
        `insert into public.dados_contratuais (perfil_id, nome, documento, endereco${extra ? ", condicao_promocional" : ""})
         values ($1, 'Ana', '52998224725', 'Rua A, 10'${extra ? ", $2" : ""})`,
        extra ? [perfil, extra] : [perfil],
      ),
    );

  it("membro grava e lê só os próprios dados contratuais", async () => {
    await inserirDados(membroA, membroA);
    await expect(inserirDados(membroA, membroB)).rejects.toThrow(/row-level security/);
    const { rows } = await b.comoUsuario(membroB, (db) => db.query("select * from public.dados_contratuais"));
    expect(rows).toHaveLength(0);
  });

  it("condição promocional só equipe ou admin define", async () => {
    await expect(inserirDados(membroA, membroA, "50% para sempre")).rejects.toThrow(/condição promocional/);
    await inserirDados(membroA, membroA);
    await expect(
      b.comoUsuario(membroA, (db) =>
        db.query("update public.dados_contratuais set condicao_promocional = 'grátis' where perfil_id = $1", [membroA]),
      ),
    ).rejects.toThrow(/condição promocional/);
    await b.comoUsuario(equipe, (db) =>
      db.query("update public.dados_contratuais set condicao_promocional = 'Fundador: R$ 497 por 4 meses' where perfil_id = $1", [
        membroA,
      ]),
    );
    const { rows } = await b.db.query<{ condicao_promocional: string }>(
      "select condicao_promocional from public.dados_contratuais",
    );
    expect(rows[0].condicao_promocional).toMatch(/Fundador/);
  });

  it("aceite: só o servidor grava, ninguém altera nem apaga", async () => {
    const inserir = (quem: "servico" | string) => {
      const sql = `insert into public.aceites_termo (perfil_id, termo, versao, hash_conteudo, conteudo, dados_parte, escolhas, email_confirmado)
                   values ($1, 'adesao_membro', 'v1', 'abc', 'texto', '{}', '{}', 'a@exemplo.com')`;
      return quem === "servico"
        ? b.comoServico((db) => db.query(sql, [membroA]))
        : b.comoUsuario(quem, (db) => db.query(sql, [membroA]));
    };
    await expect(inserir(membroA)).rejects.toThrow(/permission denied/);
    await inserir("servico");

    const doMembro = await b.comoUsuario(membroA, (db) => db.query("select * from public.aceites_termo"));
    expect(doMembro.rows).toHaveLength(1);
    expect((await b.comoUsuario(membroB, (db) => db.query("select * from public.aceites_termo"))).rows).toHaveLength(0);
    expect((await b.comoUsuario(equipe, (db) => db.query("select * from public.aceites_termo"))).rows).toHaveLength(1);

    await expect(b.comoServico((db) => db.query("update public.aceites_termo set conteudo = 'outro'"))).rejects.toThrow(
      /não podem ser alterados/,
    );
    await expect(b.comoServico((db) => db.query("delete from public.aceites_termo"))).rejects.toThrow(
      /permission denied|não podem/,
    );
  });

  it("conta excluída mantém a prova do aceite", async () => {
    await b.comoServico((db) =>
      db.query(
        `insert into public.aceites_termo (perfil_id, termo, versao, hash_conteudo, conteudo, dados_parte, escolhas, email_confirmado)
         values ($1, 'adesao_membro', 'v1', 'abc', 'texto', '{}', '{}', 'a@exemplo.com')`,
        [membroA],
      ),
    );
    await b.db.query("delete from auth.users where id = $1", [membroA]);
    const { rows } = await b.db.query<{ perfil_id: string | null; conteudo: string }>(
      "select perfil_id, conteudo from public.aceites_termo",
    );
    expect(rows).toEqual([{ perfil_id: null, conteudo: "texto" }]);
  });

  it("códigos de confirmação: invisíveis para usuários", async () => {
    await b.comoServico((db) =>
      db.query(
        "insert into public.codigos_confirmacao (perfil_id, finalidade, codigo_hash, expira_em) values ($1, 'aceite', 'h', now() + interval '15 minutes')",
        [membroA],
      ),
    );
    await expect(b.comoUsuario(membroA, (db) => db.query("select * from public.codigos_confirmacao"))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("consentimento com opção do Maps e de gravação", async () => {
    await b.comoUsuario(membroA, async (db) => {
      await db.query("insert into public.consentimentos (tipo, aceito, opcao) values ('mapa', true, 'anonimo')");
      await db.query("insert into public.consentimentos (tipo, aceito) values ('gravacao', true)");
    });
    await expect(
      b.comoUsuario(membroA, (db) =>
        db.query("insert into public.consentimentos (tipo, aceito, opcao) values ('mapa', true, 'outdoor')"),
      ),
    ).rejects.toThrow(/check/);
  });
});
