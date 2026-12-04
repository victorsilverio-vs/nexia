import type { Metadata } from "next";
import Link from "next/link";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { PAPEIS_DE_MEMBRO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../paginas.module.css";
import estilosE from "./empreendimentos.module.css";

export const metadata: Metadata = { title: "Empreendimentos" };

export default async function PaginaEmpreendimentos() {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_MEMBRO);
  const supabase = await criarClienteServidor();
  // RLS: o membro recebe só os dele; equipe e admin recebem todos.
  const { data } = await supabase
    .from("empreendimentos")
    .select("id, nome, cidade, uf, etapa_atual, participacoes(perfis(nome))")
    .order("criado_em", { ascending: false });
  const lista = data ?? [];
  const membro = usuario.papel === "membro";

  return (
    <>
      <h1 className={estilos.titulo}>{membro ? "Seus empreendimentos" : "Empreendimentos"}</h1>
      {lista.length ? (
        <ul className={estilosE.lista}>
          {lista.map((e) => (
            <li key={e.id}>
              <Link href={`/empreendimentos/${e.id}`} className={estilosE.linha}>
                <strong>{e.nome}</strong>
                {!membro ? <b className={estilosE.membros}>{nomesDosMembros(e.participacoes)}</b> : null}
                <span>
                  {[e.cidade, e.uf].filter(Boolean).join("/") || "Local a definir"}
                  {e.etapa_atual ? ` · Etapa ${e.etapa_atual}: ${ETAPAS[e.etapa_atual - 1]}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={estilos.vazio}>
          {membro
            ? "Seus empreendimentos aparecem aqui depois que você envia o dossiê."
            : "Nenhum empreendimento ainda. Eles nascem quando o membro envia o dossiê."}
        </p>
      )}
    </>
  );
}

/** Nomes de quem participa, para o admin reconhecer o empreendimento de relance. */
function nomesDosMembros(participacoes: unknown) {
  const nomes = ((participacoes ?? []) as { perfis: { nome: string } | { nome: string }[] | null }[])
    .flatMap((p) => (Array.isArray(p.perfis) ? p.perfis : p.perfis ? [p.perfis] : []))
    .map((x) => x.nome.trim())
    .filter(Boolean);
  return nomes.length ? nomes.join(", ") : "Sem membro vinculado";
}
