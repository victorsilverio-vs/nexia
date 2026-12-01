"use client";

import { useState, useTransition } from "react";
import { reprocessar, type ResultadoReprocessar } from "./acoes";
import estilos from "../equipe.module.css";

export function BotaoReprocessar({ eventoId }: { eventoId: string }) {
  const [resultado, setResultado] = useState<ResultadoReprocessar | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <span style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 8 }}>
      <button
        type="button"
        className="botao"
        style={{ minHeight: 40, padding: "6px 14px" }}
        disabled={pendente}
        onClick={() => iniciar(async () => setResultado(await reprocessar(eventoId)))}
      >
        {pendente ? "Processando…" : "Processar de novo"}
      </button>
      {resultado ? (
        <span className={resultado.ok ? estilos.detalhe : estilos.erroCampo}>{resultado.mensagem}</span>
      ) : null}
    </span>
  );
}
