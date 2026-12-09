"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { responderComoCliente } from "./acoes";
import n from "./negocios.module.css";

/** Botões do membro indicado como cliente: aceitar o contato ou recusar. */
export function RespostaCliente({ id, prestador }: { id: string; prestador: string }) {
  const [ocupado, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const router = useRouter();
  const responder = (aceitar: boolean) =>
    iniciar(async () => {
      if (
        !aceitar &&
        !confirm("Recusar esta indicação? Quem indicou e quem atenderia vão ver que você preferiu não ser contatado.")
      )
        return;
      const r = await responderComoCliente(id, aceitar);
      if (r.ok) router.refresh();
      else setErro(r.erro);
    });
  return (
    <div className={n.linhaBotoes}>
      <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => responder(true)}>
        Aceitar o contato de {prestador}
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
