"use client";

import { useActionState, useState } from "react";
import type { ModeloCondicao } from "@/lib/acordos/modelos";
import { salvarCondicaoPromocional, type ResultadoSimples } from "../../acoes";
import estilos from "../../equipe.module.css";

export function FormularioCondicao({
  membroId,
  condicao,
  bloqueado,
  rotulo = "Condição especial (cláusula 3.2)",
  exemplo = "Ex.: Membro fundador: R$ 497,00 pelos 4 primeiros meses",
  modelos = [],
}: {
  membroId: string;
  condicao: string;
  bloqueado: boolean;
  rotulo?: string;
  exemplo?: string;
  /** Textos prontos que a equipe pode escolher e ajustar. */
  modelos?: ModeloCondicao[];
}) {
  const [texto, setTexto] = useState(condicao);
  const [estado, acao, salvando] = useActionState<ResultadoSimples | null, FormData>(
    salvarCondicaoPromocional.bind(null, membroId),
    null,
  );
  return (
    <form action={acao} className={estilos.formulario}>
      <label>
        {rotulo}
        <textarea
          name="condicao"
          rows={modelos.length ? 5 : 2}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={500}
          disabled={bloqueado}
          placeholder={exemplo}
        />
      </label>
      {modelos.length && !bloqueado ? (
        <label>
          Usar um modelo
          <select
            value=""
            onChange={(e) => {
              const m = modelos.find((x) => x.id === e.target.value);
              if (m && (!texto.trim() || window.confirm("Trocar o texto atual pelo modelo?"))) setTexto(m.texto);
            }}
          >
            <option value="">Escolha para preencher o campo acima</option>
            {modelos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {bloqueado ? (
        <p className={estilos.detalhe}>O termo já foi aceito com a condição acima. Mudanças agora valem como acordo à parte.</p>
      ) : null}
      {estado ? (
        <p className={estado.ok ? estilos.mensagemOk : estilos.mensagemErro}>{estado.ok ? estado.mensagem : estado.erro}</p>
      ) : null}
      {!bloqueado ? (
        <button type="submit" className="botao" disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar condição"}
        </button>
      ) : null}
    </form>
  );
}
