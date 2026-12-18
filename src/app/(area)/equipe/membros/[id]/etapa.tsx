"use client";

import { useState, useTransition } from "react";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import estilosE from "../../../empreendimentos/empreendimentos.module.css";
import { definirEtapaDoMembro } from "./acoes-etapa";

/**
 * Etapa da jornada do membro: libera o que é dele (biblioteca de modelos por etapa). A ferramenta de cada
 * empreendimento continua pela etapa do empreendimento. Vale a maior entre a definida e a automática.
 */
export function EtapaDoMembro({
  membroId,
  definida,
  automatica,
  admin,
}: {
  membroId: string;
  definida: number | null;
  automatica: number;
  admin: boolean;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const vale = Math.max(definida ?? 1, automatica);
  const mudar = (n: number | null, pergunta: string) => {
    if (!window.confirm(pergunta)) return;
    setErro(null);
    iniciar(async () => {
      const r = await definirEtapaDoMembro(membroId, n);
      if (!r.ok) setErro(r.erro);
    });
  };
  return (
    <>
      <p>
        Vale hoje: <b>etapa {vale}</b> ({ETAPAS[vale - 1]}). {definida ? `Definida por você: ${definida}.` : "Automática."} Pelos
        empreendimentos: {automatica}.
      </p>
      {admin ? (
        <>
          <ol className={estilosE.etapas} aria-label="Etapa do membro (clique para mudar)">
            {ETAPAS.map((e, i) => {
              const n = i + 1;
              return (
                <li key={e} className={vale === n ? estilosE.atual : n < vale ? estilosE.feita : undefined}>
                  <button
                    type="button"
                    className={estilosE.etapaBotao}
                    title={`${n}. ${e}`}
                    disabled={ocupado || definida === n}
                    onClick={() => mudar(n, `Colocar o membro na etapa ${n} (${e})? Libera a biblioteca dessa etapa.`)}
                  >
                    {n}
                  </button>
                </li>
              );
            })}
          </ol>
          {definida ? (
            <button
              type="button"
              className="botao"
              disabled={ocupado}
              onClick={() => mudar(null, "Voltar para a etapa automática (a dos empreendimentos)?")}
            >
              Voltar para a automática
            </button>
          ) : null}
        </>
      ) : null}
      <p className={estilosE.dicaEtapa}>
        A etapa do membro libera o que é dele (biblioteca de modelos). As ferramentas de cada empreendimento (mercado,
        viabilidade, business plan) seguem a etapa do empreendimento, que se muda na página dele. Vale a maior das duas.
      </p>
      {erro ? (
        <p className={estilosE.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}
