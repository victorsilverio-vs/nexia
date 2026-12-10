import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("Taxa de Negócio por Pix direto", () => {
  let b: Banco;
  let admin: string;
  let lola: string; // equipe
  let ana: string; // membro que indicou
  let bia: string; // membro sem relação
  let paulo: string; // parceiro prestador
  let negocio: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    bia = await b.criarUsuario("bia@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
    await b.db.query("insert into public.parceiros (perfil_id, nome_publico, visivel) values ($1, 'Paulo Crédito', true)", [
      paulo,
    ]);
    const { rows } = await b.db.query<{ id: string }>(
      `insert into public.negocios (prestador_id, indicador_id, cliente_nome, servico, status, valor_fechado, fechado_em)
       values ($1, $2, 'Cliente X', 'Crédito', 'fechado', 100000, '2026-12-01') returning id`,
      [paulo, ana],
    );
    negocio = rows[0].id;
  });

  const cadastrarPix = (quem: string, chave: string) =>
    b.comoUsuario(quem, (db) =>
      db.query("insert into public.chaves_pix (perfil_id, tipo, chave, titular) values ($1, 'email', $2, 'Titular')", [
        quem,
        chave,
      ]),
    );
  const pixDoNegocio = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ destino: string; chave: string | null; recebedor_id: string | null }>(
        "select destino, chave, recebedor_id from public.pix_do_negocio($1) order by destino desc",
        [negocio],
      ),
    );
  const pagar = (quem: string, destino: string, comprovante = `${paulo}/${negocio}/pix.pdf`) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ id: string; recebedor_id: string | null }>(
        `insert into public.negocios_pagamentos (negocio_id, destino, valor, pago_em, comprovante)
         values ($1, $2, 2500, '2026-12-05', $3) returning id, recebedor_id`,
        [negocio, destino, comprovante],
      ),
    );
  // O Pix libera quando o cliente paga (o prestador registra o recebimento), sem esperar a conferência da equipe.
  const conferir = () =>
    b.comoUsuario(paulo, (db) =>
      db.query(
        "insert into public.negocios_recebimentos (negocio_id, valor, recebido_em) values ($1, 100000, (now() at time zone 'America/Sao_Paulo')::date)",
        [negocio],
      ),
    );

  it("chave Pix: só o dono cadastra e altera; equipe lê; outros membros não veem", async () => {
    await cadastrarPix(ana, "ana@pix.com");
    await expect(
      b.comoUsuario(bia, (db) =>
        db.query("insert into public.chaves_pix (perfil_id, tipo, chave, titular) values ($1, 'email', 'x@y.com', 'X')", [ana]),
      ),
    ).rejects.toThrow(/row-level security/);
    const ver = (quem: string) => b.comoUsuario(quem, (db) => db.query("select chave from public.chaves_pix"));
    expect((await ver(ana)).rows).toHaveLength(1);
    expect((await ver(lola)).rows).toHaveLength(1);
    expect((await ver(bia)).rows).toHaveLength(0);
    expect((await ver(paulo)).rows).toHaveLength(0);
    await b.comoUsuario(bia, (db) => db.query("update public.chaves_pix set chave = 'roubo@x.com'"));
    expect((await b.db.query<{ chave: string }>("select chave from public.chaves_pix")).rows[0].chave).toBe("ana@pix.com");
  });

  it("o prestador só vê as chaves (VS e quem indicou) depois que o cliente paga", async () => {
    await cadastrarPix(admin, "pix@vs.com");
    await cadastrarPix(ana, "ana@pix.com");
    await expect(pixDoNegocio(paulo)).rejects.toThrow(/sem permissão/);
    await expect(pixDoNegocio(bia)).rejects.toThrow(/sem permissão/);
    await conferir();
    const r = (await pixDoNegocio(paulo)).rows;
    expect(r).toEqual([
      { destino: "vs", chave: "pix@vs.com", recebedor_id: admin },
      { destino: "indicador", chave: "ana@pix.com", recebedor_id: ana },
    ]);
    expect((await pixDoNegocio(lola)).rows).toHaveLength(2);
  });

  it("sem chave cadastrada, a linha vem sem chave; sem indicador, só a VS", async () => {
    await conferir();
    const r = (await pixDoNegocio(paulo)).rows;
    expect(r.map((x) => [x.destino, x.chave])).toEqual([
      ["vs", null],
      ["indicador", null],
    ]);
    await b.db.query("update public.negocios set indicador_id = null where id = $1", [negocio]);
    expect((await pixDoNegocio(paulo)).rows.map((x) => x.destino)).toEqual(["vs"]);
  });

  it("pagamento: o prestador registra depois que o cliente paga; quem recebe confirma; o registro não muda", async () => {
    await cadastrarPix(admin, "pix@vs.com");
    await expect(pagar(paulo, "vs")).rejects.toThrow(/row-level security/);
    await conferir();
    await expect(pagar(paulo, "vs", `${ana}/outro.pdf`)).rejects.toThrow(/pasta do prestador/);
    await expect(pagar(bia, "vs")).rejects.toThrow(/row-level security/);
    const vs = (await pagar(paulo, "vs")).rows[0];
    const ind = (await pagar(paulo, "indicador")).rows[0];
    expect(vs.recebedor_id).toBe(admin);
    expect(ind.recebedor_id).toBe(ana);

    const ver = (quem: string) =>
      b.comoUsuario(quem, (db) =>
        db.query<{ destino: string }>("select destino from public.negocios_pagamentos order by destino"),
      );
    expect((await ver(paulo)).rows).toHaveLength(2);
    expect((await ver(ana)).rows.map((x) => x.destino)).toEqual(["indicador"]);
    expect((await ver(bia)).rows).toHaveLength(0);

    // Ana confirma o dela; não consegue confirmar o da VS nem mudar o valor.
    await b.comoUsuario(ana, (db) => db.query("update public.negocios_pagamentos set confirmado_em = now()"));
    await expect(
      b.comoUsuario(ana, (db) => db.query("update public.negocios_pagamentos set valor = 1 where id = $1", [ind.id])),
    ).rejects.toThrow(/permission denied/);
    const estado = async () =>
      (
        await b.db.query<{ destino: string; confirmado_por: string | null }>(
          "select destino, confirmado_por from public.negocios_pagamentos order by destino",
        )
      ).rows;
    expect(await estado()).toEqual([
      { destino: "indicador", confirmado_por: ana },
      { destino: "vs", confirmado_por: null },
    ]);
    await b.comoUsuario(lola, (db) =>
      db.query("update public.negocios_pagamentos set confirmado_em = now() where id = $1", [vs.id]),
    );
    expect((await estado())[1].confirmado_por).toBe(lola);

    // Confirmado, o prestador não apaga.
    await b.comoUsuario(paulo, (db) => db.query("delete from public.negocios_pagamentos"));
    expect(await estado()).toHaveLength(2);
  });

  it("sem parte de quem indicou, não há Pix para indicador", async () => {
    await b.db.query("update public.negocios set indicador_id = null where id = $1", [negocio]);
    await conferir();
    await expect(pagar(paulo, "indicador")).rejects.toThrow(/não tem parte/);
  });

  it("quem recebeu vê o comprovante do Pix; outros não", async () => {
    await conferir();
    const nome = `${paulo}/${negocio}/pix.pdf`;
    await b.comoUsuario(paulo, (db) => db.query("insert into storage.objects (bucket_id, name) values ('negocios', $1)", [nome]));
    const ver = (quem: string) =>
      b.comoUsuario(quem, (db) => db.query("select name from storage.objects where bucket_id = 'negocios'"));
    expect((await ver(ana)).rows).toHaveLength(0);
    await pagar(paulo, "indicador", nome);
    expect((await ver(ana)).rows).toHaveLength(1);
    expect((await ver(bia)).rows).toHaveLength(0);
  });

  it("parceiro isento não conta para o desconto por indicação", async () => {
    await b.db.query(
      "insert into public.assinaturas (membro_id, asaas_cliente_id, origem, ciclo, status) values ($1, 'cus_p', 'Parceiro isento', 'mensal', 'ativa')",
      [paulo],
    );
    const { rows } = await b.comoServico((db) =>
      db.query<{ conta: boolean }>("select public.indicacao_conta($1) as conta", [paulo]),
    );
    expect(rows[0].conta).toBe(false);
  });
});
