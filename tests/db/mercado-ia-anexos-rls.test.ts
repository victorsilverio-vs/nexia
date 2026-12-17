import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("estudo de mercado: arquivos e tarefas da IA", () => {
  let b: Banco;
  let admin: string;
  let ana: string; // membro do empreendimento
  let bruno: string; // membro de fora
  let estudo: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    const { rows } = await b.db.query<{ id: string }>(
      "insert into public.empreendimentos (nome, etapa_atual) values ('Edifício Ana', 1) returning id",
    );
    await b.db.query("insert into public.participacoes (membro_id, empreendimento_id) values ($1, $2)", [ana, rows[0].id]);
    const r = await b.db.query<{ id: string }>(
      "insert into public.estudos_mercado (empreendimento_id, nome, dados, criado_por) values ($1, 'M', '{}', $2) returning id",
      [rows[0].id, ana],
    );
    estudo = r.rows[0].id;
  });

  const acesso = async (quem: string, escrever: boolean) =>
    (
      await b.comoUsuario(quem, (db) =>
        db.query<{ ok: boolean }>("select public.estudo_mercado_acesso($1, $2) as ok", [estudo, escrever]),
      )
    ).rows[0].ok;
  const enviar = (quem: string, nome: string) =>
    b.comoUsuario(quem, (db) => db.query("insert into storage.objects (bucket_id, name) values ('mercado', $1)", [nome]));
  const arquivos = (quem: string) =>
    b.comoUsuario(quem, (db) => db.query<{ name: string }>("select name from storage.objects where bucket_id = 'mercado'"));
  const apagarArquivos = (quem: string) =>
    b.comoUsuario(quem, (db) => db.query("delete from storage.objects where bucket_id = 'mercado'"));
  const status = (s: string) => b.db.query(`update public.estudos_mercado set status = '${s}' where id = $1`, [estudo]);

  it("acesso: quem participa lê e escreve em elaboração; enviado só o admin altera; aprovado ninguém", async () => {
    expect(await acesso(ana, false)).toBe(true);
    expect(await acesso(ana, true)).toBe(true);
    expect(await acesso(bruno, false)).toBe(false);
    expect(await acesso(admin, true)).toBe(true);
    await status("enviado");
    expect(await acesso(ana, true)).toBe(false);
    expect(await acesso(ana, false)).toBe(true);
    expect(await acesso(admin, true)).toBe(true);
    await status("aprovado");
    expect(await acesso(admin, true)).toBe(false);
    expect(await acesso(admin, false)).toBe(true);
  });

  it("arquivos: só na pasta do estudo, por quem pode editar; quem é de fora nem vê", async () => {
    await enviar(ana, `${estudo}/a.pdf`);
    await expect(enviar(bruno, `${estudo}/b.pdf`)).rejects.toThrow(/row-level security/);
    await expect(enviar(ana, `00000000-0000-0000-0000-000000000000/c.pdf`)).rejects.toThrow(/row-level security/);
    expect((await arquivos(ana)).rows.map((r) => r.name)).toEqual([`${estudo}/a.pdf`]);
    expect((await arquivos(bruno)).rows).toHaveLength(0);
    expect((await arquivos(admin)).rows).toHaveLength(1);

    await status("enviado");
    await expect(enviar(ana, `${estudo}/d.pdf`)).rejects.toThrow(/row-level security/);
    await apagarArquivos(ana); // sem efeito: enviado, o membro não apaga
    expect((await arquivos(admin)).rows).toHaveLength(1);
    await status("devolvido");
    await apagarArquivos(ana);
    expect((await arquivos(admin)).rows).toHaveLength(0);
  });

  it("tarefas da IA: quem vê o estudo acompanha; ninguém grava pelo navegador", async () => {
    await b.comoServico((db) =>
      db.query("insert into public.tarefas_ia_mercado (estudo_id, tipo, criado_por) values ($1, 'buscar_concorrentes', $2)", [
        estudo,
        ana,
      ]),
    );
    const ver = (quem: string) =>
      b.comoUsuario(quem, (db) => db.query<{ status: string }>("select status from public.tarefas_ia_mercado"));
    expect((await ver(ana)).rows.map((r) => r.status)).toEqual(["rodando"]);
    expect((await ver(admin)).rows).toHaveLength(1);
    expect((await ver(bruno)).rows).toHaveLength(0);
    await expect(
      b.comoUsuario(ana, (db) =>
        db.query("insert into public.tarefas_ia_mercado (estudo_id, tipo, criado_por) values ($1, 'ler_estudo', $2)", [
          estudo,
          ana,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(b.comoUsuario(ana, (db) => db.query("update public.tarefas_ia_mercado set status = 'pronta'"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      b.comoServico((db) => db.query("insert into public.tarefas_ia_mercado (estudo_id, tipo) values ($1, 'outra')", [estudo])),
    ).rejects.toThrow(/check/);
    // A análise de mercado completa é um tipo aceito.
    await b.comoServico((db) =>
      db.query("insert into public.tarefas_ia_mercado (estudo_id, tipo) values ($1, 'analisar_mercado')", [estudo]),
    );
  });
});
