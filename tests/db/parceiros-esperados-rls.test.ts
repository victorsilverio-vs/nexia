import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("parceiros esperados", () => {
  let b: Banco;
  let lola: string;
  let ana: string;
  let paulo: string;

  beforeEach(async () => {
    b = await criarBanco();
    await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = $1", [paulo]);
  });

  const anotar = (quem: string, email: string) =>
    b.comoUsuario(quem, (db) => db.query("insert into public.parceiros_esperados (email) values ($1)", [email]));
  const ver = (quem: string) => b.comoUsuario(quem, (db) => db.query("select email from public.parceiros_esperados"));

  it("só a equipe anota e vê; membro e parceiro não", async () => {
    await anotar(lola, "novo@parceiro.com");
    await expect(anotar(ana, "x@y.com")).rejects.toThrow(/row-level security/);
    await expect(anotar(paulo, "x@y.com")).rejects.toThrow(/row-level security/);
    expect((await ver(ana)).rows).toHaveLength(0);
    expect((await ver(paulo)).rows).toHaveLength(0);
    expect((await ver(lola)).rows).toEqual([{ email: "novo@parceiro.com" }]);
  });

  it("e-mail em minúsculas e válido; usado não se apaga; só o servidor marca o uso", async () => {
    await expect(anotar(lola, "Maiusculo@x.com")).rejects.toThrow(/check constraint/);
    await expect(anotar(lola, "sem-arroba")).rejects.toThrow(/check constraint/);
    await anotar(lola, "a@b.com");
    await expect(b.comoUsuario(lola, (db) => db.query("update public.parceiros_esperados set usado_em = now()"))).rejects.toThrow(
      /permission denied/,
    );
    await b.comoServico((db) => db.query("update public.parceiros_esperados set usado_em = now()"));
    const r = await b.comoUsuario(lola, (db) => db.query("delete from public.parceiros_esperados"));
    expect(r.affectedRows ?? 0).toBe(0);
  });
});
