"use client";

import { useActionState } from "react";
import type { Sala } from "@/lib/encontros";
import { DIAS_SEMANA } from "@/lib/lembretes/agenda";
import { salvarSala } from "./acoes";
import estilos from "./encontros.module.css";

export function FormularioSala({ sala, proxima }: { sala: Sala; proxima: string | null }) {
  const [estado, acao, pendente] = useActionState(salvarSala.bind(null, sala.tipo), null);
  return (
    <form action={acao} className={`cartao ${estilos.form}`}>
      <h2>{sala.nome}</h2>
      {sala.tipo === "conselho" ? (
        <p className={estilos.ajuda}>Só os membros marcados como Cúpula (na ficha do membro) veem este encontro.</p>
      ) : null}
      <label>
        Nome
        <input name="nome" defaultValue={sala.nome} maxLength={80} required />
      </label>
      <label>
        Descrição para os membros
        <input
          name="quando"
          defaultValue={sala.quando}
          maxLength={200}
          placeholder="Ex.: Quartas, às 18h. Casos reais e aulas."
        />
      </label>
      <div className={estilos.grade2}>
        <label>
          Dia da semana
          <select name="dia_semana" defaultValue={sala.diaSemana ?? ""}>
            <option value="">—</option>
            {DIAS_SEMANA.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label>
          Hora (Brasília)
          <input name="hora" type="time" defaultValue={sala.hora ?? ""} />
        </label>
        <label>
          Frequência
          <select name="a_cada_semanas" defaultValue={String(sala.aCadaSemanas)}>
            <option value="1">Toda semana</option>
            <option value="2">A cada 15 dias</option>
          </select>
        </label>
        <label>
          Data do próximo (se quinzenal)
          <input name="referencia" type="date" defaultValue={sala.referencia ?? ""} />
        </label>
      </div>
      <label className={estilos.marcar}>
        <input type="checkbox" name="lembretes" defaultChecked={sala.lembretes} />
        Enviar lembrete por e-mail 1 dia e 1 hora antes
      </label>
      <p className={estilos.ajuda}>
        {proxima ? `Próximo: ${proxima}.` : "Preencha dia e hora para calcular o próximo encontro."}
      </p>
      <label>
        Link da sala (Zoom)
        <input
          name="link"
          type="url"
          defaultValue={sala.link ?? ""}
          maxLength={500}
          placeholder="https://us06web.zoom.us/j/..."
        />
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
