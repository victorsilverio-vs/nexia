import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorEdificio } from "@/components/viabilidade/editor-edificio";
import { EditorHotel } from "@/components/viabilidade/editor-hotel";
import { EditorLoteamento } from "@/components/viabilidade/editor-loteamento";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { PAPEIS_DE_EMPREENDIMENTO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { normalizar } from "@/lib/viabilidade/edificio/premissas";
import { normalizar as normalizarHotel } from "@/lib/viabilidade/hotel/premissas";
import { normalizar as normalizarLot } from "@/lib/viabilidade/loteamento/premissas";
import { COLUNAS_ESTUDO, type LinhaEstudo } from "@/lib/viabilidade/estudos";
import { normalizar as normalizarMercado } from "@/lib/mercado/estudo";
import { paraViabilidade } from "@/lib/mercado/integracao";

export const metadata: Metadata = { title: "Estudo de viabilidade" };

const ID = /^[0-9a-f-]{36}$/i;

export default async function PaginaEstudo({ params }: { params: Promise<{ id: string; estudoId: string }> }) {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_EMPREENDIMENTO);
  const { id, estudoId } = await params;
  if (!ID.test(id) || !ID.test(estudoId)) notFound();

  const supabase = await criarClienteServidor();
  const [{ data: estudo }, { data: emp }] = await Promise.all([
    supabase.from("estudos_viabilidade").select(COLUNAS_ESTUDO).eq("id", estudoId).eq("empreendimento_id", id).maybeSingle(),
    supabase.from("empreendimentos").select("nome, dono_id").eq("id", id).maybeSingle(),
  ]);
  if (!estudo || !emp) notFound();
  const e = estudo as LinhaEstudo;
  // Participante que não é o dono só lê (o banco também barra); equipe e admin seguem como antes.
  const leitura = usuario.papel !== "admin" && usuario.papel !== "equipe" && emp.dono_id !== usuario.id;
  const comum = {
    leitura,
    estudoId: e.id,
    empreendimentoId: id,
    empreendimentoNome: emp.nome,
    travado: e.travado,
    travadoEm: e.travado_em,
    ehAdmin: usuario.papel === "admin",
  };
  if (e.tipo === "loteamento")
    return <EditorLoteamento key={`${e.id}-${e.travado}-${leitura}`} {...comum} inicial={normalizarLot(e.dados)} />;
  if (e.tipo === "hotel")
    return <EditorHotel key={`${e.id}-${e.travado}-${leitura}`} {...comum} inicial={normalizarHotel(e.dados)} />;
  if (e.tipo !== "edificio") notFound();

  // Estudos de mercado aprovados: a pessoa pode levar preço, forma de pagamento e prazo de vendas com um clique.
  const { data: aprovados } = await supabase
    .from("estudos_mercado")
    .select("id, nome, dados, decidido_em")
    .eq("empreendimento_id", id)
    .eq("status", "aprovado")
    .order("decidido_em", { ascending: false });
  const mercado = (aprovados ?? [])
    .map((x) => paraViabilidade(x.id, x.nome, x.decidido_em ?? "", normalizarMercado(x.dados)))
    .filter((x) => x.produtos.length || x.pagamento);

  return (
    <EditorEdificio
      key={`${e.id}-${e.travado}-${leitura}`}
      estudoId={e.id}
      empreendimentoId={id}
      empreendimentoNome={emp.nome}
      inicial={normalizar(e.dados)}
      travado={e.travado}
      travadoEm={e.travado_em}
      ehAdmin={usuario.papel === "admin"}
      leitura={leitura}
      mercado={mercado}
    />
  );
}
