"use client";

import { useActionState } from "react";
import { salvarCondicaoPromocional, type ResultadoSimples } from "../../acoes";
import estilos from "../../equipe.module.css";

export function FormularioCondicao({
  membroId,
  condicao,
  bloqueado,
  rotulo = "Condição especial (cláusula 3.2)",
  exemplo = "Ex.: Membro fundador: R$ 497,00 pelos 4 primeiros meses",
}: {
  membroId: string;
  condicao: string;
  bloqueado: boolean;
  rotulo?: string;
  exemplo?: string;
}) {
  const [estado, acao, salvando] = useActionState<ResultadoSimples | null, FormData>(
    salvarCondicaoPromocional.bind(null, membroId),
    null,
  );
  return (
    <form action={acao} className={estilos.formulario}>
      <label>
        {rotulo}
        <textarea name="condicao" rows={2} defaultValue={condicao} maxLength={500} disabled={bloqueado} placeholder={exemplo} />
      </label>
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
