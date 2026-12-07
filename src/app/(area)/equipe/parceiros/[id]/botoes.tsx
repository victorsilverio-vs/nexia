"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reenviarConvite } from "../../acoes";
import { definirVisivel, tornarMembro } from "../acoes";
import estilos from "../../equipe.module.css";

type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };

export function BotoesParceiro({
  perfilId,
  visivel,
  temPerfil,
  admin = false,
}: {
  perfilId: string;
  visivel: boolean;
  temPerfil: boolean;
  admin?: boolean;
}) {
  const router = useRouter();
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const executar = (acao: () => Promise<Resultado>) => iniciar(async () => setResultado(await acao()));

  return (
    <>
      <div className={estilos.acoes}>
        {temPerfil ? (
          <button
            type="button"
            className={visivel ? "botao" : "botao botao-primario"}
            disabled={pendente}
            onClick={() => executar(() => definirVisivel(perfilId, !visivel))}
          >
            {visivel ? "Tirar do Hub" : "Publicar no Hub"}
          </button>
        ) : null}
        <button type="button" className="botao" disabled={pendente} onClick={() => executar(() => reenviarConvite(perfilId))}>
          Reenviar convite
        </button>
        {admin ? (
          <button
            type="button"
            className="botao"
            disabled={pendente}
            onClick={() => {
              if (!window.confirm("Mudar esta pessoa de parceiro para membro? O perfil do Hub (não publicado) é apagado."))
                return;
              iniciar(async () => {
                const r = await tornarMembro(perfilId);
                setResultado(r);
                if (r.ok) router.push(`/equipe/membros/${perfilId}`);
              });
            }}
          >
            Mudar para membro
          </button>
        ) : null}
      </div>
      {resultado ? (
        <p className={resultado.ok ? estilos.mensagemOk : estilos.mensagemErro} role="status" style={{ marginTop: 12 }}>
          {resultado.ok ? resultado.mensagem : resultado.erro}
        </p>
      ) : null}
    </>
  );
}
