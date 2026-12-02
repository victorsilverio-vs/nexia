"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { concluirPendencia, delegarPendencia, type Resultado } from "@/app/(area)/mesa/acoes";
import estilos from "./pendencias.module.css";

export type PendenciaVista = {
  id: string;
  tipo: "dossie_enviado" | "solicitacao" | "planejamento";
  titulo: string;
  detalhes: Record<string, unknown>;
  status: "aberta" | "resolvida" | "recusada";
  criadaEm: string;
  resposta: string | null;
  membro: { id: string; nome: string } | null;
  empreendimento: { id: string; nome: string } | null;
  atribuidaA: { id: string; nome: string } | null;
};

const ROTULO_TIPO = { dossie_enviado: "Dossiê enviado", solicitacao: "Solicitação", planejamento: "Planejamento" };
const PAPEL = { titular: "titular", socio: "sócio", parceiro_projeto: "parceiro de projeto" } as Record<string, string>;

function Detalhes({ d }: { d: Record<string, unknown> }) {
  if (d.tipo === "incluir_participante") {
    return (
      <ul className={estilos.detalhes}>
        <li>Pessoa: {String(d.nome)}{d.email ? ` (${String(d.email)})` : ""}</li>
        <li>Papel: {PAPEL[String(d.papel)] ?? String(d.papel)}{d.percentual != null ? ` · ${String(d.percentual)}%` : ""}</li>
        {d.observacao ? <li>Observação: {String(d.observacao)}</li> : null}
      </ul>
    );
  }
  if (d.tipo === "alteracao") return <p className={estilos.pedido}>{String(d.pedido)}</p>;
  return null;
}

export function CartaoPendencia({
  p,
  equipe,
  podeDelegar,
}: {
  p: PendenciaVista;
  equipe: { id: string; nome: string }[];
  podeDelegar: boolean;
}) {
  const [resposta, setResposta] = useState(p.resposta ?? "");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const executar = (acao: () => Promise<Resultado>) => iniciar(async () => setResultado(await acao()));
  const data = new Date(p.criadaEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

  return (
    <article className={`${estilos.cartao} ${p.status !== "aberta" ? estilos.concluida : ""}`}>
      <header className={estilos.topo}>
        <span className={estilos.tipo}>{ROTULO_TIPO[p.tipo]}</span>
        <span className={estilos.data}>{data}</span>
      </header>
      <h3>{p.titulo}</h3>
      <p className={estilos.links}>
        {p.membro ? <Link href={`/equipe/membros/${p.membro.id}`}>{p.membro.nome || "Membro"}</Link> : null}
        {p.empreendimento ? (
          <>
            {" · "}
            <Link href={`/empreendimentos/${p.empreendimento.id}`}>{p.empreendimento.nome}</Link>
          </>
        ) : null}
        {p.atribuidaA ? <> · delegada a {p.atribuidaA.nome}</> : null}
        {podeDelegar && p.tipo === "dossie_enviado" && p.membro ? (
          <>
            {" · "}
            <Link href={`/mesa/planejamentos/${p.membro.id}`}>Abrir planejamento</Link>
          </>
        ) : null}
      </p>
      <Detalhes d={p.detalhes} />

      {p.status === "aberta" ? (
        <div className={estilos.acoes}>
          <label className={estilos.resposta}>
            Resposta ao membro (opcional)
            <textarea rows={2} value={resposta} maxLength={2000} onChange={(e) => setResposta(e.target.value)} />
          </label>
          <div className={estilos.botoes}>
            <button type="button" className="botao botao-primario" disabled={pendente} onClick={() => executar(() => concluirPendencia(p.id, "resolvida", resposta))}>
              Resolver
            </button>
            <button type="button" className="botao" disabled={pendente} onClick={() => executar(() => concluirPendencia(p.id, "recusada", resposta))}>
              Recusar
            </button>
            {podeDelegar ? (
              <select
                aria-label="Delegar"
                className={estilos.delegar}
                value={p.atribuidaA?.id ?? ""}
                disabled={pendente}
                onChange={(e) => executar(() => delegarPendencia(p.id, e.target.value || null))}
              >
                <option value="">Comigo (não delegada)</option>
                {equipe.map((m) => (
                  <option key={m.id} value={m.id}>
                    Delegar a {m.nome}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>
      ) : (
        <p className={estilos.status}>
          {p.status === "resolvida" ? "Resolvida" : "Recusada"}
          {p.resposta ? `: ${p.resposta}` : ""}{" "}
          <button type="button" className={estilos.link} disabled={pendente} onClick={() => executar(() => concluirPendencia(p.id, "aberta", p.resposta ?? ""))}>
            Reabrir
          </button>
        </p>
      )}
      {resultado ? <p className={resultado.ok ? estilos.ok : estilos.erro}>{resultado.ok ? resultado.mensagem : resultado.erro}</p> : null}
    </article>
  );
}
