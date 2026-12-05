"use client";

import { useActionState, useTransition } from "react";
import { anotarEsperados, removerEsperado, type ResultadoEsperados } from "./acoes";
import estilos from "../equipe.module.css";

type Esperado = { email: string; usado_em: string | null };

/** E-mails de parceiros que vão pagar o link da turma fundadora: a conta já nasce como parceiro. */
export function ParceirosEsperados({ lista }: { lista: Esperado[] }) {
  const [estado, enviar, pendente] = useActionState<ResultadoEsperados | null, FormData>(anotarEsperados, null);
  const [removendo, iniciar] = useTransition();
  const aguardando = lista.filter((e) => !e.usado_em);
  const entraram = lista.filter((e) => e.usado_em);

  return (
    <section style={{ marginTop: 32 }}>
      <h2>Parceiros esperados (turma fundadora)</h2>
      <p>
        Anote o e-mail de cada parceiro <strong>antes</strong> de mandar o link da turma fundadora. Quando ele pagar com esse
        e-mail, a conta já nasce como parceiro. Anotar não cria conta nem manda convite: a pessoa só entra depois de pagar.
      </p>
      <form action={enviar} style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 560 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontWeight: 700 }}>
          E-mails (um por linha)
          <textarea name="emails" rows={4} placeholder={"fulano@empresa.com.br\nciclana@escritorio.com"} />
        </label>
        <button type="submit" className="botao botao-primario" disabled={pendente} style={{ alignSelf: "flex-start" }}>
          {pendente ? "Anotando…" : "Anotar e-mails"}
        </button>
        {estado ? <p role={estado.ok ? "status" : "alert"}>{estado.ok ? estado.mensagem : estado.erro}</p> : null}
      </form>
      {aguardando.length ? (
        <>
          <h3>Aguardando pagamento ({aguardando.length})</h3>
          <ul className={estilos.lista}>
            {aguardando.map((e) => (
              <li key={e.email} className={estilos.linha} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span>{e.email}</span>
                <button
                  type="button"
                  className="botao"
                  disabled={removendo}
                  onClick={() => iniciar(async () => void (await removerEsperado(e.email)))}
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {entraram.length ? (
        <p className={estilos.detalhe}>Já entraram como parceiro: {entraram.map((e) => e.email).join(", ")}.</p>
      ) : null}
    </section>
  );
}
