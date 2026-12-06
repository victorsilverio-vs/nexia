"use client";

import { useState } from "react";

export function BotoesLink({ url }: { url: string }) {
  const [copiado, setCopiado] = useState(false);
  const texto = `Estou na NEXIA, a assessoria em desenvolvimento imobiliário do Ecossistema VS. Entrando pelo meu link você ganha 20% nas 3 mensalidades seguintes: ${url}`;
  return (
    <>
      <button
        type="button"
        className="botao botao-primario"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          } catch {
            setCopiado(false);
          }
        }}
      >
        {copiado ? "Copiado" : "Copiar link"}
      </button>
      <a className="botao" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">
        Enviar pelo WhatsApp
      </a>
    </>
  );
}
