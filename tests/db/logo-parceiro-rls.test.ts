import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

describe("Logomarca do parceiro", () => {
  let b: Banco;
  let lola: string; // equipe
  let ana: string; // membro
  let paulo: string; // parceiro
  let rita: string; // outro parceiro

  beforeEach(async () => {
    b = await criarBanco();
    await b.criarUsuario("contato@ecossistemavs.com.br");
    lola = await b.criarUsuario("lola@exemplo.com");
    ana = await b.criarUsuario("ana@exemplo.com");
    paulo = await b.criarUsuario("paulo@credito.com");
    rita = await b.criarUsuario("rita@obra.com");
    await b.db.query("update public.perfis set papel = 'equipe' where id = $1", [lola]);
    await b.db.query("update public.perfis set papel = 'parceiro' where id = any($1)", [[paulo, rita]]);
  });

  const enviar = (quem: string, nome: string) =>
    b.comoUsuario(quem, (db) => db.query("insert into storage.objects (bucket_id, name) values ('parceiros-logo', $1)", [nome]));
  const ver = (quem: string) =>
    b.comoUsuario(quem, (db) =>
      db.query<{ name: string }>("select name from storage.objects where bucket_id = 'parceiros-logo'"),
    );
  const salvar = (quem: string, perfil: string, logo: string) =>
    b.comoUsuario(quem, (db) => db.query("insert into public.parceiros (perfil_id, logo) values ($1, $2)", [perfil, logo]));

  it("o parceiro envia só na própria pasta; membro não envia", async () => {
    await enviar(paulo, `${paulo}/logo-1.png`);
    await expect(enviar(paulo, `${rita}/logo-1.png`)).rejects.toThrow(/row-level security/);
    await expect(enviar(ana, `${ana}/logo-1.png`)).rejects.toThrow(/row-level security/);
    await enviar(lola, `${rita}/logo-2.png`);
  });

  it("a logo do perfil precisa estar na pasta do parceiro", async () => {
    await expect(salvar(paulo, paulo, `${rita}/logo-1.png`)).rejects.toThrow(/fora da pasta/);
    await salvar(paulo, paulo, `${paulo}/logo-1.png`);
  });

  it("membro vê só a logo em uso de parceiro visível; equipe e o dono veem tudo", async () => {
    await enviar(paulo, `${paulo}/logo-1.png`);
    await enviar(paulo, `${paulo}/logo-velha.png`);
    await salvar(paulo, paulo, `${paulo}/logo-1.png`);
    expect((await ver(ana)).rows).toHaveLength(0);
    await b.db.query("update public.parceiros set visivel = true where perfil_id = $1", [paulo]);
    expect((await ver(ana)).rows.map((r) => r.name)).toEqual([`${paulo}/logo-1.png`]);
    expect((await ver(rita)).rows.map((r) => r.name)).toEqual([`${paulo}/logo-1.png`]);
    expect((await ver(paulo)).rows).toHaveLength(2);
    expect((await ver(lola)).rows).toHaveLength(2);
  });
});
