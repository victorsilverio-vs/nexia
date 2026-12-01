import { describe, expect, it } from "vitest";
import { criarBanco } from "./banco-de-teste";

describe("assinaturas e avisos de pagamento", () => {
  it("só o servidor escreve; equipe lê; membro e visitante não veem nada", async () => {
    const b = await criarBanco();
    const membro = await b.criarUsuario("ana@exemplo.com");
    const equipe = await b.criarUsuario("lola@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [equipe]);

    await b.comoServico(async (db) => {
      await db.query(
        `insert into public.assinaturas (membro_id, asaas_cliente_id, ciclo, origem, valor_total, parcelas, vence_em)
         values ($1, 'cus_1', 'lancamento_3m', 'Lançamento 50%', 745.50, 3, now() + interval '3 months')`,
        [membro],
      );
      await db.query(
        `insert into public.pagamentos_eventos (evento_id, tipo, cliente_id, membro_id, resultado)
         values ('evt_1', 'PAYMENT_CONFIRMED', 'cus_1', $1, 'membro criado')`,
        [membro],
      );
    });

    expect((await b.comoUsuario(equipe, (db) => db.query("select * from public.assinaturas"))).rows).toHaveLength(1);
    expect((await b.comoUsuario(equipe, (db) => db.query("select * from public.pagamentos_eventos"))).rows).toHaveLength(1);
    expect((await b.comoUsuario(membro, (db) => db.query("select * from public.assinaturas"))).rows).toHaveLength(0);
    expect((await b.comoUsuario(membro, (db) => db.query("select * from public.pagamentos_eventos"))).rows).toHaveLength(0);

    await expect(
      b.comoUsuario(equipe, (db) => db.query("update public.assinaturas set status = 'cancelada'")),
    ).rejects.toThrow(/permission denied/);
    await expect(b.comoAnonimo((db) => db.query("select * from public.assinaturas"))).rejects.toThrow(/permission denied/);
  });

  it("o mesmo evento do Asaas não é registrado duas vezes", async () => {
    const b = await criarBanco();
    await b.comoServico((db) =>
      db.query("insert into public.pagamentos_eventos (evento_id, tipo) values ('evt_9', 'PAYMENT_RECEIVED')"),
    );
    const r = await b.comoServico((db) =>
      db.query(
        "insert into public.pagamentos_eventos (evento_id, tipo) values ('evt_9', 'PAYMENT_RECEIVED') on conflict (evento_id) do nothing returning id",
      ),
    );
    expect(r.rows).toHaveLength(0);
  });

  it("um cliente do Asaas tem uma assinatura só", async () => {
    const b = await criarBanco();
    const membro = await b.criarUsuario("ana@exemplo.com");
    const inserir = () =>
      b.comoServico((db) =>
        db.query(
          "insert into public.assinaturas (membro_id, asaas_cliente_id, ciclo, origem) values ($1, 'cus_1', 'mensal', 'Mensal')",
          [membro],
        ),
      );
    await inserir();
    await expect(inserir()).rejects.toThrow(/duplicate key/);
  });
});
