import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

/** Indicação pelo link que não foi ligada no pagamento: a rotina liga depois, com a mesma regra. */
describe("indicação pelo link: ligação de pendentes", () => {
  let b: Banco;
  let lola: string; // equipe
  let claudio: string; // parceiro que indica

  beforeEach(async () => {
    b = await criarBanco();
    await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    claudio = await b.criarUsuario("claudio@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [claudio]);
  });

  const pendente = (email: string, indicador: string, nome = "Alexandre Fernandes", quando = "now() - interval '10 minutes'") =>
    b.db.query(`insert into public.indicacoes_pendentes (email, nome, indicador_id, criado_em) values ($1, $2, $3, ${quando})`, [
      email,
      nome,
      indicador,
    ]);
  const ligar = async () =>
    (await b.comoServico((db) => db.query<{ n: number }>("select public.ligar_indicacoes_pendentes() as n"))).rows[0].n;

  it("liga quem preencheu o link e depois criou a conta com o mesmo e-mail", async () => {
    await pendente("alexandre@exemplo.com", claudio);
    const alexandre = await b.criarUsuario("alexandre@exemplo.com");
    expect(await ligar()).toBe(1);
    const { rows } = await b.db.query("select indicado_id, indicador_id, origem from public.indicacoes_assinatura");
    expect(rows).toEqual([{ indicado_id: alexandre, indicador_id: claudio, origem: "link" }]);
    const { rows: p } = await b.db.query<{ usado: boolean }>(
      "select usado_em is not null as usado from public.indicacoes_pendentes",
    );
    expect(p[0].usado).toBe(true);
    // Rodar de novo não duplica.
    expect(await ligar()).toBe(0);
  });

  it("não liga sem evidência: conta anterior ao link, outro e-mail ou já indicado por alguém", async () => {
    const antiga = await b.criarUsuario("antiga@exemplo.com");
    await pendente("antiga@exemplo.com", claudio, "Antiga", "now() + interval '1 day'");
    await pendente("outro@exemplo.com", claudio);
    await b.criarUsuario("diferente@exemplo.com");
    const bia = await b.criarUsuario("bia@exemplo.com");
    await b.comoUsuario(lola, (db) =>
      db
        .query("insert into public.indicacoes_assinatura (indicado_id, indicador_id) values ($1, $2)", [antiga, lola])
        .catch(() => null),
    );
    await pendente("bia@exemplo.com", claudio, "Bia", "now() - interval '1 day'");
    await b.comoUsuario(lola, (db) =>
      db.query("insert into public.indicacoes_assinatura (indicado_id, indicador_id) values ($1, $2)", [bia, antiga]),
    );
    expect(await ligar()).toBe(0);
  });

  it("quem indica vê os que aguardam pagamento; a equipe vê os indicados na ficha", async () => {
    await pendente("alexandre@exemplo.com", claudio);
    const aguardando = await b.comoUsuario(claudio, (db) =>
      db.query<{ nome: string }>("select nome from public.minhas_indicacoes_aguardando()"),
    );
    expect(aguardando.rows).toEqual([{ nome: "Alexandre" }]);
    // Outra pessoa não vê os pendentes de Claudio, e membro não lê a ficha de ninguém.
    expect(
      (await b.comoUsuario(lola, (db) => db.query("select * from public.minhas_indicacoes_aguardando()"))).rows,
    ).toHaveLength(0);
    const ficha = await b.comoUsuario(lola, (db) =>
      db.query<{ situacao: string }>("select situacao from public.indicados_de($1)", [claudio]),
    );
    expect(ficha.rows).toEqual([{ situacao: "aguardando_pagamento" }]);
    expect(
      (await b.comoUsuario(claudio, (db) => db.query("select * from public.indicados_de($1)", [claudio]))).rows,
    ).toHaveLength(0);

    const alexandre = await b.criarUsuario("alexandre@exemplo.com");
    await ligar();
    const depois = await b.comoUsuario(lola, (db) =>
      db.query<{ perfil_id: string; situacao: string }>("select perfil_id, situacao from public.indicados_de($1)", [claudio]),
    );
    expect(depois.rows).toEqual([{ perfil_id: alexandre, situacao: "sem_pagamento_em_dia" }]);
  });

  it("só o servidor liga", async () => {
    await expect(b.comoUsuario(lola, (db) => db.query("select public.ligar_indicacoes_pendentes()"))).rejects.toThrow(
      /permission denied/,
    );
  });
});
