"use client";

import { useActionState } from "react";
import { salvarOrientacoes } from "../planejamentos/acoes";

export function FormularioOrientacoes({ valor }: { valor: string }) {
  const [estado, acao, pendente] = useActionState(salvarOrientacoes, null);
  return (
    <form action={acao} className="cartao" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <label style={{ display: "flex", flexDirection: "column", gap: 6, fontWeight: 600 }}>
        Suas regras (uma por linha)
        <textarea name="valor" rows={14} defaultValue={valor} maxLength={20000} />
      </label>
      <button type="submit" className="botao botao-primario" disabled={pendente} style={{ alignSelf: "flex-start" }}>
        {pendente ? "Salvando..." : "Salvar"}
      </button>
      {estado ? <p role="status">{estado.ok ? estado.mensagem : estado.erro}</p> : null}
    </form>
  );
}
