import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("Oportunidades: parecer guardado e mapa para quem vê", () => {
  let b: Banco;
  let admin: string;
  let ana: string; // autora
  let bia: string; // membro
  let paulo: string; // parceiro
  let id: string;

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    ana = await b.criarUsuario("ana@exemplo.com");
    bia = await b.criarUsuario("bia@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
    id = await b
      .comoUsuario(ana, (db) =>
        db.query<{ id: string }>(
          `insert into public.oportunidades (autor_id, tipo, titulo, resumo, uf, cidade, bairro, dados)
           values ($1, 'terreno', 'Terreno no Setor Bueno', 'Terreno de esquina com opção de permuta assinada.', 'GO', 'Goiânia', 'Setor Bueno', '{}')
           returning id`,
          [ana],
        ),
      )
      .then((r) => r.rows[0].id);
    await b.comoUsuario(ana, (db) =>
      db.query(
        "insert into public.oportunidades_privado (oportunidade_id, endereco, link_mapa) values ($1, 'Rua 1, 100', 'https://maps.google.com/?q=-16.7,-49.2')",
        [id],
      ),
    );
  });

  const pareceres = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db
        .query<{
          status: string;
          nota: string | null;
        }>("select status, nota from public.oportunidades_pareceres where oportunidade_id = $1 order by criado_em, status", [id])
        .then((r) => r.rows),
    );
  const mapa = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ m: string | null }>("select public.mapa_da_oportunidade($1) as m", [id]).then((r) => r.rows[0].m),
    );
  const decidir = (sql: string) =>
    b.comoUsuario(admin, (db) => db.query(`update public.oportunidades set ${sql} where id = $1`, [id]));

  it("cada decisão do admin fica no histórico; o autor e a equipe leem, os outros não", async () => {
    await decidir("status = 'pedido_ajuste', nota_admin = 'Falta a matrícula.'");
    // A autora ajusta: volta para análise, sem apagar o histórico.
    await b.comoUsuario(ana, (db) =>
      db.query("update public.oportunidades set resumo = resumo || ' Matrícula anexada.' where id = $1", [id]),
    );
    await decidir(
      "status = 'publicada', nota_admin = 'Aprovada. Procure a VS para o estudo de viabilidade.', preferencia_ate = now(), expira_em = now() + interval '90 days'",
    );
    const esperado = [
      { status: "pedido_ajuste", nota: "Falta a matrícula." },
      { status: "publicada", nota: "Aprovada. Procure a VS para o estudo de viabilidade." },
    ];
    expect(await pareceres(ana)).toEqual(esperado);
    expect(await pareceres(admin)).toEqual(esperado);
    expect(await pareceres(bia)).toEqual([]);
    // Ninguém grava o histórico direto.
    await expect(
      b.comoUsuario(ana, (db) =>
        db.query("insert into public.oportunidades_pareceres (oportunidade_id, status, nota) values ($1, 'publicada', 'x')", [
          id,
        ]),
      ),
    ).rejects.toThrow();
  });

  it("o mapa aparece para membro e parceiro quando está na vitrine, sem interesse; o endereço não", async () => {
    expect(await mapa(bia)).toBeNull(); // em análise: só autor e equipe
    expect(await mapa(ana)).toContain("maps.google.com");
    expect(await mapa(admin)).toContain("maps.google.com");
    await decidir("status = 'publicada', preferencia_ate = now() - interval '1 minute', expira_em = now() + interval '90 days'");
    expect(await mapa(bia)).toContain("maps.google.com");
    expect(await mapa(paulo)).toContain("maps.google.com");
    const enderecos = await b.comoUsuario(bia, (db) =>
      db.query("select endereco from public.oportunidades_privado").then((r) => r.rows.length),
    );
    expect(enderecos).toBe(0);
  });
});
