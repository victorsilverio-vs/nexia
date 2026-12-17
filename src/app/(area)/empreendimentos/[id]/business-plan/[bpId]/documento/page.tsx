import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/lora";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentoBP } from "@/components/business-plan/documento-bp";
import { BotaoImprimir } from "@/components/planejamento/botao-imprimir";
import { BUCKET_BP, faltando, normalizar } from "@/lib/business-plan/conteudo";
import { numerosDoEstudo } from "@/lib/business-plan/numeros";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { PAPEIS_DE_EMPREENDIMENTO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import type { TipoEstudo } from "@/lib/viabilidade/estudos";
import estilos from "@/components/business-plan/pagina-documento.module.css";

export const metadata: Metadata = { title: "Business plan" };

const ID = /^[0-9a-f-]{36}$/i;

export default async function PaginaDocumento({ params }: { params: Promise<{ id: string; bpId: string }> }) {
  await exigirUsuarioComTermo(PAPEIS_DE_EMPREENDIMENTO);
  const { id, bpId } = await params;
  if (!ID.test(id) || !ID.test(bpId)) notFound();

  const supabase = await criarClienteServidor();
  const [{ data: bp }, { data: emp }] = await Promise.all([
    supabase
      .from("business_plans")
      .select("id, estudo_id, dados, sem_marca_dagua")
      .eq("id", bpId)
      .eq("empreendimento_id", id)
      .maybeSingle(),
    supabase.from("empreendimentos").select("nome, cidade, uf, bairro").eq("id", id).maybeSingle(),
  ]);
  if (!bp || !emp) notFound();
  const dados = normalizar(bp.dados, bp.id);
  const { data: estudo } = bp.estudo_id
    ? await supabase.from("estudos_viabilidade").select("tipo, dados").eq("id", bp.estudo_id).maybeSingle()
    : { data: null };
  const numeros = estudo ? numerosDoEstudo(estudo.tipo as TipoEstudo, estudo.dados) : null;
  const logoUrl = dados.identidade.logo
    ? ((await supabase.storage.from(BUCKET_BP).createSignedUrl(dados.identidade.logo, 3600)).data?.signedUrl ?? null)
    : null;
  const local = [emp.bairro, [emp.cidade, emp.uf].filter(Boolean).join("/")].filter(Boolean).join(", ");
  const falta = faltando(dados, Boolean(numeros && !numeros.bloqueado));

  return (
    <div className={estilos.pagina}>
      <div className={estilos.barra}>
        <Link href={`/empreendimentos/${id}/business-plan/${bp.id}`} className="botao">
          ← Voltar a editar
        </Link>
        <BotaoImprimir rotulo="Baixar PDF" />
      </div>
      <p className={estilos.dica}>
        No PDF, escolha <b>Salvar como PDF</b> e marque <b>Gráficos de fundo</b> para sair com as suas cores.
        {falta.length ? ` Ainda há ${falta.length} item(ns) marcado(s) como "A CONFIRMAR".` : ""}
      </p>
      <DocumentoBP
        bp={dados}
        numeros={numeros}
        empreendimento={{ nome: emp.nome, local }}
        logoUrl={logoUrl}
        marcaDagua={!bp.sem_marca_dagua}
      />
    </div>
  );
}
