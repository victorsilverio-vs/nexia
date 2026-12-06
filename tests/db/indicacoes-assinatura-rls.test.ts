import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("desconto por indicação", () => {
  let b: Banco;
  let lola: string; // equipe
  let ana: string; // membro que indica
  let bruno: string; // membro indicado
  let paulo: string; // parceiro indicado
  let rui: string; // parceiro por permuta

  beforeEach(async () => {
    b = await criarBanco();
    await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    paulo = await b.criarUsuario("paulo@exemplo.com");
    rui = await b.criarUsuario("rui@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id in ($1, $2)", [paulo, rui]);
    await b.db.query("update public.perfis set nome = 'Bruno Souza' where id = $1", [bruno]);
  });

  const assinar = (quem: string, origem = "Mensal", status = "ativa") =>
    b.db.query(
      "insert into public.assinaturas (membro_id, asaas_cliente_id, ciclo, origem, status) values ($1, $2, 'mensal', $3, $4::public.status_assinatura)",
      [quem, `cus_${quem.slice(0, 8)}`, origem, status],
    );
  const indicar = (quem: string, indicado: string, indicador: string) =>
    b.comoUsuario(quem, (db) =>
      db.query("insert into public.indicacoes_assinatura (indicado_id, indicador_id) values ($1, $2)", [indicado, indicador]),
    );
  const amigos = async () =>
    (await b.comoServico((db) => db.query<{ membro_id: string; amigos: number }>("select * from public.amigos_pagando()"))).rows;

  it("link pessoal: só membro e parceiro têm, um código por pessoa", async () => {
    const um = await b.comoUsuario(ana, (db) => db.query<{ c: string }>("select public.meu_codigo_indicacao() as c"));
    const dois = await b.comoUsuario(ana, (db) => db.query<{ c: string }>("select public.meu_codigo_indicacao() as c"));
    expect(um.rows[0].c).toMatch(/^[a-z0-9]{8}$/);
    expect(dois.rows[0].c).toBe(um.rows[0].c);
    await expect(b.comoUsuario(lola, (db) => db.query("select public.meu_codigo_indicacao()"))).rejects.toThrow(/Só membros/);
    // Ninguém lê o código dos outros nem cria código na mão.
    expect((await b.comoUsuario(bruno, (db) => db.query("select * from public.codigos_indicacao"))).rows).toHaveLength(0);
    await expect(
      b.comoUsuario(bruno, (db) =>
        db.query("insert into public.codigos_indicacao (perfil_id, codigo) values ($1, 'abcdefgh')", [bruno]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("só equipe/admin registram; membro não forja a própria indicação", async () => {
    await expect(indicar(ana, bruno, ana)).rejects.toThrow(/row-level security/);
    await indicar(lola, bruno, ana);
    const { rows } = await b.db.query<{ origem: string; registrado_por: string }>(
      "select origem, registrado_por from public.indicacoes_assinatura",
    );
    expect(rows[0]).toEqual({ origem: "equipe", registrado_por: lola });
    // Quem indicou vê as suas; o indicado não vê a linha.
    expect((await b.comoUsuario(ana, (db) => db.query("select * from public.indicacoes_assinatura"))).rows).toHaveLength(1);
    expect((await b.comoUsuario(bruno, (db) => db.query("select * from public.indicacoes_assinatura"))).rows).toHaveLength(0);
    // Uma indicação por pessoa; ninguém indica a si mesmo; equipe não entra no programa.
    await expect(indicar(lola, bruno, paulo)).rejects.toThrow(/duplicate key/);
    await expect(indicar(lola, ana, ana)).rejects.toThrow(/check constraint/);
    await expect(indicar(lola, lola, ana)).rejects.toThrow(/membros e parceiros/);
    // Membro não apaga.
    await b.comoUsuario(ana, (db) => db.query("delete from public.indicacoes_assinatura"));
    expect((await b.db.query("select 1 from public.indicacoes_assinatura")).rows).toHaveLength(1);
  });

  it("conta quem paga em dia; parceiro só aprovado; permuta não", async () => {
    await indicar(lola, bruno, ana);
    await indicar(lola, paulo, ana);
    await indicar(lola, rui, ana);
    expect(await amigos()).toEqual([{ membro_id: ana, amigos: 0 }]);

    await assinar(bruno);
    await assinar(paulo);
    await assinar(rui, "Parceiro permuta");
    await b.db.query(
      "insert into public.parceiros (perfil_id, nome_publico, visivel) values ($1, 'Paulo', false), ($2, 'Rui', true)",
      [paulo, rui],
    );
    expect(await amigos()).toEqual([{ membro_id: ana, amigos: 1 }]);
    await b.db.query("update public.parceiros set visivel = true where perfil_id = $1", [paulo]);
    expect(await amigos()).toEqual([{ membro_id: ana, amigos: 2 }]);
    await b.db.query("update public.assinaturas set status = 'atrasada' where membro_id = $1", [bruno]);
    expect(await amigos()).toEqual([{ membro_id: ana, amigos: 1 }]);

    // A tela de quem indica: primeiro nome e situação, sem e-mail.
    const minhas = await b.comoUsuario(ana, (db) =>
      db.query<{ nome: string; parceiro: boolean; contando: boolean }>(
        "select nome, parceiro, contando from public.minhas_indicacoes()",
      ),
    );
    expect(minhas.rows).toEqual([
      { nome: "Bruno", parceiro: false, contando: false },
      { nome: expect.any(String), parceiro: true, contando: true },
      { nome: expect.any(String), parceiro: true, contando: false },
    ]);
    const meu = await b.comoUsuario(ana, (db) =>
      db.query<{ amigos: number }>("select amigos from public.meu_desconto_indicacao()"),
    );
    expect(meu.rows[0].amigos).toBe(1);
    // Contagem da rotina é só do servidor.
    await expect(b.comoUsuario(ana, (db) => db.query("select * from public.amigos_pagando()"))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("e-mails do link ficam só com o servidor", async () => {
    await expect(
      b.comoUsuario(ana, (db) =>
        db.query("insert into public.indicacoes_pendentes (email, indicador_id) values ('x@y.com', $1)", [ana]),
      ),
    ).rejects.toThrow(/permission denied/);
    await b.comoServico((db) =>
      db.query("insert into public.indicacoes_pendentes (email, nome, indicador_id) values ('clara@amiga.com', 'Clara', $1)", [
        ana,
      ]),
    );
    await expect(b.comoUsuario(ana, (db) => db.query("select * from public.indicacoes_pendentes"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      b.comoServico((db) =>
        db.query("insert into public.indicacoes_pendentes (email, indicador_id) values ('Maiúscula@Y.com', $1)", [ana]),
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("membro não mexe no próprio desconto", async () => {
    await assinar(ana);
    await expect(
      b.comoUsuario(ana, (db) => db.query("update public.assinaturas set desconto_amigo_restante = 3, valor_mensal = 0")),
    ).rejects.toThrow(/permission denied/);
    const { rows } = await b.db.query<{ r: number; v: string | null }>(
      "select desconto_amigo_restante as r, valor_mensal as v from public.assinaturas",
    );
    expect(rows[0]).toEqual({ r: 0, v: null });
  });
});
