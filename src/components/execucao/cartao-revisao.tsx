"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { revisarItem } from "@/app/(area)/equipe/execucao/acoes";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { ROTULO_NOTA, ROTULO_STATUS, dataCurta } from "@/lib/execucao/regras";
import type { ItemExecucao } from "@/lib/execucao/servidor";
import estilos from "./execucao.module.css";

type Props = { membroId: string; nomeMembro?: string; item: ItemExecucao };

/** Item visto pela equipe: evidências, notas e decisão (confirmar, devolver, reabrir). */
export function CartaoRevisao({ membroId, nomeMembro, item }: Props) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [comentario, setComentario] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  function decidir(decisao: "confirmado" | "devolvido" | "reabrir") {
    setErro(null);
    iniciar(async () => {
      const r = await revisarItem(membroId, item.id, decisao, comentario);
      if (!r.ok) setErro(r.erro);
      else {
        setComentario("");
        router.refresh();
      }
    });
  }

  return (
    <article className={`${estilos.item} ${estilos[item.status]}`}>
      <div className={estilos.cabeca}>
        <div>
          {nomeMembro ? (
            <p className={estilos.meta} style={{ marginTop: 0 }}>
              <Link href={`/equipe/membros/${membroId}`}>{nomeMembro}</Link> · Etapa {item.etapa}. {ETAPAS[item.etapa - 1]}
            </p>
          ) : null}
          <p className={estilos.acao}>{item.acao}</p>
        </div>
        <span className={`${estilos.selo} ${estilos[item.status]}`}>{ROTULO_STATUS[item.status]}</span>
      </div>
      <p className={estilos.meta}>
        {[
          item.responsavel && `Responsável: ${item.responsavel}`,
          item.concluidoEm && `Membro concluiu em ${dataCurta(item.concluidoEm)}`,
          item.revisadoEm && `Revisado em ${dataCurta(item.revisadoEm)}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {item.comentario ? (
        <p className={estilos.comentario}>
          <strong>Comentário da equipe: </strong>
          {item.comentario}
        </p>
      ) : null}

      <div className={estilos.bloco}>
        <h4>Evidências</h4>
        {item.evidencias.length ? (
          <ul className={estilos.evidencias}>
            {item.evidencias.map((e) => (
              <li key={e.id}>
                {e.href ? (
                  <a href={e.href} target="_blank" rel="noreferrer noopener">
                    {e.nome}
                  </a>
                ) : (
                  e.nome
                )}
                <span className={estilos.legenda}>{e.arquivo ? "arquivo" : "link"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={estilos.legenda}>Nenhuma evidência anexada.</p>
        )}
      </div>

      {item.notas.length ? (
        <div className={estilos.bloco}>
          <h4>Notas do membro</h4>
          <ul className={estilos.notas}>
            {item.notas.map((n) => (
              <li key={n.id}>
                <span className={estilos.tipoNota}>{ROTULO_NOTA[n.tipo]}</span>
                <span className={estilos.textoNota}>{n.texto}</span>
                {n.resposta ? <p className={estilos.respostaNota}>{n.resposta}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {item.status === "feito_membro" || item.status === "confirmado" ? (
        <div className={estilos.form}>
          <label>
            Comentário para o membro {item.status === "feito_membro" ? "(obrigatório para devolver)" : "(opcional)"}
            <textarea rows={2} value={comentario} maxLength={2000} onChange={(e) => setComentario(e.target.value)} />
          </label>
          <div className={estilos.linhaForm}>
            {item.status === "feito_membro" ? (
              <>
                <button type="button" className="botao botao-primario" disabled={pendente} onClick={() => decidir("confirmado")}>
                  Confirmar
                </button>
                <button
                  type="button"
                  className="botao"
                  disabled={pendente || comentario.trim().length < 3}
                  onClick={() => decidir("devolvido")}
                >
                  Devolver para ajuste
                </button>
              </>
            ) : (
              <button type="button" className="botao" disabled={pendente} onClick={() => decidir("reabrir")}>
                Reabrir item
              </button>
            )}
          </div>
        </div>
      ) : null}
      {erro ? (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </article>
  );
}
