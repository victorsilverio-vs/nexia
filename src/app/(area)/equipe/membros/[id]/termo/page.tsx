import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { marked } from "marked";
import { exigirUsuario } from "@/lib/auth/sessao";
import { termoComRegistro } from "@/lib/termos/termo";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilosEquipe from "../../../equipe.module.css";
import estilosTermo from "../../../../termo/termo.module.css";

export const metadata: Metadata = { title: "Termo aceito" };

export default async function PaginaTermoDoMembro({ params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario(["admin", "equipe"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await criarClienteServidor();
  const { data: aceite } = await supabase
    .from("aceites_termo")
    .select("termo, conteudo, aceito_em, email_confirmado, ip, navegador, hash_conteudo, versao")
    .eq("perfil_id", id)
    .in("termo", ["adesao_membro", "parceria_hub"])
    .order("aceito_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!aceite) notFound();

  const html = await marked.parse(
    termoComRegistro(aceite.conteudo, {
      aceitoEm: new Date(aceite.aceito_em),
      emailConfirmado: aceite.email_confirmado,
      ip: aceite.ip,
      hash: aceite.hash_conteudo,
      versao: aceite.versao,
    }),
  );

  return (
    <div className={estilosTermo.caixa}>
      <Link
        href={aceite.termo === "parceria_hub" ? `/equipe/parceiros/${id}` : `/equipe/membros/${id}`}
        className={estilosEquipe.voltar}
      >
        ← {aceite.termo === "parceria_hub" ? "Ficha do parceiro" : "Ficha do membro"}
      </Link>
      <p className={estilosEquipe.detalhe}>Navegador no aceite: {aceite.navegador ?? "não registrado"}</p>
      <article className={estilosTermo.texto} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
