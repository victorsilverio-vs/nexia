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
    .select("id, nome, cidade, uf, etapa_atual, ideia, participacoes(perfis(nome)), estudos_mercado(id, criado_em)")
    .order("criado_em", { ascending: false });
  // Pesquisas preliminares ficam à parte: não são empreendimentos.
  const lista = (data ?? []).filter((e) => !e.ideia);
  const preliminares = (data ?? []).filter((e) => e.ideia);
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
          {usuario.papel === "parceiro"
            ? "Quando um membro convidar você para um empreendimento e você aceitar, ele aparece aqui."
            : membro
              ? "Seus empreendimentos aparecem aqui depois que você envia o dossiê."
              : "Nenhum empreendimento ainda. Eles nascem quando o membro envia o dossiê."}
        </p>
      )}
      {usuario.papel === "membro" || preliminares.length ? (
        <section className={estilosE.secao} id="preliminares">
          <h2>Pesquisas preliminares de mercado</h2>
          <p>
            Ainda não tem empreendimento definido? Comece pelo mercado de uma cidade: a IA pesquisa, compara os produtos e mostra
            o que tem procura e a que preço. A pesquisa fica com você, fora dos empreendimentos. Quando o empreendimento existir,
            você move a pesquisa para ele.
          </p>
          {preliminares.length ? (
            <ul className={estilosE.lista}>
              {preliminares.map((e) => {
                const estudos = [...((e.estudos_mercado ?? []) as { id: string; criado_em: string }[])].sort((a, b) =>
                  a.criado_em.localeCompare(b.criado_em),
                );
                const href = estudos.length ? `/empreendimentos/${e.id}/mercado/${estudos[0].id}` : `/empreendimentos/${e.id}`;
                return (
                  <li key={e.id}>
                    <Link href={href} className={estilosE.linha}>
                      <strong>
                        {[e.cidade, e.uf].filter(Boolean).join("/") || e.nome}
                        <small className={estilosE.etiquetaIdeia}>Pesquisa preliminar</small>
                      </strong>
                      {!membro ? <b className={estilosE.membros}>{nomesDosMembros(e.participacoes)}</b> : null}
                      <span>{estudos.length === 1 ? "1 estudo de mercado" : `${estudos.length} estudos de mercado`}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {usuario.papel === "membro" ? <PesquisaDeCidade /> : null}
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
