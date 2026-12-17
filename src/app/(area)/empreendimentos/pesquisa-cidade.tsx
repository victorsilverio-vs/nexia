"use client";

import { useActionState } from "react";
import { UFS } from "@/lib/dossie/perguntas";
import { abrirPesquisaDeCidade } from "./acoes";
import estilos from "./empreendimentos.module.css";

export function PesquisaDeCidade() {
  const [estado, acao, pendente] = useActionState(abrirPesquisaDeCidade, null);
  return (
    <form action={acao} className={estilos.formulario}>
      <div className={estilos.duas}>
        <label>
          Cidade
          <input name="cidade" required maxLength={120} placeholder="Ex.: Araxá" />
        </label>
        <label>
          Estado
          <select name="uf" required defaultValue="">
            <option value="">—</option>
            {UFS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
        <label>
          Bairro ou região (opcional)
          <input name="bairro" maxLength={120} />
        </label>
      </div>
      <button type="submit" className="botao botao-primario" disabled={pendente}>
        {pendente ? "Abrindo..." : "Começar uma pesquisa preliminar"}
      </button>
      {estado && !estado.ok ? (
        <p className={estilos.erro} role="alert">
          {estado.erro}
        </p>
      ) : null}
    </form>
  );
}
