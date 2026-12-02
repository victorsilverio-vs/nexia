import type { Metadata } from "next";
import Link from "next/link";
import { CartaoPendencia } from "@/components/pendencias/cartao";
import estilosP from "@/components/pendencias/pendencias.module.css";
import { exigirUsuario } from "@/lib/auth/sessao";
import { carregarEquipe, carregarPendencias } from "@/lib/pendencias";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../paginas.module.css";

export const metadata: Metadata = { title: "Mesa do Victor" };

const ABAS = {
  comigo: { rotulo: "Comigo", vazio: "Nada esperando por você." },
  delegadas: { rotulo: "Delegadas à equipe", vazio: "Nada delegado em aberto." },
  concluidas: { rotulo: "Concluídas", vazio: "Nada concluído ainda." },
} as const;
type Aba = keyof typeof ABAS;

export default async function PaginaMesa({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  await exigirUsuario(["admin"]);
  const { aba: abaPedida } = await searchParams;
  const aba: Aba = abaPedida && abaPedida in ABAS ? (abaPedida as Aba) : "comigo";

  const supabase = await criarClienteServidor();
  const [pendencias, equipe] = await Promise.all([
    aba === "concluidas"
      ? carregarPendencias(supabase, { abertas: false, limite: 100 })
      : carregarPendencias(supabase, { abertas: true, atribuidaA: aba === "comigo" ? null : undefined }),
    carregarEquipe(supabase),
  ]);
  const lista = aba === "delegadas" ? pendencias.filter((p) => p.atribuidaA) : pendencias;

  return (
    <>
      <h1 className={estilos.titulo}>Mesa do Victor</h1>
      <nav className={estilosP.abas} aria-label="Filtro">
        {(Object.keys(ABAS) as Aba[]).map((a) => (
          <Link key={a} href={a === "comigo" ? "/mesa" : `/mesa?aba=${a}`} aria-current={a === aba ? "page" : undefined}>
            {ABAS[a].rotulo}
          </Link>
        ))}
      </nav>
      {lista.length ? (
        <div className={estilosP.lista}>
          {lista.map((p) => (
            <CartaoPendencia key={p.id} p={p} equipe={equipe} podeDelegar />
          ))}
        </div>
      ) : (
        <p className={estilos.vazio}>{ABAS[aba].vazio}</p>
      )}
      {!equipe.length && aba === "comigo" ? (
        <p className={estilosP.links}>Para delegar, promova alguém a Equipe na ficha da pessoa (Membros).</p>
      ) : null}
    </>
  );
}
