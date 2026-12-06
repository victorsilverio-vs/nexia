"use client";

import { useActionState } from "react";
import { registrarIndicacao, type EstadoIndicacao } from "./acoes";
import estilos from "./indicacao.module.css";

export function FormularioIndicacao({ codigo }: { codigo: string }) {
  const [estado, acao, enviando] = useActionState<EstadoIndicacao, FormData>(registrarIndicacao, { tipo: "inicial" });

  if (estado.tipo === "registrado") {
    return (
      <div className={estilos.enviado} role="status">
        <h2>Indicação anotada</h2>
        <p>
          Na hora de pagar, use o mesmo e-mail: <strong>{estado.email}</strong>. É por ele que a gente liga a indicação à sua
          assinatura.
        </p>
        <a href="/assinar" className={`botao botao-primario ${estilos.botaoLink}`}>
          Ver a assinatura e garantir a vaga
        </a>
      </div>
    );
  }

  return (
    <form action={acao} className={estilos.formulario}>
      <input type="hidden" name="codigo" value={codigo} />
      <label htmlFor="nome">Seu nome</label>
      <input id="nome" name="nome" autoComplete="name" required maxLength={120} />
      <label htmlFor="email">Seu e-mail (o mesmo que vai usar no pagamento)</label>
      <input
        id="email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        maxLength={200}
        placeholder="voce@empresa.com.br"
      />
      <label className={estilos.consentimento}>
        <input type="checkbox" name="consentimento" value="sim" required />
        <span>
          Autorizo a NEXIA a guardar meu nome e e-mail para registrar esta indicação, conforme a{" "}
          <a href="/privacidade">política de privacidade</a>.
        </span>
      </label>
      {estado.tipo === "erro" ? (
        <p className={estilos.erro} role="alert">
          {estado.mensagem}
        </p>
      ) : null}
      <button type="submit" className="botao botao-primario" disabled={enviando}>
        {enviando ? "Registrando…" : "Continuar para a assinatura"}
      </button>
    </form>
  );
}
