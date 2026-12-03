import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { enviarEmail } from "@/lib/email/enviar";
import { emailCodigoAceite } from "@/lib/email/modelos";
import { criarClienteServico } from "@/lib/supabase/servico";
import { TENTATIVAS_CODIGO, VALIDADE_CODIGO_MIN, gerarCodigo, hashCodigo } from "@/lib/termos/termo";
import { FINALIDADE_ACORDO, linhasDoBanco, textoAcordo, type LinhaAcordo, type StatusAcordo } from "./acordo";

export type Acordo = {
  id: string;
  perfilId: string;
  versao: number;
  linhas: LinhaAcordo[];
  condicoes: string;
  status: StatusAcordo;
  criadoEm: string;
  enviadoEm: string | null;
  aceitoEm: string | null;
  encerradoEm: string | null;
  aceiteId: number | null;
};

const CAMPOS = "id, perfil_id, versao, linhas, condicoes, status, criado_em, enviado_em, aceito_em, encerrado_em, aceite_id";

type Linha = {
  id: string;
  perfil_id: string;
  versao: number;
  linhas: unknown;
  condicoes: string | null;
  status: StatusAcordo;
  criado_em: string;
  enviado_em: string | null;
  aceito_em: string | null;
  encerrado_em: string | null;
  aceite_id: number | null;
};

export function deLinha(l: Linha): Acordo {
  return {
    id: l.id,
    perfilId: l.perfil_id,
    versao: l.versao,
    linhas: linhasDoBanco(l.linhas),
    condicoes: l.condicoes ?? "",
    status: l.status,
    criadoEm: l.criado_em,
    enviadoEm: l.enviado_em,
    aceitoEm: l.aceito_em,
    encerradoEm: l.encerrado_em,
    aceiteId: l.aceite_id,
  };
}

/** Acordos de uma pessoa, do mais novo ao mais antigo (o RLS decide o que cada um vê). */
export async function carregarAcordos(supabase: SupabaseClient, perfilId: string): Promise<Acordo[]> {
  const { data } = await supabase
    .from("acordos_comerciais")
    .select(CAMPOS)
    .eq("perfil_id", perfilId)
    .order("versao", { ascending: false });
  return ((data ?? []) as Linha[]).map(deLinha);
}

export async function carregarAcordo(supabase: SupabaseClient, id: string): Promise<Acordo | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.from("acordos_comerciais").select(CAMPOS).eq("id", id).maybeSingle();
  return data ? deLinha(data as Linha) : null;
}

/** Texto do acordo com os dados atuais da pessoa (lidos com a chave do servidor). */
export async function montarTexto(
  acordo: Acordo,
): Promise<{ texto: string; nome: string; email: string; dadosParte: Record<string, unknown> } | null> {
  const db = criarClienteServico();
  const [{ data: perfil }, { data: contrato }] = await Promise.all([
    db.from("perfis").select("nome, email, papel").eq("id", acordo.perfilId).maybeSingle(),
    db.from("dados_contratuais").select("tipo_pessoa, nome, documento").eq("perfil_id", acordo.perfilId).maybeSingle(),
  ]);
  if (!perfil?.email) return null;
  const papel = perfil.papel === "parceiro" ? "parceiro" : "membro";
  const nome = contrato?.nome || perfil.nome || perfil.email;
  const dadosParte = {
    papel,
    nome,
    tipoPessoa: contrato?.tipo_pessoa ?? null,
    documento: contrato?.documento ?? null,
    email: perfil.email,
  };
  const texto = textoAcordo({
    versao: acordo.versao,
    papel,
    nome,
    tipoPessoa: contrato?.tipo_pessoa ?? null,
    documento: contrato?.documento ?? null,
    email: perfil.email,
    linhas: acordo.linhas,
    condicoes: acordo.condicoes,
  });
  return { texto, nome, email: perfil.email, dadosParte };
}

/** Envia o código de confirmação do aceite (um por minuto, no máximo). */
export async function enviarCodigoAcordo(perfilId: string, email: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  const db = criarClienteServico();
  const umMinutoAtras = new Date(Date.now() - 60_000).toISOString();
  const { data: recente } = await db
    .from("codigos_confirmacao")
    .select("id")
    .eq("perfil_id", perfilId)
    .eq("finalidade", FINALIDADE_ACORDO)
    .gte("criado_em", umMinutoAtras)
    .limit(1);
  if (recente?.length) return { ok: false, erro: "Acabamos de enviar um código. Espere um minuto para pedir outro." };
  const codigo = gerarCodigo();
  const { error } = await db.from("codigos_confirmacao").insert({
    perfil_id: perfilId,
    finalidade: FINALIDADE_ACORDO,
    codigo_hash: hashCodigo(perfilId, codigo),
    expira_em: new Date(Date.now() + VALIDADE_CODIGO_MIN * 60_000).toISOString(),
  });
  if (error) return { ok: false, erro: "Não conseguimos gerar o código. Tente de novo." };
  const { assunto, html } = emailCodigoAceite(codigo, "acordo");
  const envio = await enviarEmail(email, assunto, html);
  return envio.enviado
    ? { ok: true }
    : { ok: false, erro: "Não conseguimos enviar o e-mail com o código. Tente de novo em instantes." };
}

/** Confere o código mais recente; marca como usado se estiver certo. */
export async function conferirCodigoAcordo(
  perfilId: string,
  codigo: string,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const db = criarClienteServico();
  const { data: registro } = await db
    .from("codigos_confirmacao")
    .select("id, codigo_hash, expira_em, tentativas, usado_em")
    .eq("perfil_id", perfilId)
    .eq("finalidade", FINALIDADE_ACORDO)
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!registro || registro.usado_em || new Date(registro.expira_em).getTime() < Date.now()) {
    return { ok: false, erro: "Código expirado. Peça um novo." };
  }
  if (registro.tentativas >= TENTATIVAS_CODIGO) return { ok: false, erro: "Muitas tentativas. Peça um novo código." };
  await db
    .from("codigos_confirmacao")
    .update({ tentativas: registro.tentativas + 1 })
    .eq("id", registro.id);
  if (hashCodigo(perfilId, codigo ?? "") !== registro.codigo_hash) return { ok: false, erro: "Código incorreto." };
  await db.from("codigos_confirmacao").update({ usado_em: new Date().toISOString() }).eq("id", registro.id);
  return { ok: true };
}
