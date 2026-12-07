"use client";

import { useActionState, useState, useTransition } from "react";
import { EXPOSICAO, type Exposicao } from "@/lib/casos-live/regras";
import { candidatarCaso, desistirCaso, type ResultadoCaso } from "./acoes";
import estilos from "./encontros.module.css";

/** Formulário do membro para candidatar um caso (campos controlados: o React 19 limpa formulários soltos). */
export function CandidatarCaso({ empreendimentos }: { empreendimentos: { id: string; nome: string }[] }) {
  const [estado, acao, enviando] = useActionState<ResultadoCaso | null, FormData>(candidatarCaso, null);
  const [c, setC] = useState({
    titulo: "",
    pedido: "",
    duvida: "",
    exposicao: "sem_identificar" as Exposicao,
    empreendimento: "",
  });
  const mudar = (x: Partial<typeof c>) => setC((v) => ({ ...v, ...x }));

  return (
    <form action={acao} className={estilos.formulario}>
      {empreendimentos.length ? (
        <label>
          Empreendimento (opcional)
          <select name="empreendimento" value={c.empreendimento} onChange={(e) => mudar({ empreendimento: e.target.value })}>
            <option value="">Não é de um empreendimento cadastrado</option>
            {empreendimentos.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label>
        Título do caso
        <input
          name="titulo"
          value={c.titulo}
          onChange={(e) => mudar({ titulo: e.target.value })}
          maxLength={150}
          placeholder="Ex.: Terreno de 1.200 m² em Goiânia, proposta de permuta"
          required
        />
      </label>
      <label>
        Conte o caso
        <textarea
          name="pedido"
          rows={5}
          value={c.pedido}
          onChange={(e) => mudar({ pedido: e.target.value })}
          maxLength={3000}
          placeholder="O que é, onde fica, em que pé está, os números que você já tem."
          required
        />
      </label>
      <label>
        Qual a sua dúvida principal?
        <textarea
          name="duvida"
          rows={2}
          value={c.duvida}
          onChange={(e) => mudar({ duvida: e.target.value })}
          maxLength={1000}
          placeholder="Ex.: A permuta de 25% fecha a conta?"
          required
        />
      </label>
      <fieldset className={estilos.opcoes}>
        <legend>Como o caso pode aparecer na Live</legend>
        {(Object.keys(EXPOSICAO) as Exposicao[]).map((k) => (
          <label key={k}>
            <input type="radio" name="exposicao" value={k} checked={c.exposicao === k} onChange={() => mudar({ exposicao: k })} />
            {EXPOSICAO[k]}
          </label>
        ))}
      </fieldset>
      {estado ? (
        <p role="status" className={estado.ok ? estilos.ok : estilos.erro}>
          {estado.ok ? estado.mensagem : estado.erro}
        </p>
      ) : null}
      <button type="submit" className="botao botao-primario" disabled={enviando}>
        {enviando ? "Enviando…" : "Candidatar caso"}
      </button>
    </form>
  );
}

export function BotaoDesistir({ id }: { id: string }) {
  const [r, setR] = useState<ResultadoCaso | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <>
      <button
        type="button"
        className="botao"
        disabled={pendente}
        onClick={() => {
          if (window.confirm("Retirar este caso da análise?")) iniciar(async () => setR(await desistirCaso(id)));
        }}
      >
        Desistir do pedido
      </button>
      {r && !r.ok ? <p className={estilos.erro}>{r.erro}</p> : null}
    </>
  );
}
