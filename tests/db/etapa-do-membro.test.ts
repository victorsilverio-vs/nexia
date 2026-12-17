import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("etapa do membro definida pelo admin", () => {
  let b: Banco;
  let admin: string;
  let equipe: string;
  let ana: string;
  let bia: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    equipe = await b.criarUsuario("equipe@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bia = await b.criarUsuario("bia@exemplo.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [equipe]);
    const { rows } = await b.db.query<{ id: string }>(
      "insert into public.empreendimentos (nome, etapa_atual) values ('Edifício', 2) returning id",
    );
    await b.db.query("insert into public.participacoes (membro_id, empreendimento_id, papel) values ($1, $2, 'titular')", [
      ana,
      rows[0].id,
    ]);
  });

  const etapa = (quem: string) =>
    b.comoUsuario(quem, (db) => db.query<{ e: number }>("select public.etapa_do_membro() as e")).then((r) => r.rows[0].e);
  const definir = (quem: string, membro: string, n: number | null) =>
    b.comoUsuario(quem, (db) => db.query("select public.definir_etapa_do_membro($1, $2::smallint)", [membro, n]));

  it("sem definição, vale a dos empreendimentos; sem empreendimento, 1", async () => {
    expect(await etapa(ana)).toBe(2);
    expect(await etapa(bia)).toBe(1);
  });

  it("o admin adianta; vale a maior; volta para a automática", async () => {
    await definir(admin, ana, 4);
    expect(await etapa(ana)).toBe(4);
    await definir(admin, ana, 1);
    expect(await etapa(ana)).toBe(2); // não atrasa o que o empreendimento já liberou
    await definir(admin, bia, 3);
    expect(await etapa(bia)).toBe(3);
    await definir(admin, bia, null);
    expect(await etapa(bia)).toBe(1);
  });

  it("só o admin define; o membro vê só a própria", async () => {
    await expect(definir(equipe, ana, 4)).rejects.toThrow(/Só o admin/);
    await expect(definir(ana, ana, 7)).rejects.toThrow(/Só o admin/);
    await expect(definir(admin, ana, 9)).rejects.toThrow(/inválida/);
    await expect(definir(admin, equipe, 3)).rejects.toThrow(/não encontrado/);
    await definir(admin, ana, 5);
    await definir(admin, bia, 3);
    const deAna = await b.comoUsuario(ana, (db) => db.query("select etapa from public.etapas_dos_membros"));
    expect(deAna.rows).toEqual([{ etapa: 5 }]);
    await expect(b.comoUsuario(ana, (db) => db.query("update public.etapas_dos_membros set etapa = 7"))).rejects.toThrow(
      /permission denied/,
    );
    const daEquipe = await b.comoUsuario(equipe, (db) => db.query("select etapa from public.etapas_dos_membros"));
    expect(daEquipe.rows).toHaveLength(2);
  });
});
