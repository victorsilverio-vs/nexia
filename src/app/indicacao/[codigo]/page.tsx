import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Marca } from "@/components/marca";
import { CODIGO_INDICACAO } from "@/lib/indicacoes/desconto";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { criarClienteServico } from "@/lib/supabase/servico";
import { FormularioIndicacao } from "./formulario";
import estilos from "./indicacao.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Indicação NEXIA",
  description: "Você foi indicado para a NEXIA, a assessoria em desenvolvimento imobiliário do Ecossistema VS.",
  robots: { index: false },
};

export default async function PaginaIndicacao({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  if (!CODIGO_INDICACAO.test(codigo) || !supabaseConfigurado()) notFound();
  const db = criarClienteServico();
  const { data: dono } = await db.from("codigos_indicacao").select("perfil_id").eq("codigo", codigo).maybeSingle();
  if (!dono) notFound();
  const { data: perfil } = await db.from("perfis").select("nome").eq("id", dono.perfil_id).maybeSingle();
  // Só o primeiro nome de quem indicou aparece na página pública.
  const quem = (perfil?.nome ?? "").trim().split(/\s+/)[0] || "Um membro da NEXIA";

  return (
    <main className={estilos.pagina}>
      <section className={estilos.cartao}>
        <Marca />
        <h1>{quem} indicou você para a NEXIA</h1>
        <p className={estilos.subtitulo}>
          Assessoria em desenvolvimento imobiliário do Ecossistema VS, com olhar de sócio, do terreno ao resultado.
        </p>
        <ul className={estilos.lista}>
          <li>
            Por ter sido indicado, você ganha <strong>20% de desconto nas 3 mensalidades</strong> seguintes à sua entrada.
          </li>
          <li>Soma com a condição de lançamento, se ela ainda estiver valendo.</li>
        </ul>
        <FormularioIndicacao codigo={codigo} />
      </section>
      <p className={estilos.rodape}>NEXIA · Ecossistema VS</p>
    </main>
  );
}
