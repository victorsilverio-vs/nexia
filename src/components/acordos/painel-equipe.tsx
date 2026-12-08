"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ROTULO_STATUS_ACORDO, formatarPercentual } from "@/lib/acordos/acordo";
import type { Acordo } from "@/lib/acordos/servidor";
import {
  apagarRascunho,
  cancelarAcordo,
  enviarParaAceite,
  recolherAcordo,
  type EstadoAcordo,
} from "@/app/(area)/equipe/acordos/acoes";
import { EditorAcordo } from "./editor";
import estilos from "./acordos.module.css";

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "");

/** Seção "Acordos comerciais" da ficha (membro ou parceiro), para equipe e admin. */
export function PainelAcordos({
  perfilId,
  acordos,
  comModelos = false,
}: {
  perfilId: string;
  acordos: Acordo[];
  /** Mostra os acordos-modelo de parceiro (corretor, crédito) no editor. */
  comModelos?: boolean;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState<string | "novo" | null>(null);
  const [estado, setEstado] = useState<EstadoAcordo>(null);
  const [pendente, iniciar] = useTransition();
  const temRascunho = acordos.some((a) => a.status === "rascunho");
  const vigente = acordos.find((a) => a.status === "aceito");

  const executar = (acao: () => Promise<EstadoAcordo>, confirmar?: string) => {
    if (confirmar && !window.confirm(confirmar)) return;
    iniciar(async () => {
      setEstado(await acao());
      router.refresh();
    });
  };

  return (
    <div className={estilos.painel}>
      <p className={estilos.ajuda}>
        Condições específicas desta pessoa (Matriz Comercial individual). O rascunho só vocês veem; depois de enviado, a pessoa
        aceita na plataforma com código no e-mail e o acordo vale como aditivo ao Termo.{" "}
        {vigente
          ? `Em vigor: versão ${vigente.versao}, aceita em ${data(vigente.aceitoEm)}.`
          : "Nenhum acordo em vigor: vale o padrão do Termo."}
      </p>

      {acordos.map((a) => (
        <article key={a.id} className={`${estilos.acordo} ${a.status === "aceito" ? estilos.vigente : ""}`}>
          <header className={estilos.topo}>
            <strong>Versão {a.versao}</strong>
            <span className={estilos.status}>{ROTULO_STATUS_ACORDO[a.status]}</span>
            <span className={estilos.ajuda}>
              {a.status === "aceito"
                ? `aceito em ${data(a.aceitoEm)}`
                : a.enviadoEm
                  ? `enviado em ${data(a.enviadoEm)}`
                  : `criado em ${data(a.criadoEm)}`}
            </span>
          </header>
          {editando === a.id ? (
            <EditorAcordo
              comModelos={comModelos}
              perfilId={perfilId}
              acordoId={a.id}
              linhas={a.linhas}
              condicoes={a.condicoes}
              aoFechar={() => {
                setEditando(null);
                router.refresh();
              }}
            />
          ) : (
            <>
              <TabelaAcordo acordo={a} />
              <div className={estilos.botoes}>
                {a.status === "rascunho" ? (
                  <>
                    <button
                      type="button"
                      className="botao botao-primario"
                      disabled={pendente}
                      onClick={() => executar(() => enviarParaAceite(a.id))}
                    >
                      Enviar para aceite
                    </button>
                    <button type="button" className="botao" disabled={pendente} onClick={() => setEditando(a.id)}>
                      Editar
                    </button>
                    <button
                      type="button"
                      className={estilos.link}
                      disabled={pendente}
                      onClick={() => executar(() => apagarRascunho(a.id), "Apagar este rascunho?")}
                    >
                      Apagar rascunho
                    </button>
                  </>
                ) : null}
                {a.status === "enviado" ? (
                  <>
                    <button
                      type="button"
                      className="botao"
                      disabled={pendente}
                      onClick={() => executar(() => recolherAcordo(a.id))}
                    >
                      Voltar a rascunho
                    </button>
                    <button
                      type="button"
                      className={estilos.link}
                      disabled={pendente}
                      onClick={() =>
                        executar(() => cancelarAcordo(a.id), "Cancelar este envio? A pessoa não poderá mais aceitar esta versão.")
                      }
                    >
                      Cancelar envio
                    </button>
                  </>
                ) : null}
                {a.status === "aceito" ? (
                  <button
                    type="button"
                    className={estilos.link}
                    disabled={pendente}
                    onClick={() =>
                      executar(
                        () => cancelarAcordo(a.id),
                        "Encerrar este acordo? Volta a valer o padrão do Termo. Combine antes com a pessoa: o Termo prevê aviso de 30 dias para mudar a Matriz.",
                      )
                    }
                  >
                    Encerrar acordo
                  </button>
                ) : null}
              </div>
            </>
          )}
        </article>
      ))}

      {editando === "novo" ? (
        <article className={estilos.acordo}>
          <header className={estilos.topo}>
            <strong>{vigente ? `Nova versão (substitui a versão ${vigente.versao} quando aceita)` : "Novo acordo"}</strong>
          </header>
          <EditorAcordo
            comModelos={comModelos}
            perfilId={perfilId}
            acordoId={null}
            linhas={vigente?.linhas ?? []}
            condicoes={vigente?.condicoes ?? ""}
            aoFechar={() => {
              setEditando(null);
              router.refresh();
            }}
          />
        </article>
      ) : !temRascunho ? (
        <button type="button" className="botao" onClick={() => setEditando("novo")}>
          {vigente ? "Criar nova versão" : "Registrar acordo"}
        </button>
      ) : null}

      {estado ? (
        <p className={estado.ok ? estilos.ok : estilos.erro} role="status">
          {estado.ok ? estado.mensagem : estado.erro}
        </p>
      ) : null}
    </div>
  );
}

export function TabelaAcordo({ acordo }: { acordo: Pick<Acordo, "linhas" | "condicoes"> }) {
  return (
    <>
      {acordo.linhas.length ? (
        <div className={estilos.rolagem}>
          <table className={estilos.tabela}>
            <thead>
              <tr>
                <th>Serviço ou negócio</th>
                <th>%</th>
                <th>Base</th>
                <th>Observação</th>
              </tr>
            </thead>
            <tbody>
              {acordo.linhas.map((l, i) => (
                <tr key={i}>
                  <td>{l.servico}</td>
                  <td>{formatarPercentual(l.percentual)}</td>
                  <td>{l.base}</td>
                  <td>{l.observacao || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {acordo.condicoes ? <p className={estilos.condicoes}>{acordo.condicoes}</p> : null}
    </>
  );
}
