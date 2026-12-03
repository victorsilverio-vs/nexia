"use client";

import { useActionState } from "react";
import type { Sala } from "@/lib/encontros";
import { salvarSala } from "./acoes";
import estilos from "./encontros.module.css";

export function FormularioSala({ sala }: { sala: Sala }) {
  const [estado, acao, pendente] = useActionState(salvarSala.bind(null, sala.tipo), null);
  return (
    <form action={acao} className={`cartao ${estilos.form}`}>
      <h2>{sala.nome}</h2>
      {sala.tipo === "conselho" ? <p className={estilos.ajuda}>Só os membros marcados como Cúpula (na ficha do membro) veem este encontro.</p> : null}
      <label>
        Nome
        <input name="nome" defaultValue={sala.nome} maxLength={80} required />
      </label>
      <label>
        Quando
        <input name="quando" defaultValue={sala.quando} maxLength={200} placeholder="Ex.: Quartas, às 18h" />
      </label>
      <label>
        Link da sala (Zoom)
        <input name="link" type="url" defaultValue={sala.link ?? ""} maxLength={500} placeholder="https://us06web.zoom.us/j/..." />
      </label>
      <div className={estilos.linha}>
        <button type="submit" className="botao botao-primario" disabled={pendente}>
          {pendente ? "Salvando…" : "Salvar"}
        </button>
        {sala.link ? (
          <a href={sala.link} target="_blank" rel="noreferrer noopener">
            Testar link
          </a>
        ) : null}
      </div>
      {estado ? (
        <p className={estado.ok ? estilos.ok : estilos.erro} role="status">
          {estado.ok ? estado.mensagem : estado.erro}
        </p>
      ) : null}
    </form>
  );
}
