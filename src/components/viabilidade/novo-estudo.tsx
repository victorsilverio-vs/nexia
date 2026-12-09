"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarEstudo } from "@/app/(area)/empreendimentos/[id]/viabilidade/acoes";
import type { TipoEstudo } from "@/lib/viabilidade/estudos";
import e from "./viabilidade.module.css";

const TIPOS: TipoEstudo[] = ["edificio", "loteamento", "hotel"];
/** Tipos com exemplo pronto (TIPOS_ESTUDO[t].exemplo). Loteamento ainda não tem. */
const COM_EXEMPLO: TipoEstudo[] = ["edificio", "hotel"];
const NOME: Record<TipoEstudo, string> = { edificio: "edifício", loteamento: "loteamento", hotel: "hotel" };

export function NovoEstudo({ empreendimentoId }: { empreendimentoId: string }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const criar = (tipo: TipoEstudo, modelo: "branco" | "exemplo") =>
    iniciar(async () => {
      setErro(null);
      const r = await criarEstudo(empreendimentoId, tipo, modelo);
      if (r.ok) router.push(`/empreendimentos/${empreendimentoId}/viabilidade/${r.id}`);
      else setErro(r.erro);
    });
  return (
    <>
      <div className={e.novo}>
        {TIPOS.map((t) => (
          <button key={t} type="button" className="botao botao-primario" disabled={ocupado} onClick={() => criar(t, "branco")}>
            {ocupado ? "Criando…" : `Novo estudo de ${NOME[t]}`}
          </button>
        ))}
      </div>
      <div className={`${e.novo} ${e.novoExemplos}`}>
        {COM_EXEMPLO.map((t) => (
          <button key={t} type="button" className="botao" disabled={ocupado} onClick={() => criar(t, "exemplo")}>
            Ver exemplo de {NOME[t]}
          </button>
        ))}
      </div>
      {erro ? (
        <p className={e.salvoErro} role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}
