import { describe, expect, it } from "vitest";
import { criarBanco } from "./banco-de-teste";

/**
 * O que o servidor faz com a chave secreta (service_role). Em projetos Supabase novos
 * nada disso funciona sem GRANT explícito — foi o que quebrou o cadastro em produção.
 */
describe("servidor com a chave secreta", () => {
  it("grava plano e dados do convite no perfil", async () => {
    const b = await criarBanco();
    const admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    const membro = await b.criarUsuario("ana@exemplo.com");
    await b.comoServico((db) =>
      db.query("update public.perfis set plano_assinatura = 'advisor', convidado_em = now(), convidado_por = $1 where id = $2", [
        admin,
        membro,
      ]),
    );
    const { rows } = await b.db.query<{ plano_assinatura: string; convidado_por: string }>(
      "select plano_assinatura, convidado_por from public.perfis where id = $1",
      [membro],
    );
    expect(rows[0]).toEqual({ plano_assinatura: "advisor", convidado_por: admin });
  });

  it("registra notificação e lê perfis, dossiês e consentimentos", async () => {
    const b = await criarBanco();
    const membro = await b.criarUsuario("ana@exemplo.com");
    await b.comoServico(async (db) => {
      await db.query("insert into public.notificacoes (destinatario_id, gatilho, enviada_em) values ($1, 'convite', now())", [
        membro,
      ]);
      await db.query("select * from public.perfis");
      await db.query("select * from public.dossies");
      await db.query("select * from public.consentimentos");
      await db.query("select * from public.notificacoes");
    });
    const { rows } = await b.db.query("select * from public.notificacoes");
    expect(rows).toHaveLength(1);
  });

  it("visitante sem login continua sem acesso a nenhuma tabela", async () => {
    const b = await criarBanco();
    for (const tabela of ["perfis", "dossies", "consentimentos", "notificacoes"]) {
      await expect(b.comoAnonimo((db) => db.query(`select * from public.${tabela}`))).rejects.toThrow(/permission denied/);
    }
  });
});
