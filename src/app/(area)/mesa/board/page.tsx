import type { Metadata } from "next";
import Link from "next/link";
import estilosExec from "@/components/execucao/execucao.module.css";
import { exigirUsuario } from "@/lib/auth/sessao";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { ehTipoNota } from "@/lib/execucao/regras";
import { nomesDosMembros, planosPublicados } from "@/lib/execucao/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";
import { NotaPauta } from "./nota-pauta";

export const metadata: Metadata = { title: "Pré-pauta do Board" };

export default async function PaginaBoard({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  await exigirUsuario(["admin"]);
  const discutidas = (await searchParams).aba === "discutidas";
  const supabase = await criarClienteServidor();

  const base = supabase
    .from("notas")
    .select("id, membro_id, item_id, tipo, texto, resposta, discutida_em, criado_em")
    .in("tipo", ["duvida", "necessidade"]);
  const { data: notas } = discutidas
    ? await base.not("discutida_em", "is", null).order("discutida_em", { ascending: false }).limit(60)
    : await base.is("discutida_em", null).order("criado_em", { ascending: true }).limit(200);

  const membros = [...new Set((notas ?? []).map((n) => n.membro_id as string))];
  const [planos, nomes] = await Promise.all([planosPublicados(supabase, membros), nomesDosMembros(supabase, membros)]);

  // Agrupa por membro e, dentro dele, pela etapa do item (item que saiu do plano vai para "Outros").
  const grupos = membros
    .map((m) => {
      const itens = planos.get(m) ?? [];
      const porEtapa = new Map<number, { nota: NonNullable<typeof notas>[number]; acao: string }[]>();
      for (const n of (notas ?? []).filter((x) => x.membro_id === m)) {
        const item = itens.find((i) => i.id === n.item_id);
        const etapa = item?.etapa ?? 0;
        const lista = porEtapa.get(etapa) ?? [];
        lista.push({ nota: n, acao: item?.acao ?? "(item retirado do plano)" });
        porEtapa.set(etapa, lista);
      }
      return {
        membro: m,
        nome: nomes.get(m) ?? "Membro",
        etapas: [...porEtapa.entries()].sort((a, b) => (a[0] || 99) - (b[0] || 99)),
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return (
    <>
      <h1 className={estilos.titulo}>Pré-pauta do Board</h1>
      <p>Dúvidas e necessidades que os membros deixaram nos itens do plano. Responda aqui: o membro vê a resposta no item.</p>
      <nav className={estilosExec.abas} aria-label="Filtro">
        <Link href="/mesa/board" className={`${estilosExec.aba} ${!discutidas ? estilosExec.abaAtiva : ""}`}>
          Na pauta
        </Link>
        <Link href="/mesa/board?aba=discutidas" className={`${estilosExec.aba} ${discutidas ? estilosExec.abaAtiva : ""}`}>
          Já discutidas
        </Link>
      </nav>
      {grupos.length ? (
        grupos.map((g) => (
          <section key={g.membro} className={estilosExec.grupo}>
            <h2>
              <Link href={`/equipe/membros/${g.membro}`}>{g.nome}</Link>
            </h2>
            {g.etapas.map(([etapa, lista]) => (
              <div key={etapa}>
                <h3 className={estilosExec.etapa}>{etapa ? `${etapa}. ${ETAPAS[etapa - 1]}` : "Outros"}</h3>
                <ul className={estilosExec.lista} style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {lista.map(({ nota, acao }) =>
                    ehTipoNota(nota.tipo) ? (
                      <NotaPauta
                        key={nota.id}
                        id={nota.id}
                        tipo={nota.tipo}
                        texto={nota.texto}
                        acao={acao}
                        criadoEm={nota.criado_em}
                        resposta={nota.resposta}
                        discutidaEm={nota.discutida_em}
                      />
                    ) : null,
                  )}
                </ul>
              </div>
            ))}
          </section>
        ))
      ) : (
        <p className={estilos.vazio}>
          {discutidas ? "Nenhuma nota discutida ainda." : "Pauta vazia: nenhuma dúvida ou necessidade em aberto."}
        </p>
      )}
    </>
  );
}
