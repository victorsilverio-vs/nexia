import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Papel } from "@/lib/auth/papeis";
import { exigirUsuario, type UsuarioAtual } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import {
  TERMO_ADESAO,
  termoDoPapel,
  textoCondicaoPromocional,
  type AssinaturaResumo,
  type DadosParte,
  type DefTermo,
} from "./termo";

/** A pessoa aceitou a versão vigente do termo (Adesão, por padrão; Parceria para parceiros)? */
export async function termoAceito(supabase: SupabaseClient, perfilId: string, def: DefTermo = TERMO_ADESAO): Promise<boolean> {
  const { data } = await supabase
    .from("aceites_termo")
    .select("id")
    .eq("perfil_id", perfilId)
    .eq("termo", def.termo)
    .eq("versao", def.versao)
    .limit(1);
  return Boolean(data?.length);
}

/** Telas da área de membro (dossiê, plano, empreendimentos, Conselho): o parceiro não entra. */
export const PAPEIS_DE_MEMBRO = ["admin", "equipe", "membro"] as const satisfies readonly Papel[];

/** Empreendimentos: também o parceiro convidado (só lê e comenta; o RLS garante). */
export const PAPEIS_DE_EMPREENDIMENTO = [...PAPEIS_DE_MEMBRO, "parceiro"] as const satisfies readonly Papel[];

/**
 * Para telas de membro e parceiro: exige login e o aceite do termo vigente do papel
 * (Adesão para membro, Parceria para parceiro). Equipe e admin passam direto.
 */
export async function exigirUsuarioComTermo(papeisPermitidos?: readonly Papel[]): Promise<UsuarioAtual> {
  const usuario = await exigirUsuario(papeisPermitidos);
  const def = termoDoPapel(usuario.papel);
  if (!def) return usuario;
  const supabase = await criarClienteServidor();
  if (!(await termoAceito(supabase, usuario.id, def))) redirect("/termo");
  return usuario;
}

export type ContextoTermo = {
  dados: DadosParte;
  condicaoPromocional: string;
};

/** Dados para preencher o termo de um perfil: dados contratuais + perfil + assinatura. */
export async function contextoTermo(supabase: SupabaseClient, perfilId: string, email: string): Promise<ContextoTermo> {
  const [{ data: perfil }, { data: dados }, { data: assinatura }] = await Promise.all([
    supabase.from("perfis").select("nome, whatsapp, papel").eq("id", perfilId).maybeSingle(),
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
    ? {
        ciclo: assinatura.ciclo,
        origem: assinatura.origem,
        valorTotal: assinatura.valor_total === null ? null : Number(assinatura.valor_total),
      }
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
      representanteCargo: dados?.representante_cargo ?? "",
    },
    condicaoPromocional: textoCondicaoPromocional(
      resumo,
      dados?.condicao_promocional ?? null,
      termoDoPapel(perfil?.papel ?? "")?.termo,
    ),
  };
}
