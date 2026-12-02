"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarPlanejamento } from "../acoes";

export function BotaoCriar({ membroId }: { membroId: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="cartao">
      <p>Este membro ainda não tem planejamento. Ele é criado sozinho quando o dossiê é enviado, ou você pode começar agora.</p>
      <button
        type="button"
        className="botao botao-primario"
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await criarPlanejamento(membroId);
            if (r.ok) router.refresh();
            else setErro(r.erro);
          })
        }
      >
        Criar planejamento
      </button>
      {erro ? <p role="alert">{erro}</p> : null}
    </div>
  );
}
