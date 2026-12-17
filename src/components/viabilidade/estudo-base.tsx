"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { apagarEstudo, duplicarEstudo, salvarEstudo, travarEstudo } from "@/app/(area)/empreendimentos/[id]/viabilidade/acoes";
import { CLASSE_SELO } from "./selos";
import e from "./viabilidade.module.css";

export type Salvamento = { pendente: boolean; salvando: boolean; erro: string | null; salvoEm: string | null };

/** Salvamento automático, em fila (um de cada vez, sempre a versão mais nova). Travado não salva. */
export function useSalvamento<T>(
  estudoId: string,
  S: T,
  inicial: T,
  travado: boolean,
  salvar: (id: string, dados: T) => Promise<{ ok: true; salvoEm: string } | { ok: false; erro: string }> = salvarEstudo,
): Salvamento {
  const [salvo, setSalvo] = useState<{ dados: T; em: string | null }>({ dados: inicial, em: null });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pendente = !travado && S !== salvo.dados;
  const ultimo = useRef(S);
  const fila = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    ultimo.current = S;
    if (travado || S === salvo.dados) return;
    const timer = setTimeout(() => {
      fila.current = fila.current.then(async () => {
        if (ultimo.current !== S) return; // uma mudança mais nova já agendou outro salvamento
        setSalvando(true);
        const res = await salvar(estudoId, S).catch(() => ({
          ok: false as const,
          erro: "Sem conexão. Vamos tentar de novo na próxima alteração.",
        }));
        setSalvando(false);
        if (res.ok) {
          setSalvo({ dados: S, em: res.salvoEm });
          setErro(null);
        } else setErro(res.erro);
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [S, estudoId, travado, salvo.dados, salvar]);

  useEffect(() => {
    const aviso = (ev: BeforeUnloadEvent) => {
      if (pendente || salvando) ev.preventDefault();
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [pendente, salvando]);

  return { pendente, salvando, erro, salvoEm: salvo.em };
}

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Topo do estudo: volta ao empreendimento, nome, situação do salvamento, Duplicar, Apagar e (admin) Travar. */
export function CabecalhoEstudo({
  estudoId,
  empreendimentoId,
  empreendimentoNome,
  tipoRotulo,
  titulo,
  travado,
  travadoEm,
  ehAdmin,
  salvamento,
  textoTravado,
  leitura = false,
}: {
  estudoId: string;
  empreendimentoId: string;
  empreendimentoNome: string;
  tipoRotulo: string;
  titulo: string;
  travado: boolean;
  travadoEm: string | null;
  ehAdmin: boolean;
  salvamento: Salvamento;
  textoTravado: string;
  /** Só leitura (participante que não é o dono): sem Duplicar e sem Apagar. */
  leitura?: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const { pendente, salvando, erro, salvoEm } = salvamento;

  const acao = (fn: () => Promise<{ ok: boolean; erro?: string }>, depois?: () => void, confirmar?: string) => {
    if (confirmar && !window.confirm(confirmar)) return;
    setMsg(null);
    iniciar(async () => {
      const res = await fn();
      if (!res.ok) setMsg(res.erro ?? "Não deu certo. Tente de novo.");
      else depois?.();
    });
  };

  return (
    <>
      <Link href={`/empreendimentos/${empreendimentoId}`} className={e.botaoTexto} style={{ fontSize: 14 }}>
        ← {empreendimentoNome}
      </Link>
      <div className={e.topo}>
        <div>
          <div className={e.marca}>Estudo de viabilidade · {tipoRotulo}</div>
          <h1 className={e.titulo}>{titulo || "Estudo sem nome"}</h1>
        </div>
        <div className={e.acoesTopo}>
          {!travado ? (
            erro ? (
              <span className={e.salvoErro} role="status">
                {erro}
              </span>
            ) : (
              <span className={e.salvo} role="status">
                {pendente || salvando ? "Salvando…" : salvoEm ? `Salvo às ${hora(salvoEm)}` : "Salvo"}
              </span>
            )
          ) : null}
          {!leitura ? (
            <button
              type="button"
              className="botao"
              disabled={ocupado || pendente || salvando}
              onClick={() => {
                setMsg(null);
                iniciar(async () => {
                  const res = await duplicarEstudo(estudoId);
                  if (res.ok) router.push(`/empreendimentos/${res.empreendimentoId}/viabilidade/${res.id}`);
                  else setMsg(res.erro);
                });
              }}
            >
              Duplicar
            </button>
          ) : null}
          {!travado ? (
            <button
              type="button"
              className="botao"
              disabled={ocupado}
              onClick={() =>
                acao(
                  () => apagarEstudo(estudoId),
                  () => router.push(`/empreendimentos/${empreendimentoId}`),
                  "Apagar este estudo? Não dá para desfazer.",
                )
              }
            >
              Apagar
            </button>
          ) : null}
          {ehAdmin ? (
            <button
              type="button"
              className="botao botao-primario"
              disabled={ocupado || pendente || salvando}
              onClick={() =>
                acao(
                  () => travarEstudo(estudoId, !travado),
                  () => router.refresh(),
                  travado
                    ? "Destravar o estudo? Quem participa volta a poder editar."
                    : "Travar o estudo? Os números ficam congelados para consulta.",
                )
              }
            >
              {travado ? "Destravar" : "Travar estudo"}
            </button>
          ) : null}
        </div>
      </div>
      {msg ? (
        <p className={e.salvoErro} role="alert">
          {msg}
        </p>
      ) : null}
      {leitura ? (
        <div className={e.aviso}>
          <b>Só leitura.</b> Quem altera este estudo é o dono do empreendimento. Você pode testar os cenários e deixar comentários
          na página do empreendimento.
        </div>
      ) : travado ? (
        <div className={e.aviso}>
          <b>
            Estudo travado
            {travadoEm ? ` em ${new Date(travadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : ""}.
          </b>{" "}
          {textoTravado}
        </div>
      ) : null}
    </>
  );
}

/** Faixa preta fixa embaixo com os indicadores do cenário em análise. */
export function BarraIndicadores({
  itens,
  selo,
  botao,
}: {
  itens: readonly (readonly [string, string, boolean])[];
  selo: { c: keyof typeof CLASSE_SELO; h: string };
  botao: { rotulo: string; aoClicar: () => void };
}) {
  return (
    <div className={e.barra}>
      <div className={e.barraDentro}>
        {itens.map(([rot, v, neg]) => (
          <div key={rot} className={e.indicador}>
            <span>{rot}</span>
            <b className={neg ? e.negativo : undefined}>{v}</b>
          </div>
        ))}
        <span className={e.espaco} />
        <span className={CLASSE_SELO[selo.c]}>{selo.h}</span>
        <button type="button" className="botao botao-primario" onClick={botao.aoClicar}>
          {botao.rotulo}
        </button>
      </div>
    </div>
  );
}
