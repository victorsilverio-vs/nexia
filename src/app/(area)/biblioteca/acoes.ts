"use server";

import { revalidatePath } from "next/cache";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import { BUCKET_BIBLIOTECA, caminhoValido, lerModelo } from "@/lib/biblioteca/modelos";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type ResultadoBiblioteca = { ok: true; mensagem: string } | { ok: false; erro: string };

type Campos = { titulo: string; descricao: string; categoria: string; etapa: string; publicado: boolean; tipo?: string | null };

async function exigirAdmin() {
  const u = await obterUsuarioAtual();
  return u?.papel === "admin" ? u : null;
}

/** Registra um modelo cujo arquivo o admin já enviou ao Storage (o navegador envia direto, até 20 MB). */
export async function criarModelo(arquivo: string, nomeArquivo: string, campos: Campos): Promise<ResultadoBiblioteca> {
  if (!(await exigirAdmin())) return { ok: false, erro: "Só o admin publica na biblioteca." };
  if (!caminhoValido(arquivo)) return { ok: false, erro: "Arquivo inválido." };
  const dados = lerModelo(campos);
  const supabase = await criarClienteServidor();
  if (!dados.ok) {
    await supabase.storage.from(BUCKET_BIBLIOTECA).remove([arquivo]);
    return dados;
  }
  const { ok: _ok, ...linha } = dados;
  void _ok;
  const { error } = await supabase
    .from("biblioteca_modelos")
    .insert({ ...linha, arquivo, nome_arquivo: String(nomeArquivo).slice(0, 200) || "modelo" });
  if (error) {
    await supabase.storage.from(BUCKET_BIBLIOTECA).remove([arquivo]);
    console.error("[biblioteca] falha ao criar modelo", { codigo: error.code });
    if (error.code === "23505") return { ok: false, erro: "Este tipo de contrato já tem modelo. Edite ou apague o atual." };
    return { ok: false, erro: "Não conseguimos salvar o modelo. Tente de novo." };
  }
  revalidatePath("/biblioteca");
  return { ok: true, mensagem: dados.publicado ? "Modelo publicado." : "Modelo salvo (ainda não publicado)." };
}

export async function editarModelo(id: number, campos: Campos): Promise<ResultadoBiblioteca> {
  if (!(await exigirAdmin())) return { ok: false, erro: "Só o admin edita a biblioteca." };
  const dados = lerModelo({ ...campos, tipo: null });
  if (!dados.ok) return dados;
  const { ok: _ok, tipo: _tipo, ...linha } = dados;
  void _tipo;
  void _ok;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("biblioteca_modelos")
    .update({ ...linha, atualizado_em: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos salvar. Tente de novo." };
  revalidatePath("/biblioteca");
  return { ok: true, mensagem: "Salvo." };
}

export async function apagarModelo(id: number): Promise<ResultadoBiblioteca> {
  if (!(await exigirAdmin())) return { ok: false, erro: "Só o admin apaga da biblioteca." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("biblioteca_modelos").delete().eq("id", id).select("arquivo");
  if (error || !data?.length) return { ok: false, erro: "Não conseguimos apagar. Tente de novo." };
  await supabase.storage.from(BUCKET_BIBLIOTECA).remove([data[0].arquivo]);
  revalidatePath("/biblioteca");
  return { ok: true, mensagem: "Modelo apagado." };
}
