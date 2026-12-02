import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirUsuario } from "@/lib/auth/sessao";
import { carregarDossie } from "@/lib/dossie/carregar";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { AssistenteDossie } from "../../../../dossie/assistente";
import { salvarSecaoComoAdmin } from "../../../dossie-acoes";

export const metadata: Metadata = { title: "Editar dossiê" };

const ID_VALIDO = /^[0-9a-f-]{36}$/i;

export default async function PaginaEditarDossie({
  params,
  searchParams,
}: {
  params: Promise<{ membroId: string }>;
  searchParams: Promise<{ secao?: string }>;
}) {
  await exigirUsuario(["admin"]);
  const { membroId } = await params;
  const { secao } = await searchParams;
  if (!ID_VALIDO.test(membroId)) notFound();

  const supabase = await criarClienteServidor();
  const [{ data: perfil }, dossie] = await Promise.all([
    supabase.from("perfis").select("nome, email").eq("id", membroId).maybeSingle(),
    carregarDossie(supabase, membroId),
  ]);
  if (!perfil || !dossie) notFound();
  const nome = perfil.nome || perfil.email;

  return (
    <>
      <p style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "center" }}>
        <Link href={`/mesa/planejamentos/${membroId}`}>← Planejamento de {nome}</Link>
        <Link href={`/mesa/planejamentos/${membroId}`} className="botao botao-primario">
          Ir para o planejamento
        </Link>
      </p>
      <AssistenteDossie
        membroId={membroId}
        respostasIniciais={dossie.respostas}
        consentimentosIniciais={{}}
        secaoInicial={secao ?? "pessoa"}
        devolvido={false}
        modoAdmin={{ nomeMembro: nome, salvar: salvarSecaoComoAdmin.bind(null, membroId) }}
      />
    </>
  );
}
