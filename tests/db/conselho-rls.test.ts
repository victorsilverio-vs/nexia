import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("pauta do Conselho da Cúpula", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let ana: string;
  let bruno: string;
  let carla: string;
  let emp: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    carla = await b.criarUsuario("carla@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set nome = 'Ana Souza' where id = $1", [ana]);
    await b.comoServico(async (db) => {
      const { rows } = await db.query<{ id: string }>(
        "insert into public.empreendimentos (nome, cidade, uf, etapa_atual) values ('Gleba Norte', 'Goiânia', 'GO', 2) returning id",
      );
      emp = rows[0].id;
      await db.query("insert into public.participacoes (membro_id, empreendimento_id, papel) values ($1, $2, 'titular')", [
        ana,
        emp,
      ]);
      await db.query("insert into public.membros_cupula (perfil_id) values ($1)", [bruno]);
    });
  });

  const pauta = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ nome: string; apresentado_por: string; resumo: string }>("select * from public.pauta_do_conselho()"),
    );
  const levar = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string }>(
        "insert into public.conselho_pauta (empreendimento_id, resumo) values ($1, 'Loteamento de 12 ha') returning id",
        [emp],
      ),
    );

  it("só o admin leva ao Conselho", async () => {
    await expect(levar(lola)).rejects.toThrow(/row-level security/);
    await expect(levar(bruno)).rejects.toThrow(/row-level security/);
    await levar(admin);
    await expect(levar(admin)).rejects.toThrow(/duplicate key/);
  });

  it("Cúpula lê a pauta pela função, sem acesso ao empreendimento; quem não é da Cúpula não vê", async () => {
    await levar(admin);
    const r = await pauta(bruno);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ nome: "Gleba Norte", apresentado_por: "Ana Souza", resumo: "Loteamento de 12 ha" });
    expect((await pauta(carla)).rows).toHaveLength(0);
    expect((await pauta(lola)).rows).toHaveLength(1);
    expect((await b.comoUsuario(bruno, (db) => db.query("select * from public.empreendimentos"))).rows).toHaveLength(0);
    expect((await b.comoUsuario(bruno, (db) => db.query("select * from public.conselho_pauta"))).rows).toHaveLength(0);
  });

  it("analisado sai da vista da Cúpula; acessos ficam registrados", async () => {
    const { rows } = await levar(admin);
    const registrar = (quem: string) => b.comoUsuario(quem, (db) => db.query("select public.registrar_acesso_conselho()"));
    await registrar(bruno);
    await registrar(bruno); // repetir não duplica
    await registrar(carla); // fora da Cúpula: não registra
    const direto = await b.comoUsuario(carla, (db) =>
      db.query("insert into public.conselho_acessos (pauta_id, perfil_id) values ($1, $2)", [rows[0].id, carla]).catch((e) => e),
    );
    expect(String(direto)).toMatch(/permission denied/);
    await b.comoUsuario(admin, (db) =>
      db.query("update public.conselho_pauta set analisado_em = now(), parecer = 'Seguir' where id = $1", [rows[0].id]),
    );
    expect((await pauta(bruno)).rows).toHaveLength(0);
    expect((await b.comoUsuario(admin, (db) => db.query("select * from public.conselho_acessos"))).rows).toHaveLength(1);
    // Depois de analisado, pode voltar à pauta outra vez.
    await levar(admin);
  });
});
