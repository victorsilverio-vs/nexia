"use client";

import { useState, useTransition } from "react";
import { mudarAssinatura, type MudancaAssinatura, type ResultadoReprocessar } from "./acoes";
import estilos from "../equipe.module.css";

const ROTULO: Record<MudancaAssinatura, string> = {
  cancelar: "Marcar como cancelada",
  reativar: "Reativar",
  em_dia: "Marcar em dia",
};

const CONFIRMA: Partial<Record<MudancaAssinatura, string>> = {
  cancelar:
    "Confirme que a assinatura já foi cancelada no Asaas. A pessoa terá 30 dias para baixar os documentos; depois, perde o acesso.",
  em_dia: "Marcar em dia libera o acesso mesmo sem o Asaas confirmar o pagamento. Continuar?",
};

export function BotoesAssinatura({ id, status }: { id: number; status: string }) {
  const [resultado, setResultado] = useState<ResultadoReprocessar | null>(null);
  const [pendente, iniciar] = useTransition();
  const opcoes: MudancaAssinatura[] =
    status === "cancelada" ? ["reativar"] : status === "atrasada" ? ["em_dia", "cancelar"] : ["cancelar"];
  return (
    <span style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 8 }}>
      {opcoes.map((m) => (
        <button
          key={m}
          type="button"
          className="botao"
          style={{ minHeight: 36, padding: "4px 12px", fontSize: "0.9rem" }}
          disabled={pendente}
          onClick={() => {
            if (CONFIRMA[m] && !confirm(CONFIRMA[m])) return;
            iniciar(async () => setResultado(await mudarAssinatura(id, m)));
          }}
        >
          {ROTULO[m]}
        </button>
      ))}
      {resultado ? <span className={resultado.ok ? estilos.detalhe : estilos.erroCampo}>{resultado.mensagem}</span> : null}
    </span>
  );
}
