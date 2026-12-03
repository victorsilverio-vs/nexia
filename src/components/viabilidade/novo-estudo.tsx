"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarEstudo } from "@/app/(area)/empreendimentos/[id]/viabilidade/acoes";
import e from "./viabilidade.module.css";

export function NovoEstudo({ empreendimentoId }: { empreendimentoId: string }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const criar = (tipo: "edificio" | "loteamento" | "hotel", modelo: "branco" | "exemplo") =>
    iniciar(async () => {
      setErro(null);
      const r = await criarEstudo(empreendimentoId, tipo, modelo);
      if (r.ok) router.push(`/empreendimentos/${empreendimentoId}/viabilidade/${r.id}`);
      else setErro(r.erro);
    });
  return (
    <>
      <div className={e.novo}>
        <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => criar("edificio", "branco")}>
          {ocupado ? "Criando…" : "Novo estudo de edifício"}
        </button>
        <button type="button" className="botao" disabled={ocupado} onClick={() => criar("edificio", "exemplo")}>
          Edifício pelo exemplo
        </button>
        <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => criar("loteamento", "branco")}>
          Novo estudo de loteamento
        </button>
        <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => criar("hotel", "branco")}>
          Novo estudo de hotel
        </button>
        <button type="button" className="botao" disabled={ocupado} onClick={() => criar("hotel", "exemplo")}>
          Hotel pelo exemplo
        </button>
      </div>
      {erro ? (
        <p className={e.salvoErro} role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}
