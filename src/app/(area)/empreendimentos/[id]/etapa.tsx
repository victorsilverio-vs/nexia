"use client";

import { useState, useTransition } from "react";
import { ETAPA_MINIMA } from "@/lib/empreendimentos/ferramentas";
import { definirEtapaEmpreendimento } from "../acoes";
import estilos from "../empreendimentos.module.css";

/** O que cada etapa libera no empreendimento, para a equipe decidir com um clique. */
function libera(n: number): string {
  const l: string[] = [];
  if (n === ETAPA_MINIMA.mercado) l.push("estudo de mercado");
  if (n === ETAPA_MINIMA.viabilidade) l.push("viabilidade e business plan (este, depois que o admin liberar)");
  return l.length ? ` Libera para o membro: ${l.join("; ")}.` : "";
}

/** Barra de etapas clicável (equipe e admin). */
export function EtapaClicavel({
  empreendimentoId,
  atual,
  etapas,
}: {
  empreendimentoId: string;
  atual: number | null;
  etapas: readonly string[];
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      <ol className={estilos.etapas} aria-label="Etapas (clique para mudar)">
        {etapas.map((e, i) => {
          const n = i + 1;
          return (
            <li key={e} className={atual === n ? estilos.atual : atual && n < atual ? estilos.feita : undefined}>
              <button
                type="button"
                className={estilos.etapaBotao}
                title={`${n}. ${e}`}
                aria-current={atual === n ? "step" : undefined}
                disabled={ocupado || atual === n}
                onClick={() => {
                  if (!window.confirm(`Mudar o empreendimento para a etapa ${n} (${e})?${libera(n)}`)) return;
                  setErro(null);
                  iniciar(async () => {
                    const r = await definirEtapaEmpreendimento(empreendimentoId, n);
                    if (!r.ok) setErro(r.erro);
                  });
                }}
              >
                {n}
              </button>
            </li>
          );
        })}
      </ol>
      <p className={estilos.dicaEtapa}>
        Clique numa etapa para mudar. A etapa do empreendimento libera as ferramentas: mercado a partir da {ETAPA_MINIMA.mercado},
        viabilidade a partir da {ETAPA_MINIMA.viabilidade}.
      </p>
      {erro ? (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}
