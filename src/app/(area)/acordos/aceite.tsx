"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import estilosTermo from "../termo/termo.module.css";
import { aceitarAcordo, pedirCodigoAcordo } from "./acoes";

export function AceiteAcordo({ acordoId }: { acordoId: string }) {
  const router = useRouter();
  const [concordo, setConcordo] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  const pedir = () =>
    iniciar(async () => {
      const r = await pedirCodigoAcordo(acordoId);
      if (r.ok) {
        setEnviado(true);
        setMensagem({ ok: true, texto: "Enviamos um código de 6 dígitos para o seu e-mail." });
      } else setMensagem({ ok: false, texto: r.erro });
    });

  const aceitar = () =>
    iniciar(async () => {
      const r = await aceitarAcordo(acordoId, codigo, concordo);
      if (r.ok) {
        setMensagem({ ok: true, texto: "Acordo aceito. Uma cópia foi enviada para o seu e-mail." });
        router.refresh();
      } else setMensagem({ ok: false, texto: r.erro });
    });

  return (
    <div className={estilosTermo.formulario}>
      <label className={`${estilosTermo.opcao} ${estilosTermo.aceite}`}>
        <input type="checkbox" checked={concordo} onChange={(e) => setConcordo(e.target.checked)} />
        <span>Li e concordo com este Acordo Comercial, que passa a integrar o meu termo com a NEXIA.</span>
      </label>
      {mensagem ? (
        <p className={mensagem.ok ? estilosTermo.ok : estilosTermo.erro} role="status">
          {mensagem.texto}
        </p>
      ) : null}
      {!enviado ? (
        <button type="button" className="botao botao-primario" disabled={!concordo || pendente} onClick={pedir}>
          {pendente ? "Enviando…" : "Receber código por e-mail"}
        </button>
      ) : (
        <div className={estilosTermo.codigo}>
          <label>
            Código recebido por e-mail
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <button
            type="button"
            className="botao botao-primario"
            disabled={codigo.length !== 6 || !concordo || pendente}
            onClick={aceitar}
          >
            {pendente ? "Confirmando…" : "Aceitar acordo"}
          </button>
          <button type="button" className={estilosTermo.link} disabled={pendente} onClick={pedir}>
            Reenviar código
          </button>
        </div>
      )}
    </div>
  );
}
