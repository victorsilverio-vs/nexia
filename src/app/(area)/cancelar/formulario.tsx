"use client";

import { useActionState, useEffect, useState } from "react";
import { HORARIOS, MOTIVOS, VOLTARIA } from "@/lib/cancelamento";
import { pedirCancelamento, type ResultadoCancelamento } from "./acoes";
import c from "./cancelar.module.css";

export function FormularioCancelamento() {
  const [estado, enviar, pendente] = useActionState<ResultadoCancelamento | null, FormData>(pedirCancelamento, null);
  const [outro, setOutro] = useState(false);

  // Pedido registrado: segue direto para o WhatsApp (o botão abaixo fica de reserva).
  useEffect(() => {
    if (estado?.ok && estado.link) window.location.href = estado.link;
  }, [estado]);

  if (estado?.ok) {
    return (
      <div className={c.cartao} role="status">
        <h2>Pedido registrado</h2>
        {estado.link ? (
          <>
            <p>Falta enviar a mensagem no WhatsApp. Se ele não abriu sozinho, toque no botão.</p>
            <a className="botao botao-primario" href={estado.link}>
              Enviar no WhatsApp
            </a>
          </>
        ) : (
          <p>A equipe NEXIA vai falar com você pelo WhatsApp do seu cadastro.</p>
        )}
      </div>
    );
  }

  return (
    <form action={enviar} className={c.cartao}>
      <fieldset className={c.grupo}>
        <legend>Por que você quer cancelar? Pode marcar mais de um.</legend>
        {MOTIVOS.map((m) => (
          <label key={m.valor} className={c.opcao}>
            <input
              type="checkbox"
              name="motivos"
              value={m.valor}
              onChange={m.valor === "outro" ? (e) => setOutro(e.target.checked) : undefined}
            />
            {m.rotulo}
          </label>
        ))}
      </fieldset>

      <label className={c.campo}>
        {outro ? "Qual é o outro motivo? Conte um pouco mais" : "Quer contar um pouco mais? (opcional)"}
        <textarea name="detalhes" rows={3} maxLength={1000} required={outro} />
      </label>

      <label className={c.campo}>
        O que faria você ficar? (opcional)
        <textarea name="ficaria" rows={2} maxLength={1000} />
      </label>

      <fieldset className={c.grupo}>
        <legend>Você voltaria à NEXIA no futuro?</legend>
        <div className={c.linha}>
          {Object.entries(VOLTARIA).map(([v, r]) => (
            <label key={v} className={c.opcao}>
              <input type="radio" name="voltaria" value={v} />
              {r}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className={c.grupo}>
        <legend>Melhor horário para a Mariana falar com você</legend>
        <div className={c.linha}>
          {Object.entries(HORARIOS).map(([v, r]) => (
            <label key={v} className={c.opcao}>
              <input type="radio" name="horario" value={v} />
              {r}
            </label>
          ))}
        </div>
      </fieldset>

      {estado && !estado.ok ? (
        <p className={c.erro} role="alert">
          {estado.erro}
        </p>
      ) : null}
      <div>
        <button type="submit" className="botao" disabled={pendente}>
          {pendente ? "Registrando…" : "Solicitar cancelamento"}
        </button>
      </div>
    </form>
  );
}
