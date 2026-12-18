"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { responderIndicacao } from "./acoes";
import n from "./negocios.module.css";

/** Quem atende aceita a indicação de um membro (o contato aparece e o membro é avisado) ou recusa. */
export function RespostaPrestador({ id, cliente }: { id: string; cliente: string }) {
  const [ocupado, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const router = useRouter();
  const responder = (aceitar: boolean) =>
    iniciar(async () => {
      if (!aceitar && !confirm(`Recusar a indicação de ${cliente}? O negócio fica como perdido e ${cliente} não é avisado.`))
        return;
      const r = await responderIndicacao(id, aceitar);
      if (r.ok) router.refresh();
      else setErro(r.erro);
    });
  return (
    <div className={n.linhaBotoes}>
      <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => responder(true)}>
        Aceitar a indicação
      </button>
      <button type="button" className="botao" disabled={ocupado} onClick={() => responder(false)}>
        Recusar
      </button>
      {erro ? (
        <p className={n.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
