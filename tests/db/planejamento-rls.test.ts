import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("planejamento estratégico", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let ana: string;
  let bruno: string;
  let plano: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    const { rows } = await b.comoServico((db) =>
      db.query<{ id: string }>(
        `insert into public.planejamentos (membro_id, conteudo, ia_status) values ($1, '{"missao":"rascunho da IA"}', 'pronto') returning id`,
        [ana],
      ),
    );
    plano = rows[0].id;
    await b.comoServico((db) =>
      db.query("insert into public.aprovacoes (objeto_tipo, objeto_id, sugestao_ia) values ('planejamento', $1, '{}')", [plano]),
    );
  });

  const publicar = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query(
        "insert into public.planejamentos_versoes (planejamento_id, membro_id, versao, conteudo, premissas) values ($1, $2, 1, '{\"missao\":\"aprovada\"}', '{}')",
        [plano, ana],
      ),
    );

  it("membro nunca vê o rascunho nem as aprovações", async () => {
    expect((await b.comoUsuario(ana, (db) => db.query("select * from public.planejamentos"))).rows).toHaveLength(0);
    expect((await b.comoUsuario(ana, (db) => db.query("select * from public.aprovacoes"))).rows).toHaveLength(0);
  });

  it("só o admin publica; o membro vê só a própria versão publicada", async () => {
    await expect(publicar(lola)).rejects.toThrow(/row-level security/);
    await expect(publicar(ana)).rejects.toThrow(/row-level security/);
    await publicar(admin);
    const daAna = await b.comoUsuario(ana, (db) =>
      db.query<{ conteudo: { missao: string } }>("select conteudo from public.planejamentos_versoes"),
    );
    expect(daAna.rows[0].conteudo.missao).toBe("aprovada");
    expect((await b.comoUsuario(bruno, (db) => db.query("select * from public.planejamentos_versoes"))).rows).toHaveLength(0);
  });

  it("versão publicada não muda depois", async () => {
    await publicar(admin);
    const r = await b.comoUsuario(admin, (db) =>
      db.query("update public.planejamentos_versoes set conteudo = '{}'").catch((e) => e),
    );
    expect(String(r)).toMatch(/permission denied/);
  });

  it("equipe lê o rascunho mas não edita; admin edita e fica registrado", async () => {
    expect((await b.comoUsuario(lola, (db) => db.query("select id from public.planejamentos"))).rows).toHaveLength(1);
    const r = await b.comoUsuario(lola, (db) =>
      db.query("update public.planejamentos set conteudo = '{}' where id = $1", [plano]),
    );
    expect(r.affectedRows).toBe(0);
    await b.comoUsuario(admin, (db) =>
      db.query(`update public.planejamentos set conteudo = '{"missao":"editada"}' where id = $1`, [plano]),
    );
    const { rows } = await b.db.query<{ atualizado_por: string }>("select atualizado_por from public.planejamentos");
    expect(rows[0].atualizado_por).toBe(admin);
  });

  it("orientações para a IA: só o admin", async () => {
    await b.comoUsuario(admin, (db) =>
      db.query("insert into public.configuracoes (chave, valor) values ('orientacoes_planejamento', 'x')"),
    );
    expect((await b.comoUsuario(lola, (db) => db.query("select * from public.configuracoes"))).rows).toHaveLength(0);
    await expect(
      b.comoUsuario(lola, (db) => db.query("insert into public.configuracoes (chave, valor) values ('y', 'z')")),
    ).rejects.toThrow(/row-level security/);
  });
});
