import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("registro de negócios", () => {
  let b: Banco;
  let admin: string;
  let lola: string; // equipe
  let ana: string; // membro que indica
  let bia: string; // outro membro, sem relação
  let caio: string; // membro prestador (arquiteto) com acordo aceito
  let paulo: string; // parceiro publicado no Hub
  let rui: string; // parceiro não publicado

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bia = await b.criarUsuario("bia@exemplo.com");
    caio = await b.criarUsuario("caio@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    rui = await b.criarUsuario("rui@obra.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = any($1)", [[paulo, rui]]);
    await b.db.query(
      "insert into public.parceiros (perfil_id, nome_publico, visivel) values ($1, 'Paulo Crédito', true), ($2, 'Rui Obras', false)",
      [paulo, rui],
    );
    // Acordo do Paulo aceito em 01/12: crédito 1,5%. Versão 2 aceita em 10/12: crédito 2%.
    await b.db.query(
      `insert into public.acordos_comerciais (perfil_id, versao, linhas, status, aceito_em) values
        ($1, 1, '[{"servico":"Crédito associativo","percentual":1.5,"base":"valor"}]', 'substituido', '2026-12-01T15:00:00Z'),
        ($1, 2, '[{"servico":"Crédito associativo","percentual":2,"base":"valor"}]', 'aceito', '2026-12-10T15:00:00Z'),
        ($2, 1, '[{"servico":"Projeto de arquitetura","percentual":8,"base":"honorários"}]', 'aceito', '2026-12-01T15:00:00Z')`,
      [paulo, caio],
    );
  });

  type Linha = Record<string, unknown>;
  const inserir = (quem: string, campos: Linha) =>
    b.comoUsuario(quem, (db) => {
      const chaves = Object.keys(campos);
      return db.query<{ id: string; indicado_em: string; registrado_por: string }>(
        `insert into public.negocios (${chaves.join(", ")}) values (${chaves.map((_, i) => `$${i + 1}`).join(", ")})
         returning id, indicado_em::text, registrado_por`,
        Object.values(campos),
      );
    });
  const ver = (quem: string) => b.comoUsuario(quem, (db) => db.query<{ id: string }>("select id from public.negocios"));
  const mudar = (quem: string, id: string, set: string, params: unknown[] = []) =>
    b.comoUsuario(quem, (db) => db.query(`update public.negocios set ${set} where id = $1`, [id, ...params]));
  const linha = (id: string) =>
    b.db.query<{
      percentual_taxa: string | null;
      parte_indicador_pct: string | null;
      acordo_id: string | null;
      status_em: string;
    }>("select percentual_taxa::text, parte_indicador_pct::text, acordo_id, status_em::text from public.negocios where id = $1", [
      id,
    ]);
  const base = { cliente_nome: "Construtora Alfa", servico: "Crédito associativo" };

  it("quem indica aponta prestador da plataforma; data da indicação é a do registro", async () => {
    const { rows } = await inserir(ana, { ...base, prestador_id: paulo, indicador_id: ana, indicado_em: "2025-01-01" });
    expect(rows[0].registrado_por).toBe(ana);
    expect(rows[0].indicado_em).not.toBe("2025-01-01"); // não dá para voltar a data
    // Parceiro fora do Hub não recebe indicação; membro com acordo aceito recebe.
    await expect(inserir(ana, { ...base, prestador_id: rui, indicador_id: ana })).rejects.toThrow(/row-level security/);
    await inserir(ana, { ...base, servico: "Projeto de arquitetura", prestador_id: caio, indicador_id: ana });
    // Não indica em nome de outra pessoa, nem a si mesmo.
    await expect(inserir(ana, { ...base, prestador_id: paulo, indicador_id: bia })).rejects.toThrow(/row-level security/);
    await expect(inserir(caio, { ...base, servico: "x1", prestador_id: caio, indicador_id: caio })).rejects.toThrow();
    // Quem indica não informa andamento.
    await expect(
      inserir(ana, {
        ...base,
        prestador_id: paulo,
        indicador_id: ana,
        status: "fechado",
        valor_fechado: 10,
        fechado_em: "2026-12-01",
      }),
    ).rejects.toThrow(/andamento é do prestador/);
  });

  it("cada um vê só os seus; o indicador não altera; a equipe vê tudo", async () => {
    const { rows } = await inserir(ana, { ...base, prestador_id: paulo, indicador_id: ana });
    const id = rows[0].id;
    // Registro da equipe (indicação da VS, sem indicador). O prestador não registra mais o que recebeu.
    await inserir(lola, { ...base, cliente_nome: "Cliente direto", prestador_id: paulo, indicador_informado: "Bia, da live" });
    await expect(inserir(paulo, { ...base, cliente_nome: "Duplicado", prestador_id: paulo })).rejects.toThrow(
      /row-level security/,
    );
    expect((await ver(ana)).rows).toHaveLength(1);
    expect((await ver(paulo)).rows).toHaveLength(2);
    expect((await ver(bia)).rows).toHaveLength(0);
    expect((await ver(rui)).rows).toHaveLength(0);
    expect((await ver(lola)).rows).toHaveLength(2);
    expect((await ver(admin)).rows).toHaveLength(2);
    const r = await mudar(ana, id, "status = 'perdido', motivo_perda = 'x'");
    expect(r.affectedRows ?? 0).toBe(0);
    // O prestador não registra em nome de terceiros nem aponta indicador (a equipe liga depois).
    await expect(inserir(paulo, { ...base, prestador_id: rui })).rejects.toThrow(/row-level security/);
    await expect(inserir(paulo, { ...base, prestador_id: paulo, indicador_id: ana })).rejects.toThrow(/row-level security/);
  });

  it("prestador atualiza o andamento, mas não troca indicador, data nem taxa", async () => {
    const { rows } = await inserir(ana, { ...base, prestador_id: paulo, indicador_id: ana });
    const id = rows[0].id;
    const antes = (await linha(id)).rows[0].status_em;
    await mudar(paulo, id, "status = 'em_negociacao'");
    expect((await linha(id)).rows[0].status_em).not.toBe(antes);
    await expect(mudar(paulo, id, "indicador_id = null")).rejects.toThrow(/só a equipe corrige/);
    await expect(mudar(paulo, id, "indicado_em = '2027-01-01'")).rejects.toThrow(/só a equipe corrige/);
    await expect(mudar(paulo, id, "percentual_manual = 1")).rejects.toThrow(/só a equipe/);
    await expect(mudar(paulo, id, "status = 'fechado'")).rejects.toThrow(/negocios_fechado_completo/);
    await expect(mudar(paulo, id, "status = 'perdido'")).rejects.toThrow(/negocios_perdido_com_motivo/);
    await expect(mudar(paulo, id, "comprovante = $2", [`${ana}/x.pdf`])).rejects.toThrow(/fora da pasta/);
  });

  it("taxa pela Matriz vigente na data da indicação; divisão 50/50 com quem indicou", async () => {
    const { rows } = await inserir(lola, { ...base, prestador_id: paulo, indicador_id: ana, indicado_em: "2026-12-05" });
    const id = rows[0].id;
    await mudar(paulo, id, "status = 'fechado', valor_fechado = 100000, fechado_em = '2026-12-20'");
    expect((await linha(id)).rows[0]).toMatchObject({ percentual_taxa: "1.50", parte_indicador_pct: "50.00" });
    // Indicação posterior à versão 2: 2%.
    await mudar(lola, id, "indicado_em = '2026-12-11'");
    expect((await linha(id)).rows[0].percentual_taxa).toBe("2.00");
    // Serviço fora da Matriz: 5%. Indicação da VS (sem indicador): nada a dividir.
    const { rows: r2 } = await inserir(lola, { ...base, servico: "Consultoria", prestador_id: paulo });
    await mudar(paulo, r2[0].id, "status = 'fechado', valor_fechado = 5000, fechado_em = '2026-12-20'");
    expect((await linha(r2[0].id)).rows[0]).toMatchObject({
      percentual_taxa: "5.00",
      parte_indicador_pct: "0.00",
      acordo_id: expect.any(String),
    });
    // Prestador sem acordo nenhum na data: 5%.
    await mudar(lola, id, "indicado_em = '2026-11-20'");
    expect((await linha(id)).rows[0]).toMatchObject({ percentual_taxa: "5.00", acordo_id: null });
  });

  it("equipe confere e a taxa congela; conferido, o prestador não mexe mais", async () => {
    const { rows } = await inserir(ana, { ...base, prestador_id: paulo, indicador_id: ana });
    const id = rows[0].id;
    await expect(mudar(lola, id, "conferido_em = now()")).rejects.toThrow(/só negócio fechado/);
    await mudar(paulo, id, "status = 'fechado', valor_fechado = 100000, fechado_em = '2026-12-20'");
    await expect(mudar(paulo, id, "conferido_em = now()")).rejects.toThrow(/só a equipe/);
    await mudar(lola, id, "percentual_manual = 1.75, conferido_em = now()");
    expect((await linha(id)).rows[0].percentual_taxa).toBe("1.75");
    const r = await mudar(paulo, id, "valor_fechado = 1");
    expect(r.affectedRows ?? 0).toBe(0);
    const { rows: c } = await b.db.query<{ conferido_por: string }>("select conferido_por from public.negocios where id = $1", [
      id,
    ]);
    expect(c[0].conferido_por).toBe(lola);
    // Membro e parceiro não apagam; equipe apaga.
    expect((await b.comoUsuario(paulo, (db) => db.query("delete from public.negocios"))).affectedRows ?? 0).toBe(0);
    expect((await b.comoUsuario(lola, (db) => db.query("delete from public.negocios"))).affectedRows).toBe(1);
  });

  it("percentuais da Matriz são sigilosos; a lista de prestadores não traz contato", async () => {
    await expect(
      b.comoUsuario(ana, (db) => db.query("select * from public.taxa_vigente($1, 'Crédito associativo', '2026-12-20')", [paulo])),
    ).rejects.toThrow(/sem permissão/);
    const { rows } = await b.comoUsuario(ana, (db) =>
      db.query<{ id: string; nome: string; tipo: string }>("select * from public.prestadores_para_indicacao()"),
    );
    expect(rows.map((r) => [r.nome, r.tipo])).toEqual([
      ["VS Desenvolvimento Imobiliário", "vs"],
      [expect.any(String), "membro"],
      ["Paulo Crédito", "parceiro"],
    ]);
    expect(Object.keys(rows[0]).sort()).toEqual(["id", "nome", "tipo"]);
    const { rows: doCaio } = await b.comoUsuario(caio, (db) =>
      db.query<{ id: string }>("select id from public.prestadores_para_indicacao()"),
    );
    expect(doCaio.map((r) => r.id)).toEqual([admin, paulo]);
  });

  it("membro com dossiê enviado recebe indicação; com dossiê em rascunho, não", async () => {
    await expect(inserir(ana, { ...base, servico: "Consultoria", prestador_id: bia, indicador_id: ana })).rejects.toThrow(
      /row-level security/,
    );
    const lista = async () =>
      (await b.comoUsuario(ana, (db) => db.query<{ id: string }>("select id from public.prestadores_para_indicacao()"))).rows.map(
        (r) => r.id,
      );
    expect(await lista()).not.toContain(bia);
    await b.db.query("update public.dossies set status = 'enviado', enviado_em = now() where membro_id = $1", [bia]);
    expect(await lista()).toContain(bia);
    await inserir(ana, { ...base, servico: "Consultoria", prestador_id: bia, indicador_id: ana });
  });

  it("comprovante: só o prestador envia na própria pasta; indicador não lê", async () => {
    const enviar = (quem: string, nome: string) =>
      b.comoUsuario(quem, (db) => db.query("insert into storage.objects (bucket_id, name) values ('negocios', $1)", [nome]));
    await enviar(paulo, `${paulo}/n1/contrato.pdf`);
    await expect(enviar(ana, `${paulo}/n1/x.pdf`)).rejects.toThrow(/row-level security/);
    const lerComo = (quem: string) =>
      b.comoUsuario(quem, (db) => db.query("select name from storage.objects where bucket_id = 'negocios'"));
    expect((await lerComo(ana)).rows).toHaveLength(0);
    expect((await lerComo(paulo)).rows).toHaveLength(1);
    expect((await lerComo(lola)).rows).toHaveLength(1);
  });
});
