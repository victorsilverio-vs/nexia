"use client";

import { useState, useTransition } from "react";
import { reenviarConvite } from "../../acoes";
import { definirVisivel } from "../acoes";
import estilos from "../../equipe.module.css";

type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };

export function BotoesParceiro({ perfilId, visivel, temPerfil }: { perfilId: string; visivel: boolean; temPerfil: boolean }) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const executar = (acao: () => Promise<Resultado>) => iniciar(async () => setResultado(await acao()));

  return (
    <>
      <div className={estilos.acoes}>
        {temPerfil ? (
          <button
            type="button"
            className={visivel ? "botao" : "botao botao-primario"}
            disabled={pendente}
            onClick={() => executar(() => definirVisivel(perfilId, !visivel))}
          >
            {visivel ? "Tirar do Hub" : "Publicar no Hub"}
          </button>
        ) : null}
        <button type="button" className="botao" disabled={pendente} onClick={() => executar(() => reenviarConvite(perfilId))}>
          Reenviar convite
        </button>
      </div>
      {resultado ? (
        <p className={resultado.ok ? estilos.mensagemOk : estilos.mensagemErro} role="status" style={{ marginTop: 12 }}>
          {resultado.ok ? resultado.mensagem : resultado.erro}
        </p>
      ) : null}
    </>
  );
}
