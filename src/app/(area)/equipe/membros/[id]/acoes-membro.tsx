"use client";

import { useState, useTransition } from "react";
import { devolverDossie, liberarNovaConversa, reenviarConvite, type ResultadoSimples } from "../../acoes";
import estilos from "../../equipe.module.css";

export function AcoesMembro({
  membroId,
  dossieEnviado,
  podeLiberarConversa = false,
}: {
  membroId: string;
  dossieEnviado: boolean;
  podeLiberarConversa?: boolean;
}) {
  const [resultado, setResultado] = useState<ResultadoSimples | null>(null);
  const [pendente, iniciar] = useTransition();

  const executar = (acao: () => Promise<ResultadoSimples>) => iniciar(async () => setResultado(await acao()));

  return (
    <>
      <div className={estilos.acoes}>
        {dossieEnviado ? (
          <button
            type="button"
            className="botao"
            disabled={pendente}
            onClick={() => {
              if (
                window.confirm("Devolver o dossiê para o membro corrigir? Ele volta a poder editar e precisa enviar de novo.")
              ) {
                executar(() => devolverDossie(membroId));
              }
            }}
          >
            Devolver dossiê
          </button>
        ) : null}
        {podeLiberarConversa ? (
          <button
            type="button"
            className="botao"
            disabled={pendente}
            onClick={() => {
              if (window.confirm("Liberar o botão de agendar de novo? Use se o membro abriu a agenda e não concluiu.")) {
                executar(() => liberarNovaConversa(membroId));
              }
            }}
          >
            Liberar nova conversa
          </button>
        ) : null}
        <button type="button" className="botao" disabled={pendente} onClick={() => executar(() => reenviarConvite(membroId))}>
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
