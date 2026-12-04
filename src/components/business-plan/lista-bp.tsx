"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarBusinessPlan } from "@/app/(area)/empreendimentos/[id]/business-plan/acoes";
import e from "../viabilidade/viabilidade.module.css";

export type LinhaBP = { id: string; nome: string; atualizado_em: string; faltam: number };

/** Business plans do empreendimento, com quanto ainda falta preencher. */
export function ListaBusinessPlans({
  empreendimentoId,
  planos,
  podeCriar,
}: {
  empreendimentoId: string;
  planos: LinhaBP[];
  podeCriar: boolean;
}) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      {planos.length ? (
        <ul className={e.lista}>
          {planos.map((p) => (
            <li key={p.id} className={e.itemEstudo}>
              <div>
                <Link href={`/empreendimentos/${empreendimentoId}/business-plan/${p.id}`}>
                  <strong>{p.nome}</strong>
                </Link>
                <small>
                  atualizado em {new Date(p.atualizado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                </small>
              </div>
              <div className={e.numeros}>
                <span>{p.faltam ? `${p.faltam} item(ns) a completar` : "Completo"}</span>
                <Link href={`/empreendimentos/${empreendimentoId}/business-plan/${p.id}/documento`}>Ver documento</Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          Nenhum business plan ainda. Monte o seu para apresentar o empreendimento ao dono do terreno, a um investidor ou ao
          banco, com a sua marca e os números do estudo de viabilidade.
        </p>
      )}
      {podeCriar ? (
        <div className={e.novo}>
          <button
            type="button"
            className="botao botao-primario"
            disabled={ocupado}
            onClick={() =>
              iniciar(async () => {
                setErro(null);
                const r = await criarBusinessPlan(empreendimentoId);
                if (r.ok) router.push(`/empreendimentos/${empreendimentoId}/business-plan/${r.id}`);
                else setErro(r.erro);
              })
            }
          >
            {ocupado ? "Criando…" : "Novo business plan"}
          </button>
        </div>
      ) : null}
      {erro ? (
        <p className={e.salvoErro} role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}
