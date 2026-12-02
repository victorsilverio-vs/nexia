"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import estilos from "@/components/execucao/execucao.module.css";
import { ROTULO_NOTA, dataCurta, type TipoNota } from "@/lib/execucao/regras";
import { responderNota } from "./acoes";

type Props = {
  id: string;
  tipo: TipoNota;
  texto: string;
  acao: string;
  criadoEm: string;
  resposta: string | null;
  discutidaEm: string | null;
};

export function NotaPauta(p: Props) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [resposta, setResposta] = useState(p.resposta ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  function salvar(discutida: boolean) {
    setMsg(null);
    iniciar(async () => {
      const r = await responderNota(p.id, resposta, discutida);
      if (!r.ok) setMsg({ ok: false, texto: r.erro });
      else {
        setMsg({ ok: true, texto: discutida ? "Marcada como discutida." : "Resposta salva. O membro já vê." });
        router.refresh();
      }
    });
  }

  return (
    <li className={estilos.item}>
      <p className={estilos.meta} style={{ marginTop: 0 }}>
        Item: {p.acao} · {dataCurta(p.criadoEm)}
      </p>
      <p style={{ margin: "6px 0 0" }}>
        <span className={estilos.tipoNota}>{ROTULO_NOTA[p.tipo]}</span>
        <span className={estilos.textoNota}>{p.texto}</span>
      </p>
      <div className={estilos.form}>
        <label>
          Resposta (o membro vê)
          <textarea rows={2} value={resposta} maxLength={3000} onChange={(e) => setResposta(e.target.value)} />
        </label>
        <div className={estilos.linhaForm}>
          <button type="button" className="botao" disabled={pendente} onClick={() => salvar(Boolean(p.discutidaEm))}>
            Salvar resposta
          </button>
          {p.discutidaEm ? (
            <button type="button" className={estilos.link} disabled={pendente} onClick={() => salvar(false)}>
              Voltar para a pauta
            </button>
          ) : (
            <button type="button" className="botao botao-primario" disabled={pendente} onClick={() => salvar(true)}>
              Salvar e marcar como discutida
            </button>
          )}
        </div>
      </div>
      {msg ? <p className={msg.ok ? estilos.ok : estilos.erro}>{msg.texto}</p> : null}
    </li>
  );
}
