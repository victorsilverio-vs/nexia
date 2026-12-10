import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("negócios como CRM compartilhado", () => {
  let b: Banco;
  let admin: string;
  let lola: string; // equipe
  let ana: string; // membro que indica
  let paulo: string; // parceiro prestador
  let negocio: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
    await b.db.query("insert into public.parceiros (perfil_id, nome_publico, visivel) values ($1, 'Paulo Crédito', true)", [
      paulo,
    ]);
    const { rows } = await b.comoUsuario(ana, (db) =>
      db.query<{ id: string }>(
        `insert into public.negocios (prestador_id, indicador_id, cliente_nome, servico)
         values ($1, $2, 'Construtora Alfa', 'Crédito associativo') returning id`,
        [paulo, ana],
      ),
    );
    negocio = rows[0].id;
  });

  const mudar = (quem: string, set: string, params: unknown[] = []) =>
    b.comoUsuario(quem, (db) => db.query(`update public.negocios set ${set} where id = $1`, [negocio, ...params]));
  const linha = async () =>
    (
      await b.db.query<{
        status: string;
        percentual_taxa: string | null;
        percentual_manual: string | null;
        proposta_status: string | null;
        visto_prestador_em: string | null;
      }>(
        "select status, percentual_taxa::text, percentual_manual::text, proposta_status, visto_prestador_em::text from public.negocios where id = $1",
        [negocio],
      )
    ).rows[0];
  const eventos = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ tipo: string }>("select tipo from public.negocios_eventos where negocio_id = $1 order by em, tipo", [negocio]),
    );
  const fechar = () =>
    mudar(paulo, "status = 'fechado', valor_fechado = 100000, fechado_em = (now() at time zone 'America/Sao_Paulo')::date");
  const receber = (quem = paulo, data = "(now() at time zone 'America/Sao_Paulo')::date") =>
    b.comoUsuario(quem, (db) =>
      db.query(`insert into public.negocios_recebimentos (negocio_id, valor, recebido_em) values ($1, 30000, ${data})`, [
        negocio,
      ]),
    );

  it("indicação chega como novidade; só o prestador apaga a marca ao abrir", async () => {
    expect((await linha()).visto_prestador_em).toBeNull();
    await b.comoUsuario(ana, (db) => db.query("select public.marcar_negocio_visto($1)", [negocio]));
    expect((await linha()).visto_prestador_em).toBeNull();
    await b.comoUsuario(paulo, (db) => db.query("select public.marcar_negocio_visto($1)", [negocio]));
    expect((await linha()).visto_prestador_em).not.toBeNull();
  });

  it("cada passo fica na linha do tempo, com data; prestador e quem indicou veem", async () => {
    await mudar(paulo, "status = 'em_contato'");
    await mudar(paulo, "status = 'reuniao_marcada', reuniao_em = (now() at time zone 'America/Sao_Paulo')::date + 3");
    await mudar(paulo, "status = 'proposta_enviada'");
    await fechar();
    const tipos = (await eventos(ana)).rows.map((e) => e.tipo);
    expect(tipos.filter((t) => t === "status")).toHaveLength(4);
    expect(tipos).toContain("registrado");
    expect((await eventos(paulo)).rows).toHaveLength(5);
  });

  it("recebimento: só em negócio fechado, sem data futura; depois dele o prestador não muda o fechamento", async () => {
    await expect(receber()).rejects.toThrow(/só negócio fechado/);
    await fechar();
    await expect(receber(paulo, "(now() at time zone 'America/Sao_Paulo')::date + 5")).rejects.toThrow(/no futuro/);
    await expect(receber(ana)).rejects.toThrow(/row-level security/);
    await receber();
    await expect(mudar(paulo, "valor_fechado = 50000")).rejects.toThrow(/o cliente já pagou/);
    await expect(mudar(paulo, "percentual_proposto = 1, motivo_proposta = 'x'")).rejects.toThrow(/o cliente já pagou/);
    await mudar(lola, "valor_fechado = 90000");
    expect((await eventos(ana)).rows.map((e) => e.tipo)).toContain("recebimento");
  });

  it("negociação diferenciada: fica pendente, segura o Pix, só o admin decide e fica registrado", async () => {
    await fechar();
    await mudar(paulo, "percentual_proposto = 3, motivo_proposta = 'Cliente grande, margem apertada'");
    expect((await linha()).proposta_status).toBe("pendente");
    await receber();
    const liberado = async () =>
      (
        await b.comoUsuario(paulo, (db) =>
          db.query<{ ok: boolean }>("select public.negocio_liberado_para_pagar($1) as ok", [negocio]),
        )
      ).rows[0].ok;
    expect(await liberado()).toBe(false);
    // O prestador não decide a própria proposta; a equipe também não.
    await expect(mudar(paulo, "proposta_status = 'aceita'")).rejects.toThrow(/permission denied/);
    await expect(
      b.comoUsuario(lola, (db) => db.query("select public.decidir_taxa_diferenciada($1, true, 'ok')", [negocio])),
    ).rejects.toThrow(/só o admin/);
    await b.comoUsuario(admin, (db) => db.query("select public.decidir_taxa_diferenciada($1, true, 'Combinado')", [negocio]));
    expect(await linha()).toMatchObject({ proposta_status: "aceita", percentual_manual: "3.00", percentual_taxa: "3.00" });
    expect(await liberado()).toBe(true);
    const { rows } = await b.db.query<{ objeto_tipo: string; decisao: string }>(
      "select objeto_tipo, decisao from public.aprovacoes where objeto_id = $1",
      [negocio],
    );
    expect(rows).toEqual([{ objeto_tipo: "negocio_taxa", decisao: "publicado" }]);
    // Quem indicou vê que a taxa foi definida, não a negociação.
    const daAna = (await eventos(ana)).rows.map((e) => e.tipo);
    expect(daAna).toContain("taxa_definida");
    expect(daAna).not.toContain("proposta_pendente");
    expect((await eventos(paulo)).rows.map((e) => e.tipo)).toContain("proposta_pendente");
  });

  it("recusa mantém a taxa da tabela", async () => {
    await fechar();
    await mudar(paulo, "percentual_proposto = 1, motivo_proposta = 'Desconto'");
    await b.comoUsuario(admin, (db) => db.query("select public.decidir_taxa_diferenciada($1, false, 'Fica 5%')", [negocio]));
    expect(await linha()).toMatchObject({ proposta_status: "recusada", percentual_manual: null, percentual_taxa: "5.00" });
  });

  it("indicação para a VS: 10% a quem indicou, sem parte da VS", async () => {
    const { rows } = await b.comoUsuario(ana, (db) =>
      db.query<{ id: string }>(
        `insert into public.negocios (prestador_id, indicador_id, cliente_nome, servico)
         values ($1, $2, 'Investidor Beta', 'Estudo de viabilidade') returning id`,
        [admin, ana],
      ),
    );
    const id = rows[0].id;
    await b.comoUsuario(admin, (db) =>
      db.query(
        "update public.negocios set status = 'fechado', valor_fechado = 20000, fechado_em = (now() at time zone 'America/Sao_Paulo')::date where id = $1",
        [id],
      ),
    );
    const { rows: n } = await b.db.query<{ percentual_taxa: string; parte_indicador_pct: string }>(
      "select percentual_taxa::text, parte_indicador_pct::text from public.negocios where id = $1",
      [id],
    );
    expect(n[0]).toEqual({ percentual_taxa: "10.00", parte_indicador_pct: "100.00" });
    await b.comoUsuario(admin, (db) =>
      db.query(
        "insert into public.negocios_recebimentos (negocio_id, valor, recebido_em) values ($1, 20000, (now() at time zone 'America/Sao_Paulo')::date)",
        [id],
      ),
    );
    const { rows: pix } = await b.comoUsuario(admin, (db) =>
      db.query<{ destino: string }>("select destino from public.pix_do_negocio($1)", [id]),
    );
    expect(pix.map((p) => p.destino)).toEqual(["indicador"]);
    await expect(
      b.comoUsuario(admin, (db) =>
        db.query(
          `insert into public.negocios_pagamentos (negocio_id, destino, valor, pago_em, comprovante)
           values ($1, 'vs', 100, (now() at time zone 'America/Sao_Paulo')::date, $2)`,
          [id, `${admin}/${id}/pix.pdf`],
        ),
      ),
    ).rejects.toThrow(/a VS é a prestadora/);
  });

  it("apagar o negócio leva junto recebimentos e linha do tempo", async () => {
    await fechar();
    await receber();
    await b.comoUsuario(lola, (db) => db.query("delete from public.negocios where id = $1", [negocio]));
    const { rows } = await b.db.query<{ n: number }>("select count(*)::int as n from public.negocios_eventos");
    expect(rows[0].n).toBe(0);
  });
});
