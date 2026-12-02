import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { exigirUsuario, type UsuarioAtual } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { TERMO_ADESAO, textoCondicaoPromocional, type AssinaturaResumo, type DadosParte } from "./termo";

/** O membro aceitou a versão vigente do Termo de Adesão? */
export async function termoAceito(supabase: SupabaseClient, perfilId: string): Promise<boolean> {
  const { data } = await supabase
    .from("aceites_termo")
    .select("id")
    .eq("perfil_id", perfilId)
    .eq("termo", TERMO_ADESAO.termo)
    .eq("versao", TERMO_ADESAO.versao)
    .limit(1);
  return Boolean(data?.length);
}

/**
 * Para telas de membro: exige login e, se for membro, o aceite do Termo vigente.
 * Equipe e admin passam direto.
 */
export async function exigirUsuarioComTermo(): Promise<UsuarioAtual> {
  const usuario = await exigirUsuario();
  if (usuario.papel !== "membro") return usuario;
  const supabase = await criarClienteServidor();
  if (!(await termoAceito(supabase, usuario.id))) redirect("/termo");
  return usuario;
}

export type ContextoTermo = {
  dados: DadosParte;
  condicaoPromocional: string;
};

/** Dados para preencher o termo de um perfil: dados contratuais + perfil + assinatura. */
export async function contextoTermo(supabase: SupabaseClient, perfilId: string, email: string): Promise<ContextoTermo> {
  const [{ data: perfil }, { data: dados }, { data: assinatura }] = await Promise.all([
    supabase.from("perfis").select("nome, whatsapp").eq("id", perfilId).maybeSingle(),
    supabase.from("dados_contratuais").select("*").eq("perfil_id", perfilId).maybeSingle(),
    supabase
      .from("assinaturas")
      .select("ciclo, origem, valor_total")
      .eq("membro_id", perfilId)
      .order("iniciada_em", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  const resumo: AssinaturaResumo | null = assinatura
    ? { ciclo: assinatura.ciclo, origem: assinatura.origem, valorTotal: assinatura.valor_total === null ? null : Number(assinatura.valor_total) }
    : null;

  return {
    dados: {
      tipoPessoa: dados?.tipo_pessoa ?? "pf",
      nome: dados?.nome || perfil?.nome || "",
      documento: dados?.documento ?? "",
      endereco: dados?.endereco ?? "",
      email,
      whatsapp: perfil?.whatsapp ?? "",
      representanteNome: dados?.representante_nome ?? "",
      representanteCpf: dados?.representante_cpf ?? "",
    },
    condicaoPromocional: textoCondicaoPromocional(resumo, dados?.condicao_promocional ?? null),
  };
}
