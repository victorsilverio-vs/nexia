import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("Empreendimentos: dono, convites, comentários", () => {
  let b: Banco;
  let admin: string;
  let ana: string; // dona
  let bia: string; // membro convidada
  let caio: string; // membro de fora
  let paulo: string; // parceiro publicado
  let rui: string; // parceiro não publicado
  let emp: string;
  let outro: string; // outro empreendimento da Ana

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    ana = await b.criarUsuario("ana@exemplo.com");
    bia = await b.criarUsuario("bia@exemplo.com");
    caio = await b.criarUsuario("caio@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    rui = await b.criarUsuario("rui@obra.com");
    await b.db.query("update public.perfis set nome = split_part(email, '@', 1)");
    await b.db.query("update public.perfis set papel = 'parceiro' where id in ($1, $2)", [paulo, rui]);
    await b.db.query(
      "insert into public.parceiros (perfil_id, nome_publico, servicos, visivel) values ($1, 'Crédito Paulo', '{credito}', true), ($2, 'Obra Rui', '{construcao}', false)",
      [paulo, rui],
    );
    const criarEmp = async (nome: string) => {
      const { rows } = await b.db.query<{ id: string }>(
        "insert into public.empreendimentos (nome, etapa_atual, business_plan_liberado) values ($1, 3, true) returning id",
        [nome],
      );
      await b.db.query("insert into public.participacoes (membro_id, empreendimento_id, papel) values ($1, $2, 'titular')", [
        ana,
        rows[0].id,
      ]);
      return rows[0].id;
    };
    emp = await criarEmp("Edifício Ana");
    outro = await criarEmp("Loteamento Ana");
  });

  const q = <T extends Record<string, unknown>>(quem: string, sql: string, p: unknown[] = []) =>
    b.comoUsuario(quem, (db) => db.query<T>(sql, p));
  const convidar = (quem: string, convidado: string, papel = "socio") =>
    q<{ id: string }>(
      quem,
      "insert into public.empreendimentos_convites (empreendimento_id, convidado_id, convidado_por, papel) values ($1, $2, $3, $4) returning id",
      [emp, convidado, quem, papel],
    ).then((r) => r.rows[0].id);
  const responder = (quem: string, id: string, aceitar: boolean) =>
    q(quem, "select public.responder_convite_empreendimento($1, $2)", [id, aceitar]);
  const criarEstudo = (quem: string) =>
    q<{ id: string }>(
      quem,
      "insert into public.estudos_viabilidade (empreendimento_id, tipo, nome, dados) values ($1, 'edificio', 'Estudo', '{}') returning id",
      [emp],
    ).then((r) => r.rows[0].id);

  it("o primeiro titular vira o dono", async () => {
    const { rows } = await b.db.query("select dono_id from public.empreendimentos where id = $1", [emp]);
    expect(rows[0]).toEqual({ dono_id: ana });
  });

  it("só o dono (ou a equipe) convida; candidatos: membros e parceiros publicados", async () => {
    await expect(convidar(bia, caio)).rejects.toThrow(/row-level security/);
    const candidatos = await q<{ id: string; tipo: string; empresa: string | null }>(
      ana,
      "select id, tipo, empresa from public.candidatos_ao_empreendimento($1)",
      [emp],
    );
    const ids = candidatos.rows.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining([bia, caio, paulo]));
    expect(ids).not.toContain(rui);
    expect(ids).not.toContain(ana);
    expect(candidatos.rows.find((c) => c.id === paulo)).toMatchObject({ tipo: "parceiro", empresa: "Crédito Paulo" });
    expect((await q(bia, "select * from public.candidatos_ao_empreendimento($1)", [emp])).rows).toHaveLength(0);
    await expect(convidar(ana, rui)).rejects.toThrow(/não está publicado/);
    await expect(convidar(ana, admin)).rejects.toThrow(/membro ou parceiro/);
  });

  it("convite: a convidada aceita, entra só neste empreendimento e só lê; o dono edita", async () => {
    const id = await convidar(ana, bia);
    await expect(convidar(ana, bia)).rejects.toThrow(/duplicate key|unique/);
    // Antes de aceitar, a Bia não vê o empreendimento; vê só o convite.
    expect((await q(bia, "select id from public.empreendimentos")).rows).toHaveLength(0);
    expect((await q(bia, "select * from public.meus_convites_empreendimento()")).rows).toHaveLength(1);
    // Ninguém além da Bia responde.
    await expect(responder(caio, id, true)).rejects.toThrow(/não encontrado/);
    await responder(bia, id, true);
    await expect(responder(bia, id, false)).rejects.toThrow(/já foi respondido/);
    expect((await q<{ id: string }>(bia, "select id from public.empreendimentos")).rows.map((r) => r.id)).toEqual([emp]);
    expect((await q(bia, "select * from public.empreendimentos where id = $1", [outro])).rows).toHaveLength(0);
    // Só lê: não cria nem altera estudos; a dona sim.
    await expect(criarEstudo(bia)).rejects.toThrow(/row-level security/);
    const estudo = await criarEstudo(ana);
    expect((await q(bia, "select id from public.estudos_viabilidade")).rows).toHaveLength(1);
    expect((await q(bia, "update public.estudos_viabilidade set nome = 'x' where id = $1", [estudo])).affectedRows ?? 0).toBe(0);
    expect((await q(bia, "delete from public.estudos_viabilidade where id = $1", [estudo])).affectedRows ?? 0).toBe(0);
    await expect(
      q(bia, "insert into public.estudos_mercado (empreendimento_id, nome, dados) values ($1, 'M', '{}')", [emp]),
    ).rejects.toThrow(/row-level security/);
    await expect(q(bia, "insert into public.business_plans (empreendimento_id, dados) values ($1, '{}')", [emp])).rejects.toThrow(
      /row-level security/,
    );
    // A lista de participantes mostra quem é o dono.
    const lista = await q<{ membro_id: string; dono: boolean }>(
      bia,
      "select membro_id, dono from public.participantes_do_empreendimento($1)",
      [emp],
    );
    expect(lista.rows).toEqual([
      { membro_id: ana, dono: true },
      { membro_id: bia, dono: false },
    ]);
  });

  it("recusa não dá acesso; o dono cancela convite pendente", async () => {
    const id = await convidar(ana, bia);
    await responder(bia, id, false);
    expect((await q(bia, "select id from public.empreendimentos")).rows).toHaveLength(0);
    const id2 = await convidar(ana, caio);
    expect((await q(bia, "delete from public.empreendimentos_convites where id = $1", [id2])).affectedRows ?? 0).toBe(0);
    expect((await q(ana, "delete from public.empreendimentos_convites where id = $1", [id2])).affectedRows).toBe(1);
  });

  it("o dono remove participantes; quem participa sai; ninguém remove o dono", async () => {
    await responder(bia, await convidar(ana, bia), true);
    await responder(paulo, await convidar(ana, paulo, "parceiro_projeto"), true);
    expect((await q(bia, "delete from public.participacoes where membro_id = $1", [paulo])).affectedRows ?? 0).toBe(0);
    expect((await q(bia, "delete from public.participacoes where membro_id = $1", [ana])).affectedRows ?? 0).toBe(0);
    expect(
      (await q(ana, "delete from public.participacoes where membro_id = $1 and empreendimento_id = $2", [ana, emp]))
        .affectedRows ?? 0,
    ).toBe(0);
    expect((await q(ana, "delete from public.participacoes where membro_id = $1", [paulo])).affectedRows).toBe(1);
    expect((await q(bia, "delete from public.participacoes where membro_id = $1", [bia])).affectedRows).toBe(1);
  });

  it("comentários: participantes e equipe escrevem e leem; quem está de fora não", async () => {
    await responder(bia, await convidar(ana, bia), true);
    await q(
      bia,
      "insert into public.empreendimentos_comentarios (empreendimento_id, autor_id, texto) values ($1, $2, 'Gostei do terreno.')",
      [emp, bia],
    );
    await expect(
      q(caio, "insert into public.empreendimentos_comentarios (empreendimento_id, autor_id, texto) values ($1, $2, 'Oi')", [
        emp,
        caio,
      ]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      q(bia, "insert into public.empreendimentos_comentarios (empreendimento_id, autor_id, texto) values ($1, $2, 'Falso')", [
        emp,
        ana,
      ]),
    ).rejects.toThrow(/row-level security/);
    expect((await q(ana, "select texto from public.empreendimentos_comentarios")).rows).toEqual([
      { texto: "Gostei do terreno." },
    ]);
    expect((await q(caio, "select texto from public.empreendimentos_comentarios")).rows).toHaveLength(0);
    expect((await q(admin, "select texto from public.empreendimentos_comentarios")).rows).toHaveLength(1);
  });

  it("o admin troca o dono só para quem participa", async () => {
    await expect(q(admin, "update public.empreendimentos set dono_id = $1 where id = $2", [caio, emp])).rejects.toThrow(
      /precisa participar/,
    );
    await responder(bia, await convidar(ana, bia), true);
    await q(admin, "update public.empreendimentos set dono_id = $1 where id = $2", [bia, emp]);
    await expect(criarEstudo(ana)).rejects.toThrow(/row-level security/);
    await criarEstudo(bia);
  });
});
