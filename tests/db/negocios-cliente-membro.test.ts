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

  const responder = (quem: string, id: string, aceitar: boolean) =>
    b.comoUsuario(quem, (db) => db.query("select public.responder_indicacao_prestador($1, $2)", [id, aceitar]));
  const minhas = () =>
    b.comoUsuario(bia, (db) =>
      db.query<{ aceite: string; status: string }>("select * from public.indicacoes_como_cliente()").then((r) => r.rows),
    );

  it("membro indicado por outro membro: quem atende aceita; só então vai o contato e a Bia fica sabendo", async () => {
    const id = (await indicar(ana, bia)).rows[0].id;
    expect(await ver(id)).toMatchObject({ cliente_nome: "Bia Lima", cliente_contato: null, cliente_aceite: "pendente" });
    // Antes do aceite: quem atende não avança e a Bia não vê nada.
    await expect(
      b.comoUsuario(paulo, (db) => db.query("update public.negocios set status = 'em_contato' where id = $1", [id])),
    ).rejects.toThrow(/aceite a indicação/);
    expect(await minhas()).toEqual([]);
    // Só quem atende responde (nem quem indicou, nem a própria Bia).
    await expect(responder(ana, id, true)).rejects.toThrow(/não encontrada/);
    await expect(responder(bia, id, true)).rejects.toThrow(/não encontrada/);
    await responder(paulo, id, true);
    await expect(responder(paulo, id, false)).rejects.toThrow(/já foi respondida/);
    expect(await ver(id)).toMatchObject({ cliente_contato: "(61) 99999-0000", cliente_aceite: "aceito" });
    expect(await minhas()).toMatchObject([{ aceite: "aceito", status: "novo" }]);
    // A Bia acompanha os passos, sem valores.
    await b.comoUsuario(paulo, (db) => db.query("update public.negocios set status = 'em_contato' where id = $1", [id]));
    const passos = await b.comoUsuario(bia, (db) =>
      db.query<{ passo: string }>("select passo from public.andamento_como_cliente()").then((r) => r.rows.map((x) => x.passo)),
    );
    expect(passos).toEqual(["em_contato"]);
    expect(await minhas()).toMatchObject([{ status: "em_contato" }]);
    // Ninguém de fora lê o andamento da Bia.
    expect((await b.comoUsuario(ana, (db) => db.query("select * from public.andamento_como_cliente()"))).rows).toEqual([]);
  });

  it("quem atende recusa: o negócio fica perdido, sem contato, e a Bia nunca fica sabendo", async () => {
    const id = (await indicar(ana, bia)).rows[0].id;
    await responder(paulo, id, false);
    expect(await ver(id)).toMatchObject({ cliente_contato: null, cliente_aceite: "recusado", status: "perdido" });
    expect(await minhas()).toEqual([]);
  });

  it("indicação da VS: o contato vai direto e a Bia já acompanha", async () => {
    const id = (await indicar(admin, bia, null)).rows[0].id;
    expect(await ver(id)).toMatchObject({ cliente_contato: "(61) 99999-0000", cliente_aceite: "aceito" });
    expect(await minhas()).toHaveLength(1);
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
