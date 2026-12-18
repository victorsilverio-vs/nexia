"use client";

import { useState, useTransition } from "react";
import { moverPesquisaPreliminar } from "../../acoes";
import estilos from "../../empreendimentos.module.css";

/** Na pesquisa preliminar: leva os estudos para um empreendimento do dono. */
export function MoverPesquisa({ origem, destinos }: { origem: string; destinos: { id: string; nome: string }[] }) {
  const [destino, setDestino] = useState(destinos.length === 1 ? destinos[0].id : "");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <div className={estilos.aviso}>
      <p>
        <b>Pesquisa preliminar.</b> Fica com você, fora dos empreendimentos.{" "}
        {destinos.length
          ? "Quando o empreendimento existir, mova a pesquisa para ele: os estudos passam a aparecer lá, ao lado da viabilidade."
          : "Quando você tiver um empreendimento na plataforma, poderá mover esta pesquisa para ele."}
      </p>
      {destinos.length ? (
        <div className={estilos.moverLinha}>
          <label>
            Mover para
            <select value={destino} onChange={(e) => setDestino(e.currentTarget.value)} disabled={ocupado}>
              <option value="">Escolha o empreendimento…</option>
              {destinos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="botao"
            disabled={!destino || ocupado}
            onClick={() => {
              const nome = destinos.find((d) => d.id === destino)?.nome ?? "";
              if (!window.confirm(`Mover os estudos desta pesquisa para "${nome}"?`)) return;
              setErro(null);
              iniciar(async () => {
                const r = await moverPesquisaPreliminar(origem, destino);
                if (r && !r.ok) setErro(r.erro);
              });
            }}
          >
            {ocupado ? "Movendo…" : "Mover"}
          </button>
        </div>
      ) : null}
      {erro ? (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
