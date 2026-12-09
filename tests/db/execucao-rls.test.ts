import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("execução do plano de ação", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let ana: string;
  let bruno: string;

  const CONTEUDO = JSON.stringify({
    planoAcao: [
      { id: "item-a", etapa: 1, acao: "Mapear 10 terrenos", responsavel: "Membro", prazo: "30 dias" },
      { id: "item-b", etapa: 2, acao: "Pesquisa de mercado", responsavel: "Membro", prazo: "60 dias" },
    ],
  });

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.comoServico(async (db) => {
      const { rows } = await db.query<{ id: string }>("insert into public.planejamentos (membro_id) values ($1) returning id", [
        ana,
      ]);
      await db.query(
        "insert into public.planejamentos_versoes (planejamento_id, membro_id, versao, conteudo, premissas) values ($1, $2, 1, $3, '{}')",
        [rows[0].id, ana, CONTEUDO],
      );
    });
  });

  const marcar = (quem: string, item: string, concluido = true) =>
    b.comoUsuario(quem, (db) => db.query<{ s: string }>("select public.marcar_item($1, $2) as s", [item, concluido]));
  const revisar = (quem: string, decisao: string, comentario: string | null = null, item = "item-a") =>
    b.comoUsuario(quem, (db) =>
      db.query<{ s: string }>("select public.revisar_item($1, $2, $3, $4) as s", [ana, item, decisao, comentario]),
    );
  const status = async (item = "item-a") =>
    (
      await b.comoServico((db) =>
        db.query<{ status: string }>("select status from public.execucao_itens where membro_id = $1 and item_id = $2", [
          ana,
          item,
        ]),
      )
    ).rows[0]?.status;

  it("membro marca e desfaz itens do próprio plano; não mexe direto na tabela", async () => {
    expect((await marcar(ana, "item-a")).rows[0].s).toBe("feito_membro");
    expect((await marcar(ana, "item-a", false)).rows[0].s).toBe("a_fazer");
    await expect(marcar(ana, "item-inexistente")).rejects.toThrow(/não encontrado/);
    await expect(marcar(bruno, "item-a")).rejects.toThrow(/não encontrado/);
    const direto = await b.comoUsuario(ana, (db) =>
      db
        .query("insert into public.execucao_itens (membro_id, item_id, status) values ($1, 'item-b', 'confirmado')", [ana])
        .catch((e) => e),
    );
    expect(String(direto)).toMatch(/permission denied/);
  });

  it("equipe confirma ou devolve com comentário; membro não revisa", async () => {
    await marcar(ana, "item-a");
    await expect(revisar(ana, "confirmado")).rejects.toThrow(/só a equipe/);
    await expect(revisar(lola, "devolvido")).rejects.toThrow(/explique/);
    await revisar(lola, "devolvido", "Falta a planilha dos terrenos.");
    expect(await status()).toBe("devolvido");
    await marcar(ana, "item-a");
    await revisar(lola, "confirmado");
    expect(await status()).toBe("confirmado");
    // Confirmado trava para o membro.
    await expect(marcar(ana, "item-a", false)).rejects.toThrow(/desfazer/);
    await expect(marcar(ana, "item-a")).rejects.toThrow(/confirmado/);
    // Só itens marcados pelo membro podem ser revisados; reabrir só o confirmado.
    await expect(revisar(admin, "confirmado", null, "item-b")).rejects.toThrow(/marcado como feito/);
    await revisar(admin, "reabrir", "Vamos revisar no board.");
    expect(await status()).toBe("feito_membro");
  });

  it("cada um só lê a própria execução; equipe lê tudo", async () => {
    await marcar(ana, "item-a");
    expect((await b.comoUsuario(bruno, (db) => db.query("select * from public.execucao_itens"))).rows).toHaveLength(0);
    expect((await b.comoUsuario(ana, (db) => db.query("select * from public.execucao_itens"))).rows).toHaveLength(1);
    expect((await b.comoUsuario(lola, (db) => db.query("select * from public.execucao_itens"))).rows).toHaveLength(1);
  });

  it("evidências: só na própria pasta, em item publicado, e travam após a confirmação", async () => {
    const anexar = (quem: string, membro: string, caminho: string | null, url: string | null = null, item = "item-a") =>
      b.comoUsuario(quem, (db) =>
        db.query(
          "insert into public.evidencias (membro_id, item_id, autor_id, nome, arquivo_path, url) values ($1, $2, $3, 'x', $4, $5)",
          [membro, item, quem, caminho, url],
        ),
      );
    await anexar(ana, ana, `${ana}/item-a/planilha.pdf`);
    await anexar(ana, ana, null, "https://drive.google.com/abc");
    await expect(anexar(ana, ana, `${bruno}/x.pdf`)).rejects.toThrow(/row-level security/);
    await expect(anexar(ana, ana, null, "javascript:alert(1)")).rejects.toThrow(/check constraint/);
    await expect(anexar(ana, ana, null, "https://x.com", "item-z")).rejects.toThrow(/row-level security/);
    await expect(anexar(bruno, ana, null, "https://x.com")).rejects.toThrow(/row-level security/);
    expect((await b.comoUsuario(bruno, (db) => db.query("select * from public.evidencias"))).rows).toHaveLength(0);
    expect((await b.comoUsuario(lola, (db) => db.query("select * from public.evidencias"))).rows).toHaveLength(2);

    await marcar(ana, "item-a");
    await revisar(lola, "confirmado");
    await expect(anexar(ana, ana, null, "https://x.com")).rejects.toThrow(/row-level security/);
    const apagou = await b.comoUsuario(ana, (db) => db.query("delete from public.evidencias returning id"));
    expect(apagou.rows).toHaveLength(0);
  });

  it("notas: membro anota; só o admin responde e marca discutida", async () => {
    const { rows } = await b.comoUsuario(ana, (db) =>
      db.query<{ id: string }>(
        "insert into public.notas (membro_id, item_id, autor_id, tipo, texto) values ($1, 'item-b', $1, 'duvida', 'Como faço a pesquisa?') returning id",
        [ana],
      ),
    );
    const nota = rows[0].id;
    await expect(
      b.comoUsuario(bruno, (db) =>
        db.query(
          "insert into public.notas (membro_id, item_id, autor_id, tipo, texto) values ($1, 'item-b', $2, 'duvida', 'x')",
          [ana, bruno],
        ),
      ),
    ).rejects.toThrow(/row-level security/);

    const pelaAna = await b.comoUsuario(ana, (db) =>
      db.query("update public.notas set resposta = 'eu mesma' where id = $1 returning id", [nota]),
    );
    expect(pelaAna.rows).toHaveLength(0);
    const pelaLola = await b.comoUsuario(lola, (db) =>
      db.query("update public.notas set resposta = 'x' where id = $1 returning id", [nota]),
    );
    expect(pelaLola.rows).toHaveLength(0);
    const textoPeloAdmin = await b.comoUsuario(admin, (db) =>
      db.query("update public.notas set texto = 'x' where id = $1", [nota]).catch((e) => e),
    );
    expect(String(textoPeloAdmin)).toMatch(/permission denied/);

    await b.comoUsuario(admin, (db) =>
      db.query("update public.notas set resposta = 'Use o modelo da aula 3.', discutida_em = now() where id = $1", [nota]),
    );
    const r = await b.comoUsuario(ana, (db) =>
      db.query<{ resposta: string; respondido_por: string }>("select resposta, respondido_por from public.notas"),
    );
    expect(r.rows[0]).toEqual({ resposta: "Use o modelo da aula 3.", respondido_por: admin });
    // Respondida, a membro não apaga mais.
    expect((await b.comoUsuario(ana, (db) => db.query("delete from public.notas returning id"))).rows).toHaveLength(0);
  });

  it("anexos no storage: pasta própria; equipe lê", async () => {
    await b.comoUsuario(ana, (db) =>
      db.query("insert into storage.objects (bucket_id, name) values ('evidencias', $1)", [`${ana}/item-a/a.pdf`]),
    );
    await expect(
      b.comoUsuario(bruno, (db) =>
        db.query("insert into storage.objects (bucket_id, name) values ('evidencias', $1)", [`${ana}/item-a/b.pdf`]),
      ),
    ).rejects.toThrow(/row-level security/);
    expect(
      (await b.comoUsuario(bruno, (db) => db.query("select * from storage.objects where bucket_id = 'evidencias'"))).rows,
    ).toHaveLength(0);
    expect(
      (await b.comoUsuario(lola, (db) => db.query("select * from storage.objects where bucket_id = 'evidencias'"))).rows,
    ).toHaveLength(1);
  });
});
