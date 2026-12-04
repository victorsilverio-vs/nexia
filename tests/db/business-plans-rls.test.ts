import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("business plans", () => {
  let b: Banco;
  let admin: string;
  let lola: string;
  let ana: string;
  let bruno: string;
  let emp: string;
  let outroEmp: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bruno = await b.criarUsuario("bruno@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    const { rows } = await b.db.query<{ id: string }>(
      "insert into public.empreendimentos (nome, etapa_atual, business_plan_liberado) values ('Ed. Ana', 3, true), ('Outro', 3, false) returning id",
    );
    [emp, outroEmp] = rows.map((r) => r.id);
    await b.db.query("insert into public.participacoes (membro_id, empreendimento_id) values ($1, $2)", [ana, emp]);
  });

  const criar = (quem: string, extra = "", valores = "") =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string; sem_marca_dagua: boolean; criado_por: string }>(
        `insert into public.business_plans (empreendimento_id, nome, dados${extra}) values ($1, 'BP', '{}'${valores})
         returning id, sem_marca_dagua, criado_por`,
        [emp],
      ),
    );
  const ver = (quem: string) => b.comoUsuario(quem, (db) => db.query<{ nome: string }>("select nome from public.business_plans"));
  const mudar = (quem: string, id: string, set: string, params: unknown[] = []) =>
    b.comoUsuario(quem, (db) => db.query(`update public.business_plans set ${set} where id = $1`, [id, ...params]));
  const enviar = (quem: string, nome: string) =>
    b.comoUsuario(quem, (db) => db.query("insert into storage.objects (bucket_id, name) values ('business-plan', $1)", [nome]));
  const arquivos = (quem: string) =>
    b.comoUsuario(quem, (db) => db.query<{ name: string }>("select name from storage.objects where bucket_id = 'business-plan'"));

  it("o membro do empreendimento cria e edita; quem não participa nem vê; a equipe só lê", async () => {
    await expect(criar(bruno)).rejects.toThrow(/row-level security/);
    await expect(criar(lola)).rejects.toThrow(/row-level security/);
    const { rows } = await criar(ana);
    expect(rows[0]).toMatchObject({ sem_marca_dagua: false, criado_por: ana });
    const id = rows[0].id;
    expect((await ver(bruno)).rows).toHaveLength(0);
    expect((await ver(lola)).rows).toHaveLength(1);
    await mudar(ana, id, `nome = 'BP da Ana', dados = '{"x":1}'`);
    expect((await mudar(lola, id, "nome = 'equipe mexeu'")).affectedRows ?? 0).toBe(0);
    expect((await mudar(bruno, id, "nome = 'invasão'")).affectedRows ?? 0).toBe(0);
    await mudar(admin, id, "nome = 'Completado na reunião'");
    expect((await ver(ana)).rows).toEqual([{ nome: "Completado na reunião" }]);
    expect(
      (await b.comoUsuario(lola, (db) => db.query("delete from public.business_plans where id = $1", [id]))).affectedRows ?? 0,
    ).toBe(0);
  });

  it("só o admin tira a marca d'água; ninguém nasce sem ela", async () => {
    await expect(criar(ana, ", sem_marca_dagua", ", true")).rejects.toThrow(/permission denied/);
    const { rows } = await criar(ana);
    await expect(mudar(ana, rows[0].id, "sem_marca_dagua = true")).rejects.toThrow(/Só o admin/);
    await mudar(admin, rows[0].id, "sem_marca_dagua = true");
    const { rows: r } = await b.db.query("select sem_marca_dagua from public.business_plans");
    expect(r[0]).toEqual({ sem_marca_dagua: true });
  });

  it("o estudo ligado precisa ser do mesmo empreendimento", async () => {
    const { rows: est } = await b.db.query<{ id: string }>(
      "insert into public.estudos_viabilidade (empreendimento_id, tipo, nome) values ($1, 'edificio', 'E1'), ($2, 'edificio', 'E2') returning id",
      [emp, outroEmp],
    );
    const { rows } = await criar(ana);
    await mudar(ana, rows[0].id, "estudo_id = $2", [est[0].id]);
    await expect(mudar(ana, rows[0].id, "estudo_id = $2", [est[1].id])).rejects.toThrow(
      /mesmo empreendimento|deste empreendimento/,
    );
  });

  it("logomarca: só na pasta de um plano que a pessoa pode editar", async () => {
    const { rows } = await criar(ana);
    const id = rows[0].id;
    await enviar(ana, `${id}/logo-1.png`);
    await enviar(admin, `${id}/referencia-1.png`);
    await expect(enviar(bruno, `${id}/x.png`)).rejects.toThrow(/row-level security/);
    await expect(enviar(lola, `${id}/x.png`)).rejects.toThrow(/row-level security/);
    await expect(enviar(ana, `nao-e-uuid/x.png`)).rejects.toThrow(/row-level security/);
    await expect(enviar(ana, `x.png`)).rejects.toThrow(/row-level security/);
    expect((await arquivos(lola)).rows).toHaveLength(2);
    expect((await arquivos(bruno)).rows).toHaveLength(0);
  });

  it("o membro só usa o business plan na etapa 3+ e com a liberação do admin", async () => {
    const { rows } = await criar(ana);
    const id = rows[0].id;
    await enviar(ana, `${id}/logo-1.png`);
    // Admin retira a liberação: some para o membro, a equipe continua vendo.
    await b.comoUsuario(admin, (db) =>
      db.query("update public.empreendimentos set business_plan_liberado = false where id = $1", [emp]),
    );
    expect((await ver(ana)).rows).toHaveLength(0);
    expect((await ver(lola)).rows).toHaveLength(1);
    await expect(criar(ana)).rejects.toThrow(/row-level security/);
    expect((await mudar(ana, id, "nome = 'sem liberação'")).affectedRows ?? 0).toBe(0);
    expect((await arquivos(ana)).rows).toHaveLength(0);
    await expect(enviar(ana, `${id}/logo-2.png`)).rejects.toThrow(/row-level security/);
    // Liberado, mas de volta à etapa 2: também não.
    await b.comoUsuario(admin, (db) =>
      db.query("update public.empreendimentos set business_plan_liberado = true, etapa_atual = 2 where id = $1", [emp]),
    );
    expect((await ver(ana)).rows).toHaveLength(0);
    await b.db.query("update public.empreendimentos set etapa_atual = 3 where id = $1", [emp]);
    expect((await ver(ana)).rows).toHaveLength(1);
  });

  it("só o admin libera o business plan; a data e quem liberou ficam registrados", async () => {
    await b.db.query("update public.empreendimentos set business_plan_liberado = false where id = $1", [emp]);
    await expect(
      b.comoUsuario(lola, (db) =>
        db.query("update public.empreendimentos set business_plan_liberado = true where id = $1", [emp]),
      ),
    ).rejects.toThrow(/Só o admin/);
    // A equipe continua mudando a etapa normalmente.
    await b.comoUsuario(lola, (db) => db.query("update public.empreendimentos set etapa_atual = 4 where id = $1", [emp]));
    await b.comoUsuario(admin, (db) =>
      db.query("update public.empreendimentos set business_plan_liberado = true where id = $1", [emp]),
    );
    const { rows } = await b.db.query<{ business_plan_liberado_por: string; business_plan_liberado_em: string | null }>(
      "select business_plan_liberado_por, business_plan_liberado_em from public.empreendimentos where id = $1",
      [emp],
    );
    expect(rows[0].business_plan_liberado_por).toBe(admin);
    expect(rows[0].business_plan_liberado_em).not.toBeNull();
  });
});
