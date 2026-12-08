import { beforeEach, describe, expect, it } from "vitest";
import { criarBanco, type Banco } from "./banco-de-teste";

type Linha = { conversa_agendada_em: string | null; candidatura_hub_em: string | null };

describe("dossiê: conversa única e candidatura ao Hub", () => {
  let b: Banco;
  let admin: string;
  let membroA: string;
  let membroB: string;

  const de = async (id: string) =>
    (await b.db.query<Linha>("select conversa_agendada_em, candidatura_hub_em from public.dossies where membro_id = $1", [id]))
      .rows[0];

  beforeEach(async () => {
    b = await criarBanco();
    admin = await b.criarUsuario("contato@ecossistemavs.com.br");
    membroA = await b.criarUsuario("a@exemplo.com", { nome: "A" });
    membroB = await b.criarUsuario("b@exemplo.com", { nome: "B" });
  });

  it("membro registra a conversa uma vez; a data não muda depois", async () => {
    await b.comoUsuario(membroA, (db) => db.query("select public.registrar_conversa_agendada()"));
    const primeira = (await de(membroA)).conversa_agendada_em;
    expect(primeira).not.toBeNull();
    await b.comoUsuario(membroA, (db) => db.query("select public.registrar_conversa_agendada()"));
    expect((await de(membroA)).conversa_agendada_em).toEqual(primeira);
    expect((await de(membroB)).conversa_agendada_em).toBeNull();
  });

  it("membro não grava a coluna direto", async () => {
    await expect(
      b.comoUsuario(membroA, (db) =>
        db.query("update public.dossies set conversa_agendada_em = null, candidatura_hub_em = now() where membro_id = $1", [
          membroA,
        ]),
      ),
    ).rejects.toThrow();
  });

  it("candidatura ao Hub fica registrada só para quem marcou", async () => {
    await b.comoUsuario(membroA, (db) => db.query("select public.candidatar_ao_hub()"));
    expect((await de(membroA)).candidatura_hub_em).not.toBeNull();
    expect((await de(membroB)).candidatura_hub_em).toBeNull();
  });

  it("só o admin libera nova conversa", async () => {
    await b.comoUsuario(membroA, (db) => db.query("select public.registrar_conversa_agendada()"));
    await expect(
      b.comoUsuario(membroB, (db) => db.query("select public.liberar_nova_conversa($1)", [membroA])),
    ).rejects.toThrow();
    await b.comoUsuario(admin, (db) => db.query("select public.liberar_nova_conversa($1)", [membroA]));
    expect((await de(membroA)).conversa_agendada_em).toBeNull();
  });
});
