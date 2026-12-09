import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BotaoImprimir } from "@/components/planejamento/botao-imprimir";
import { DocumentoPlanejamento } from "@/components/planejamento/documento";
import { PainelExecucaoMembro } from "@/components/execucao/painel-membro";
import { detalharItens } from "@/lib/execucao/servidor";
import { caminhoAssinatura } from "@/lib/planejamento/assinatura";
import { normalizarConteudo } from "@/lib/planejamento/conteudo";
import { normalizarPremissas } from "@/lib/planejamento/trajetoria";
import { PAPEIS_DE_MEMBRO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../paginas.module.css";

export const metadata: Metadata = { title: "Planejamento estratégico" };

export default async function PaginaPlanejamentoMembro() {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_MEMBRO);
  if (usuario.papel === "admin") redirect("/mesa/planejamentos");
  if (usuario.papel !== "membro") redirect("/");

  const supabase = await criarClienteServidor();
  // RLS: o membro só lê as versões publicadas dele; nunca o rascunho.
  const [{ data: v }, { data: parts }] = await Promise.all([
    supabase
      .from("planejamentos_versoes")
      .select("versao, conteudo, premissas, publicado_em")
      .eq("membro_id", usuario.id)
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("participacoes")
      .select("empreendimentos(etapa_atual)")
      .eq("membro_id", usuario.id)
      .eq("papel", "titular")
      .limit(1),
  ]);

  if (!v) {
    return (
      <>
        <h1 className={estilos.titulo}>Planejamento estratégico</h1>
        <p className={estilos.vazio}>
          Seu planejamento é montado com o Victor na reunião inicial, a partir do seu dossiê. Ele aparece aqui assim que for
          publicado.
        </p>
      </>
    );
  }

  const itens = (await detalharItens(supabase, [usuario.id])).get(usuario.id) ?? [];
  const etapa = (parts?.[0]?.empreendimentos as unknown as { etapa_atual: number | null } | null)?.etapa_atual ?? null;
  const data = new Date(v.publicado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return (
    <>
      <p>
        <BotaoImprimir />
        {itens.length ? (
          <>
            {" "}
            <a href="#titulo-execucao">Ir para a execução do plano de ação ↓</a>
          </>
        ) : null}
      </p>
      <DocumentoPlanejamento
        nome={usuario.nome}
        conteudo={normalizarConteudo(v.conteudo)}
        premissas={normalizarPremissas(v.premissas)}
        rodape={`Versão ${v.versao} · ${data}`}
        assinatura={caminhoAssinatura()}
        etapaAtual={etapa}
      />
      {itens.length ? <PainelExecucaoMembro membroId={usuario.id} itens={itens} /> : null}
    </>
  );
}
