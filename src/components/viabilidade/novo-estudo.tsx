"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarEstudo } from "@/app/(area)/empreendimentos/[id]/viabilidade/acoes";
import e from "./viabilidade.module.css";

export function NovoEstudo({ empreendimentoId }: { empreendimentoId: string }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const criar = (modelo: "branco" | "exemplo") =>
    iniciar(async () => {
      setErro(null);
      const r = await criarEstudo(empreendimentoId, "edificio", modelo);
      if (r.ok) router.push(`/empreendimentos/${empreendimentoId}/viabilidade/${r.id}`);
      else setErro(r.erro);
    });
  return (
    <>
      <div className={e.novo}>
        <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => criar("branco")}>
          {ocupado ? "Criando…" : "Novo estudo de edifício"}
        </button>
        <button type="button" className="botao" disabled={ocupado} onClick={() => criar("exemplo")}>
          Começar pelo exemplo
        </button>
      </div>
      <p className={e.nota}>Loteamento e hotel chegam em breve.</p>
      {erro ? (
        <p className={e.salvoErro} role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}
