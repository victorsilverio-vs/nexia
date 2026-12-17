import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("negócios: membro como cliente e registro só por quem indica", () => {
  let b: Banco;
  let admin: string;
  let ana: string; // membro que indica
  let bia: string; // membro indicada como cliente
  let paulo: string; // parceiro prestador

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    ana = await b.criarUsuario("ana@exemplo.com");
    bia = await b.criarUsuario("bia@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    await b.db.query("update public.perfis set nome = 'Bia Lima', whatsapp = '(61) 99999-0000' where id = $1", [bia]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
    await b.db.query("insert into public.parceiros (perfil_id, nome_publico, visivel) values ($1, 'Paulo Crédito', true)", [
      paulo,
    ]);
  });

  const indicar = (quem: string, cliente: string | null, indicador: string | null = quem) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string }>(
        `insert into public.negocios (prestador_id, indicador_id, cliente_nome, cliente_contato, cliente_membro_id, servico)
         values ($1, $2, 'qualquer', 'contato digitado', $3, 'Crédito associativo') returning id`,
        [paulo, indicador, cliente],
      ),
    );
  const ver = async (id: string) =>
    (
      await b.db.query<{ cliente_nome: string; cliente_contato: string | null; cliente_aceite: string | null; status: string }>(
        "select cliente_nome, cliente_contato, cliente_aceite, status::text from public.negocios where id = $1",
        [id],
      )
    ).rows[0];

  it("prestador não registra mais o cliente que recebeu; quem indica registra", async () => {
    await expect(
      b.comoUsuario(paulo, (db) =>
        db.query("insert into public.negocios (prestador_id, cliente_nome, servico) values ($1, 'X', 'Y')", [paulo]),
      ),
    ).rejects.toThrow(/row-level security/);
    const { rows } = await indicar(ana, null);
    expect((await ver(rows[0].id)).cliente_contato).toBe("contato digitado");
  });

  it("membro indicado por outro membro: contato só depois do aceite; até lá o prestador não avança", async () => {
    const id = (await indicar(ana, bia)).rows[0].id;
    expect(await ver(id)).toMatchObject({ cliente_nome: "Bia Lima", cliente_contato: null, cliente_aceite: "pendente" });
    await expect(
      b.comoUsuario(paulo, (db) => db.query("update public.negocios set status = 'em_contato' where id = $1", [id])),
    ).rejects.toThrow(/aguarde o membro/);
    // Ninguém além da própria Bia responde.
    await expect(
      b.comoUsuario(ana, (db) => db.query("select public.responder_indicacao_como_cliente($1, true)", [id])),
    ).rejects.toThrow(/não encontrada/);
    const minhas = await b.comoUsuario(bia, (db) =>
      db.query<{ aceite: string; indicador: string }>("select * from public.indicacoes_como_cliente()"),
    );
    expect(minhas.rows).toHaveLength(1);
    expect(minhas.rows[0].aceite).toBe("pendente");
    await b.comoUsuario(bia, (db) => db.query("select public.responder_indicacao_como_cliente($1, true)", [id]));
    expect(await ver(id)).toMatchObject({ cliente_contato: "(61) 99999-0000", cliente_aceite: "aceito" });
    await b.comoUsuario(paulo, (db) => db.query("update public.negocios set status = 'em_contato' where id = $1", [id]));
    // Depois do aceite, a Bia acompanha o andamento (antes, o status não aparece para ela).
    expect(minhas.rows[0]).toMatchObject({ status: null });
    const depois = await b.comoUsuario(bia, (db) =>
      db.query<{ aceite: string; status: string }>("select * from public.indicacoes_como_cliente()"),
    );
    expect(depois.rows[0]).toMatchObject({ aceite: "aceito", status: "em_contato" });
    await expect(
      b.comoUsuario(bia, (db) => db.query("select public.responder_indicacao_como_cliente($1, false)", [id])),
    ).rejects.toThrow(/já respondeu/);
  });

  it("membro recusa: o negócio fica perdido, sem contato", async () => {
    const id = (await indicar(ana, bia)).rows[0].id;
    await b.comoUsuario(bia, (db) => db.query("select public.responder_indicacao_como_cliente($1, false)", [id]));
    expect(await ver(id)).toMatchObject({ cliente_contato: null, cliente_aceite: "recusado", status: "perdido" });
  });

  it("indicação da VS: o contato vai direto", async () => {
    const id = (await indicar(admin, bia, null)).rows[0].id;
    expect(await ver(id)).toMatchObject({ cliente_contato: "(61) 99999-0000", cliente_aceite: "aceito" });
  });

  it("cliente precisa ser membro e não pode ser quem indica", async () => {
    await expect(indicar(ana, paulo)).rejects.toThrow(/não é membro/);
    await expect(indicar(ana, ana)).rejects.toThrow(/não pode ser quem indica/);
  });

  it("quem atende não muda o membro-cliente nem o aceite", async () => {
    const id = (await indicar(ana, bia)).rows[0].id;
    await expect(
      b.comoUsuario(paulo, (db) => db.query("update public.negocios set cliente_aceite = 'aceito' where id = $1", [id])),
    ).rejects.toThrow();
  });
});
