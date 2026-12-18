"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { registrarIndicadoPor, removerIndicadoPor } from "@/lib/indicacoes/acoes";
import type { DadosIndicacao } from "./servidor";

const SITUACAO = {
  contando: "vigente: conta para o desconto",
  sem_pagamento_em_dia: "ainda não conta (sem pagamento em dia ou parceiro não publicado)",
  aguardando_pagamento: "abriu o link e ainda não pagou",
} as const;

const data = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** Seção "Indicação" da ficha (membro ou parceiro): quem indicou a pessoa, para o desconto por indicação. */
export function PainelIndicacao({ perfilId, dados }: { perfilId: string; dados: DadosIndicacao }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [escolha, setEscolha] = useState("");
  const rodar = (f: () => Promise<{ ok: boolean; erro?: string }>) => {
    setErro(null);
    iniciar(async () => {
      const r = await f();
      if (!r.ok) setErro(r.erro ?? "Erro.");
      else setEscolha("");
      router.refresh();
    });
  };
  const { indicadoPor, indicados, candidatos } = dados;

  return (
    <div>
      {indicadoPor ? (
        <p>
          Indicado por <strong>{indicadoPor.nome}</strong>
          {indicadoPor.papel === "parceiro" ? " (parceiro)" : ""} ·{" "}
          {indicadoPor.origem === "link" ? "pelo link pessoal" : "registrado pela equipe"} em {data(indicadoPor.em)}.{" "}
          <button type="button" className="botao" disabled={pendente} onClick={() => rodar(() => removerIndicadoPor(perfilId))}>
            Remover
          </button>
        </p>
      ) : (
        <p>Ninguém registrado como quem indicou.</p>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label htmlFor={`indicador-${perfilId}`}>{indicadoPor ? "Trocar por" : "Indicado por"}</label>
        <select id={`indicador-${perfilId}`} value={escolha} onChange={(e) => setEscolha(e.target.value)} disabled={pendente}>
          <option value="">Escolha um membro ou parceiro</option>
          {candidatos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
              {p.papel === "parceiro" ? " (parceiro)" : ""}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="botao botao-primario"
          disabled={pendente || !escolha}
          onClick={() => rodar(() => registrarIndicadoPor(perfilId, escolha))}
        >
          Registrar
        </button>
      </div>
      {erro ? <p style={{ color: "var(--erro)", margin: "6px 0 0" }}>{erro}</p> : null}
      <p style={{ color: "var(--cinza-700)", fontSize: "0.9rem" }}>
        Quem indicou ganha 10% na mensalidade enquanto esta pessoa paga; esta pessoa ganha 20% nas 3 mensalidades seguintes.
      </p>

      <h3 style={{ marginTop: 20 }}>Indicados ({indicados.length})</h3>
      {indicados.length ? (
        <ul style={{ paddingLeft: 18 }}>
          {indicados.map((i, n) => (
            <li key={i.perfilId ?? `p${n}`}>
              <strong>{i.nome}</strong>
              {i.papel === "parceiro" ? " (parceiro)" : ""} · {i.desde ? data(i.desde) : ""} ·{" "}
              {i.origem === "link" ? "pelo link pessoal" : "registrado pela equipe"} · {SITUACAO[i.situacao]}
            </li>
          ))}
        </ul>
      ) : (
        <p>Ninguém entrou pela indicação desta pessoa ainda.</p>
      )}
    </div>
  );
}
