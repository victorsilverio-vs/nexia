import type { Metadata } from "next";
import Link from "next/link";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { PAPEIS_DE_EMPREENDIMENTO, exigirUsuarioComTermo } from "@/lib/termos/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../paginas.module.css";
import estilosE from "./empreendimentos.module.css";
import { PesquisaDeCidade } from "./pesquisa-cidade";

export const metadata: Metadata = { title: "Empreendimentos" };

export default async function PaginaEmpreendimentos() {
  const usuario = await exigirUsuarioComTermo(PAPEIS_DE_EMPREENDIMENTO);
  const supabase = await criarClienteServidor();
  // RLS: o membro recebe só os dele; equipe e admin recebem todos.
  const { data } = await supabase
    .from("empreendimentos")
    .select("id, nome, cidade, uf, etapa_atual, ideia, participacoes(perfis(nome))")
    .order("criado_em", { ascending: false });
  const lista = data ?? [];
  // Membro e parceiro convidado veem só os seus; a equipe vê todos, com os nomes.
  const membro = usuario.papel === "membro" || usuario.papel === "parceiro";

  return (
    <>
      <h1 className={estilos.titulo}>{membro ? "Seus empreendimentos" : "Empreendimentos"}</h1>
      {lista.length ? (
        <ul className={estilosE.lista}>
          {lista.map((e) => (
            <li key={e.id}>
              <Link href={`/empreendimentos/${e.id}`} className={estilosE.linha}>
                <strong>
                  {e.nome}
                  {e.ideia ? <small className={estilosE.etiquetaIdeia}>Pesquisa de cidade</small> : null}
                </strong>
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
          {usuario.papel === "parceiro"
            ? "Quando um membro convidar você para um empreendimento e você aceitar, ele aparece aqui."
            : membro
              ? "Seus empreendimentos aparecem aqui depois que você envia o dossiê."
              : "Nenhum empreendimento ainda. Eles nascem quando o membro envia o dossiê."}
        </p>
      )}
      {usuario.papel === "membro" ? (
        <section className={estilosE.secao}>
          <h2>Pesquisar o mercado de uma cidade</h2>
          <p>
            Ainda não tem empreendimento definido? Comece pelo mercado: o estudo compara os produtos da cidade e mostra qual tem
            mais procura e a que preço. A pesquisa aparece na sua lista e, quando o projeto ganhar forma, a equipe a transforma em
            empreendimento.
          </p>
          <PesquisaDeCidade />
        </section>
      ) : null}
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
