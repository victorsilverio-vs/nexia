import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorBusinessPlan, type EstudoOpcao } from "@/components/business-plan/editor-bp";
import { BUCKET_BP, normalizar } from "@/lib/business-plan/conteudo";
import { normalizar as normalizarMercado } from "@/lib/mercado/estudo";
import { resumoParaBusinessPlan } from "@/lib/mercado/integracao";
import { hojeEmBrasilia } from "@/lib/negocios/regras";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { PAPEIS_DE_EMPREENDIMENTO, exigirUsuarioComTermo } from "@/lib/termos/servidor";

export const metadata: Metadata = { title: "Business plan" };

const ID = /^[0-9a-f-]{36}$/i;

export default async function PaginaBusinessPlan({ params }: { params: Promise<{ id: string; bpId: string }> }) {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_EMPREENDIMENTO);
  const { id, bpId } = await params;
  if (!ID.test(id) || !ID.test(bpId)) notFound();

  const supabase = await criarClienteServidor();
  const [{ data: bp }, { data: emp }, { data: estudos }, { data: aprovados }] = await Promise.all([
    supabase
      .from("business_plans")
      .select("id, estudo_id, dados, sem_marca_dagua")
      .eq("id", bpId)
      .eq("empreendimento_id", id)
      .maybeSingle(),
    supabase.from("empreendimentos").select("nome, dono_id").eq("id", id).maybeSingle(),
    supabase.from("estudos_viabilidade").select("id, nome, tipo, dados").eq("empreendimento_id", id).order("criado_em"),
    supabase
      .from("estudos_mercado")
      .select("nome, dados, decidido_em")
      .eq("empreendimento_id", id)
      .eq("status", "aprovado")
      .order("decidido_em", { ascending: false }),
  ]);
  const hoje = hojeEmBrasilia();
  const mercado = (aprovados ?? []).map((x) => ({
    nome: `${x.nome} (aprovado em ${new Date(x.decidido_em ?? "").toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })})`,
    texto: resumoParaBusinessPlan(normalizarMercado(x.dados), x.decidido_em ?? "", hoje),
  }));
  if (!bp || !emp) notFound();
  const dados = normalizar(bp.dados, bp.id);
  const caminhos = [dados.identidade.logo, dados.identidade.referencia].filter((x): x is string => Boolean(x));
  const assinados = caminhos.length ? ((await supabase.storage.from(BUCKET_BP).createSignedUrls(caminhos, 3600)).data ?? []) : [];
  const url = (c: string | null) => (c ? (assinados.find((a) => a.path === c)?.signedUrl ?? null) : null);

  return (
    <EditorBusinessPlan
      key={bp.id}
      bpId={bp.id}
      empreendimentoId={id}
      empreendimentoNome={emp.nome}
      inicial={dados}
      estudoInicial={bp.estudo_id}
      estudos={(estudos ?? []) as EstudoOpcao[]}
      semMarcaDagua={bp.sem_marca_dagua}
      // Edita o admin e o dono do empreendimento; os demais participantes e a equipe só acompanham (o RLS garante).
      podeEditar={usuario.papel === "admin" || (usuario.papel === "membro" && emp.dono_id === usuario.id)}
      ehAdmin={usuario.papel === "admin"}
      urls={{ logo: url(dados.identidade.logo), referencia: url(dados.identidade.referencia) }}
      mercado={mercado}
    />
  );
}
