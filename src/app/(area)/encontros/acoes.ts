"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { fraseDecisao, lerCaso, lerDecisao } from "@/lib/casos-live/regras";
import { enviarEmail } from "@/lib/email/enviar";
import { emailCasoLive } from "@/lib/email/modelos";
import { origemDoSite } from "@/lib/site";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type ResultadoCaso = { ok: true; mensagem: string } | { ok: false; erro: string };

/** O membro candidata um caso para a Live (um em análise por vez; o banco confere). */
export async function candidatarCaso(_a: ResultadoCaso | null, fd: FormData): Promise<ResultadoCaso> {
  const usuario = await obterUsuarioAtual();
  if (usuario?.papel !== "membro") return { ok: false, erro: "Só membros candidatam casos." };
  const caso = lerCaso({
    titulo: String(fd.get("titulo") ?? ""),
    pedido: String(fd.get("pedido") ?? ""),
    duvida: String(fd.get("duvida") ?? ""),
    exposicao: String(fd.get("exposicao") ?? ""),
    empreendimento: String(fd.get("empreendimento") ?? ""),
  });
  if (!caso.ok) return caso;
  const { ok: _ok, ...linha } = caso;
  void _ok;
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("casos_live").insert({ ...linha, membro_id: usuario.id });
  if (error) {
    if (error.code === "23505") return { ok: false, erro: "Você já tem um caso em análise. Espere a decisão ou desista dele." };
    console.error("[casos-live] falha ao candidatar", { codigo: error.code });
    return { ok: false, erro: "Não conseguimos enviar agora. Tente de novo." };
  }
  revalidatePath("/encontros");
  revalidatePath("/mesa/casos");
  return { ok: true, mensagem: "Caso enviado. O Victor decide e você recebe a resposta por e-mail." };
}

export async function desistirCaso(id: string): Promise<ResultadoCaso> {
  const usuario = await obterUsuarioAtual();
  if (!usuario || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, erro: "Pedido inválido." };
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("casos_live").delete().eq("id", id).select("id");
  if (!data?.length) return { ok: false, erro: "Só dá para desistir enquanto o caso está em análise." };
  revalidatePath("/encontros");
  revalidatePath("/mesa/casos");
  return { ok: true, mensagem: "Pedido retirado." };
}

/** Só o admin: decide o caso e avisa o membro por e-mail. */
export async function decidirCaso(id: string, _a: ResultadoCaso | null, fd: FormData): Promise<ResultadoCaso> {
  const usuario = await obterUsuarioAtual();
  if (usuario?.papel !== "admin") return { ok: false, erro: "Só o admin decide os casos." };
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, erro: "Pedido inválido." };
  const d = lerDecisao({
    status: String(fd.get("status") ?? ""),
    data: String(fd.get("data") ?? ""),
    resposta: String(fd.get("resposta") ?? ""),
  });
  if (!d.ok) return d;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("casos_live")
    .update({ status: d.status, data_live: d.data_live, resposta: d.resposta })
    .eq("id", id)
    .select("membro_id, titulo");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };

  const { data: membro } = await supabase.from("perfis").select("nome, email").eq("id", data[0].membro_id).maybeSingle();
  if (membro?.email && d.status !== "apresentado") {
    const { assunto, html } = emailCasoLive(
      membro.nome ?? "",
      data[0].titulo,
      fraseDecisao(d.status, d.data_live),
      d.resposta,
      `${await origemDoSite()}/encontros`,
    );
    after(() => enviarEmail(membro.email, assunto, html));
  }
  revalidatePath("/mesa/casos");
  revalidatePath("/encontros");
  return {
    ok: true,
    mensagem: d.status === "apresentado" ? "Marcado como apresentado." : "Decisão salva. O membro recebeu um e-mail.",
  };
}
