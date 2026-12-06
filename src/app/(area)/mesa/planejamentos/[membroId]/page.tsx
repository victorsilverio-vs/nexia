import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirUsuario } from "@/lib/auth/sessao";
import { caminhoAssinatura } from "@/lib/planejamento/assinatura";
import { normalizarConteudo } from "@/lib/planejamento/conteudo";
import { iaConfigurada } from "@/lib/planejamento/ia";
import { normalizarPremissas } from "@/lib/planejamento/trajetoria";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../../paginas.module.css";
import { BotaoCriar } from "./botao-criar";
import { EditorPlanejamento } from "./editor";

export const metadata: Metadata = { title: "Planejamento estratégico" };
// "Gerar com a IA" roda em segundo plano depois da resposta; dá tempo para terminar.
export const maxDuration = 300;

const ID_VALIDO = /^[0-9a-f-]{36}$/i;

export default async function PaginaEditorPlanejamento({ params }: { params: Promise<{ membroId: string }> }) {
  await exigirUsuario(["admin"]);
  const { membroId } = await params;
  if (!ID_VALIDO.test(membroId)) notFound();

  const supabase = await criarClienteServidor();
  const [{ data: perfil }, { data: p }, { data: dossie }] = await Promise.all([
    supabase.from("perfis").select("nome, email").eq("id", membroId).maybeSingle(),
    supabase
      .from("planejamentos")
      .select(
        "conteudo, premissas, ia_status, ia_erro, versao_publicada, usar_como_exemplo, ia_iniciada_em, dica, conteudo_anterior",
      )
      .eq("membro_id", membroId)
      .maybeSingle(),
    supabase.from("dossies").select("status").eq("membro_id", membroId).maybeSingle(),
  ]);
  if (!perfil) notFound();
  const nome = perfil.nome || perfil.email;

  return (
    <>
      <Link href="/mesa/planejamentos">← Planejamentos</Link>
      <h1 className={estilos.titulo}>Planejamento de {nome}</h1>
      <p>
        <Link href={`/mesa/planejamentos/${membroId}/dossie`}>Editar dossiê com o membro</Link>
        {" · "}
        <Link href={`/equipe/membros/${membroId}`}>Ver ficha</Link>
        {dossie?.status !== "enviado" ? " · O dossiê ainda não foi enviado." : ""}
      </p>
      {p ? (
        <EditorPlanejamento
          // Recarrega o editor quando a IA começa ou termina (não a cada salvamento, para não perder o aviso).
          key={`${p.ia_status}-${p.ia_iniciada_em ?? ""}`}
          membroId={membroId}
          nome={nome}
          conteudoInicial={normalizarConteudo(p.conteudo)}
          premissasIniciais={normalizarPremissas(p.premissas)}
          iaStatus={p.ia_status}
          iaErro={p.ia_erro}
          iaDisponivel={iaConfigurada()}
          versaoPublicada={p.versao_publicada}
          usarComoExemplo={p.usar_como_exemplo}
          assinatura={caminhoAssinatura()}
          dica={p.dica ?? ""}
          temAnterior={Boolean(p.conteudo_anterior)}
        />
      ) : (
        <BotaoCriar membroId={membroId} />
      )}
    </>
  );
}
