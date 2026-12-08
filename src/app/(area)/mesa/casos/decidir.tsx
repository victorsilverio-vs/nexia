"use client";

import { useActionState, useState } from "react";
import { STATUS_CASO, type StatusCaso } from "@/lib/casos-live/regras";
import { decidirCaso, type ResultadoCaso } from "../../encontros/acoes";
import e from "../../encontros/encontros.module.css";

/** Admin: decide o caso (vai para a Live, fica para depois, não cabe, ou foi apresentado). */
export function DecidirCaso({
  id,
  status,
  dataLive,
  resposta,
  proximaLive,
}: {
  id: string;
  status: StatusCaso;
  dataLive: string | null;
  resposta: string | null;
  proximaLive: string;
}) {
  const [estado, acao, salvando] = useActionState<ResultadoCaso | null, FormData>(decidirCaso.bind(null, id), null);
  const [d, setD] = useState<{ status: StatusCaso; data: string; resposta: string }>({
    status: status === "enviado" ? "agendado" : status,
    data: dataLive ?? proximaLive,
    resposta: resposta ?? "",
  });

  return (
    <form action={acao} className={e.decisao}>
      <div className={e.linha}>
        <label>
          Decisão
          <select name="status" value={d.status} onChange={(x) => setD({ ...d, status: x.target.value as StatusCaso })}>
            {(["agendado", "depois", "recusado", "apresentado"] as StatusCaso[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_CASO[s]}
              </option>
            ))}
          </select>
        </label>
        {d.status === "agendado" || d.status === "apresentado" ? (
          <label>
            Data da Live
            <input type="date" name="data" value={d.data} onChange={(x) => setD({ ...d, data: x.target.value })} />
          </label>
        ) : null}
      </div>
      <label>
        Resposta ao membro {d.status === "agendado" || d.status === "apresentado" ? "(opcional)" : ""}
        <textarea
          name="resposta"
          rows={2}
          maxLength={2000}
          value={d.resposta}
          onChange={(x) => setD({ ...d, resposta: x.target.value })}
          placeholder="Ex.: Traga a matrícula e a proposta do dono para a Live."
        />
      </label>
      {estado ? (
        <p role="status" className={estado.ok ? e.ok : e.erro}>
          {estado.ok ? estado.mensagem : estado.erro}
        </p>
      ) : null}
      <div>
        <button type="submit" className="botao botao-primario" disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar decisão"}
        </button>
      </div>
    </form>
  );
}
