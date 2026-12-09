import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth/sessao";
import { CHAVE_ORIENTACOES } from "@/lib/planejamento/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";
import { FormularioOrientacoes } from "./formulario";

export const metadata: Metadata = { title: "Orientações para a IA" };

export default async function PaginaOrientacoes() {
  await exigirUsuario(["admin"]);
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("configuracoes").select("valor").eq("chave", CHAVE_ORIENTACOES).maybeSingle();
  return (
    <>
      <Link href="/mesa/planejamentos">← Planejamentos</Link>
      <h1 className={estilos.titulo}>Orientações para a IA</h1>
      <p>
        É assim que a IA aprende o seu jeito. Sempre que corrigir algo que se repete num rascunho, escreva aqui a regra. Ela vale
        para todos os próximos rascunhos e prevalece sobre o manual padrão.
      </p>
      <p>
        Exemplos: &quot;Para quem está na etapa 1 e não tem capital, o primeiro empreendimento é sempre como parceiro
        originador.&quot; &quot;Na etapa 2, sempre inclua uma visita a pelo menos 3 empreendimentos concorrentes.&quot;
      </p>
      <p>
        Outra forma de ensinar: no planejamento de um membro, depois de publicado, marque &quot;Usar como referência para a
        IA&quot;.
      </p>
      <FormularioOrientacoes valor={data?.valor ?? ""} />
    </>
  );
}
