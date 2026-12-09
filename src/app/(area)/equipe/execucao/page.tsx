import type { Metadata } from "next";
import Link from "next/link";
import { CartaoRevisao } from "@/components/execucao/cartao-revisao";
import estilosExec from "@/components/execucao/execucao.module.css";
import { exigirUsuario } from "@/lib/auth/sessao";
import { detalharItens, nomesDosMembros, type ItemExecucao } from "@/lib/execucao/servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";

export const metadata: Metadata = { title: "Confirmar itens" };

type Aba = "confirmar" | "revisados";

export default async function PaginaConfirmarItens({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  await exigirUsuario(["admin", "equipe"]);
  const aba: Aba = (await searchParams).aba === "revisados" ? "revisados" : "confirmar";
  const supabase = await criarClienteServidor();

  const consulta = supabase.from("execucao_itens").select("membro_id, item_id, status, atualizado_em");
  const { data: regs } =
    aba === "confirmar"
      ? await consulta.eq("status", "feito_membro").order("atualizado_em", { ascending: true }).limit(100)
      : await consulta.in("status", ["confirmado", "devolvido"]).order("atualizado_em", { ascending: false }).limit(40);

  const pares = (regs ?? []).map((r) => ({ membroId: r.membro_id as string, itemId: r.item_id as string }));
  const membros = [...new Set(pares.map((p) => p.membroId))];
  const [detalhes, nomes] = await Promise.all([detalharItens(supabase, membros, { pares }), nomesDosMembros(supabase, membros)]);

  // Mantém a ordem da consulta (mais antigos primeiro na fila).
  const cartoes: { membroId: string; item: ItemExecucao }[] = [];
  for (const p of pares) {
    const item = detalhes.get(p.membroId)?.find((i) => i.id === p.itemId);
    if (item) cartoes.push({ membroId: p.membroId, item });
  }

  return (
    <>
      <h1 className={estilos.titulo}>Confirmar itens</h1>
      <nav className={estilosExec.abas} aria-label="Filtro">
        <Link href="/equipe/execucao" className={`${estilosExec.aba} ${aba === "confirmar" ? estilosExec.abaAtiva : ""}`}>
          Para confirmar
        </Link>
        <Link
          href="/equipe/execucao?aba=revisados"
          className={`${estilosExec.aba} ${aba === "revisados" ? estilosExec.abaAtiva : ""}`}
        >
          Revisados recentemente
        </Link>
      </nav>
      {cartoes.length ? (
        <div className={estilosExec.lista}>
          {cartoes.map((c) => (
            <CartaoRevisao
              key={`${c.membroId}-${c.item.id}`}
              membroId={c.membroId}
              nomeMembro={nomes.get(c.membroId)}
              item={c.item}
            />
          ))}
        </div>
      ) : (
        <p className={estilos.vazio}>
          {aba === "confirmar"
            ? 'Nenhum item esperando confirmação. Quando um membro marcar "Concluí", ele aparece aqui.'
            : "Nada revisado ainda."}
        </p>
      )}
    </>
  );
}
