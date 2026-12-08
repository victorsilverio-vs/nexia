import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("Casos para a Live", () => {
  let b: Banco;
  let admin: string;
  let lola: string; // equipe
  let ana: string; // membro
  let bia: string; // outro membro
  let paulo: string; // parceiro
  let empAna: string;
  let empBia: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bia = await b.criarUsuario("bia@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
    const { rows } = await b.db.query<{ id: string }>(
      "insert into public.empreendimentos (nome) values ('Ed. Ana'), ('Ed. Bia') returning id",
    );
    [empAna, empBia] = rows.map((r) => r.id);
    await b.db.query("insert into public.participacoes (membro_id, empreendimento_id) values ($1, $2), ($3, $4)", [
      ana,
      empAna,
      bia,
      empBia,
    ]);
  });

  const pedir = (quem: string, emp: string | null = null, membro = quem) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string; status: string }>(
        `insert into public.casos_live (membro_id, empreendimento_id, titulo, pedido, duvida, exposicao)
         values ($1, $2, 'Terreno em Goiânia', 'Quero validar a permuta proposta pelo dono.', 'A permuta fecha?', 'sem_identificar')
         returning id, status`,
        [membro, emp],
      ),
    );
  const ver = (quem: string) =>
    b.comoUsuario(quem, (db) => db.query("select id from public.casos_live").then((r) => r.rows.length));

  it("o membro candidata para si, com o próprio empreendimento, um em análise por vez", async () => {
    const r = await pedir(ana, empAna);
    expect(r.rows[0].status).toBe("enviado");
    await expect(pedir(ana)).rejects.toThrow(/casos_live_um_em_analise|duplicate/);
    await expect(pedir(bia, empAna)).rejects.toThrow(/row-level security/);
    await expect(pedir(bia, null, ana)).rejects.toThrow(/row-level security/);
    await expect(pedir(paulo)).rejects.toThrow(/row-level security/);
  });

  it("o membro vê só os próprios; equipe e admin veem todos", async () => {
    await pedir(ana);
    await pedir(bia);
    expect(await ver(ana)).toBe(1);
    expect(await ver(paulo)).toBe(0);
    expect(await ver(lola)).toBe(2);
    expect(await ver(admin)).toBe(2);
  });

  it("só o admin decide, e fica registrado quem decidiu", async () => {
    const { id } = (await pedir(ana)).rows[0];
    const decidir = (quem: string) =>
      b.comoUsuario(quem, (db) =>
        db.query(
          "update public.casos_live set status = 'agendado', data_live = '2026-12-16', resposta = 'Vai na Live' where id = $1 returning id",
          [id],
        ),
      );
    expect((await decidir(ana)).rows).toHaveLength(0);
    expect((await decidir(lola)).rows).toHaveLength(0);
    expect((await decidir(admin)).rows).toHaveLength(1);
    const { rows } = await b.db.query("select status, decidido_por from public.casos_live where id = $1", [id]);
    expect(rows[0]).toEqual({ status: "agendado", decidido_por: admin });
    await pedir(ana); // decidido o anterior, pode pedir de novo
  });

  it("o membro não decide no próprio pedido nem apaga depois de decidido", async () => {
    const { id } = (await pedir(ana)).rows[0];
    await expect(
      b.comoUsuario(ana, (db) =>
        db.query(
          "insert into public.casos_live (titulo, pedido, duvida, exposicao, status) values ('x', 'y', 'z', 'so_victor', 'agendado')",
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    await b.db.query("update public.casos_live set status = 'depois' where id = $1", [id]);
    const apagados = await b.comoUsuario(ana, (db) => db.query("delete from public.casos_live where id = $1 returning id", [id]));
    expect(apagados.rows).toHaveLength(0);
  });
});
