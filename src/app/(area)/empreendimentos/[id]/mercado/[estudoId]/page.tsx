import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorMercado, type StatusMercado } from "@/components/mercado/editor-mercado";
import { TIPOLOGIAS } from "@/lib/dossie/perguntas";
import { iaConfigurada } from "@/lib/planejamento/ia";
import { normalizar } from "@/lib/mercado/estudo";
import { hojeEmBrasilia } from "@/lib/negocios/regras";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { PAPEIS_DE_EMPREENDIMENTO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { MoverPesquisa } from "../mover-pesquisa";

export const metadata: Metadata = { title: "Estudo de mercado" };
// A análise, a leitura do estudo contratado e a busca de concorrentes pela IA rodam em segundo plano (after()).
export const maxDuration = 300;

const ID = /^[0-9a-f-]{36}$/i;

export default async function PaginaEstudoMercado({ params }: { params: Promise<{ id: string; estudoId: string }> }) {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_EMPREENDIMENTO);
  const { id, estudoId } = await params;
  if (!ID.test(id) || !ID.test(estudoId)) notFound();

  const supabase = await criarClienteServidor();
  // O RLS só devolve o estudo a quem participa (etapa 1+) ou à equipe/admin.
  const [{ data: estudo }, { data: emp }] = await Promise.all([
    supabase
      .from("estudos_mercado")
      .select("id, dados, status, parecer, enviado_em, decidido_em")
      .eq("id", estudoId)
      .eq("empreendimento_id", id)
      .maybeSingle(),
    supabase.from("empreendimentos").select("nome, tipologias, dono_id, ideia").eq("id", id).maybeSingle(),
  ]);
  if (!estudo || !emp) notFound();
  const rotulos = new Map(TIPOLOGIAS.map((t) => [t.valor, t.rotulo]));
  const cadastroTipologias = ((emp.tipologias ?? []) as string[]).map((t) => rotulos.get(t) ?? t);
  const ehEquipe = usuario.papel === "admin" || usuario.papel === "equipe";
  const souDono = emp.dono_id === usuario.id;

  // Pesquisa preliminar: o dono (ou a equipe) pode mover para um empreendimento do mesmo dono.
  let destinos: { id: string; nome: string }[] = [];
  if (emp.ideia && emp.dono_id && (souDono || ehEquipe)) {
    const { data } = await supabase
      .from("empreendimentos")
      .select("id, nome")
      .eq("dono_id", emp.dono_id)
      .eq("ideia", false)
      .order("nome");
    destinos = data ?? [];
  }

  return (
    <>
      {emp.ideia && (souDono || ehEquipe) ? <MoverPesquisa origem={id} destinos={destinos} /> : null}
      <EditorMercado
        key={`${estudo.id}-${estudo.status}`}
        estudoId={estudo.id}
        empreendimentoId={id}
        empreendimentoNome={emp.nome}
        inicial={normalizar(estudo.dados)}
        status={estudo.status as StatusMercado}
        parecer={estudo.parecer}
        enviadoEm={estudo.enviado_em}
        decididoEm={estudo.decidido_em}
        ehAdmin={usuario.papel === "admin"}
        // Participante que não é o dono só lê (o banco também barra).
        leitura={!ehEquipe && !souDono}
        hoje={hojeEmBrasilia()}
        cadastroTipologias={cadastroTipologias}
        iaDisponivel={iaConfigurada()}
        voltar={emp.ideia ? { href: "/empreendimentos#preliminares", rotulo: "Pesquisas preliminares" } : undefined}
      />
    </>
  );
}
