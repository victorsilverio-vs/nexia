"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { concluirPendencia, delegarPendencia, type Resultado } from "@/app/(area)/mesa/acoes";
import estilos from "./pendencias.module.css";

export type PendenciaVista = {
  id: string;
  tipo: "dossie_enviado" | "solicitacao" | "planejamento" | "estudo_mercado";
  titulo: string;
  detalhes: Record<string, unknown>;
  status: "aberta" | "resolvida" | "recusada";
  criadaEm: string;
  resposta: string | null;
  membro: { id: string; nome: string } | null;
  empreendimento: { id: string; nome: string } | null;
  atribuidaA: { id: string; nome: string } | null;
};

const ROTULO_TIPO = {
  dossie_enviado: "Dossiê enviado",
  solicitacao: "Solicitação",
  planejamento: "Planejamento",
  estudo_mercado: "Estudo de mercado",
};
const PAPEL = { titular: "titular", socio: "sócio", parceiro_projeto: "parceiro de projeto" } as Record<string, string>;

function Detalhes({ d }: { d: Record<string, unknown> }) {
  if (d.tipo === "incluir_participante") {
    return (
      <ul className={estilos.detalhes}>
        <li>
          Pessoa: {String(d.nome)}
          {d.email ? ` (${String(d.email)})` : ""}
        </li>
        <li>
          Papel: {PAPEL[String(d.papel)] ?? String(d.papel)}
          {d.percentual != null ? ` · ${String(d.percentual)}%` : ""}
        </li>
        {d.observacao ? <li>Observação: {String(d.observacao)}</li> : null}
      </ul>
    );
  }
  if (d.tipo === "alteracao") return <p className={estilos.pedido}>{String(d.pedido)}</p>;
  if (d.tipo === "cancelamento") return <DetalhesCancelamento d={d} />;
  return null;
}

const VOLTARIA: Record<string, string> = { sim: "Sim", talvez: "Talvez", nao: "Não" };
const HORARIO: Record<string, string> = { manha: "de manhã", tarde: "à tarde", noite: "à noite" };

function DetalhesCancelamento({ d }: { d: Record<string, unknown> }) {
  const motivos = Array.isArray(d.motivos) ? (d.motivos as string[]) : [];
  const adesao =
    typeof d.adesao_em === "string" ? new Date(d.adesao_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null;
  return (
    <>
      <ul className={estilos.detalhes}>
        <li>Motivos: {motivos.join("; ")}</li>
        {d.detalhes ? <li>Mais detalhes: {String(d.detalhes)}</li> : null}
        {d.ficaria ? <li>O que faria ficar: {String(d.ficaria)}</li> : null}
        {d.voltaria ? <li>Voltaria no futuro: {VOLTARIA[String(d.voltaria)] ?? "—"}</li> : null}
        {d.horario ? <li>Melhor horário: {HORARIO[String(d.horario)] ?? "—"}</li> : null}
        <li>Adesão: {adesao ?? "conferir no Asaas"}</li>
      </ul>
      {d.arrependimento ? <p className={estilos.pedido}>Dentro dos 7 dias de arrependimento: a devolução é integral.</p> : null}
      <details className={estilos.pedido}>
        <summary>Como proceder</summary>
        <ol>
          <li>
            Converse com a pessoa pelo WhatsApp. Ouça o motivo e, se fizer sentido, ofereça uma saída (pausa, ajuste, ajuda).
          </li>
          <li>Se ela ficar: clique em Recusar e escreva que ela decidiu continuar.</li>
          <li>
            Se ela mantiver: cancele a assinatura no Asaas (para parar as cobranças seguintes) e, se for o caso, faça a devolução.
          </li>
          <li>Depois, clique em Resolver e escreva o que foi combinado. A pessoa vê essa resposta na plataforma.</li>
        </ol>
        <p>O pedido vale a partir da data acima, mesmo que a conversa demore. Não segure o cancelamento de quem decidiu sair.</p>
      </details>
    </>
  );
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
  // Estudo de mercado: a decisão (aprovar ou devolver) é na tela do estudo, que fecha esta pendência sozinha.
  const idMercado = typeof p.detalhes.estudo_mercado_id === "string" ? p.detalhes.estudo_mercado_id : null;
  const mercado =
    p.tipo === "estudo_mercado" && p.empreendimento && idMercado && /^[0-9a-f-]{36}$/i.test(idMercado)
      ? `/empreendimentos/${p.empreendimento.id}/mercado/${idMercado}`
      : null;
  const data = new Date(p.criadaEm).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });

  return (
    <article className={`${estilos.cartao} ${p.status !== "aberta" ? estilos.concluida : ""}`}>
      <header className={estilos.topo}>
        <span className={estilos.tipo}>
          {p.detalhes.tipo === "cancelamento"
            ? "Cancelamento"
            : p.detalhes.tipo === "oportunidade"
              ? "Oportunidade"
              : ROTULO_TIPO[p.tipo]}
        </span>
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
        {mercado ? (
          <>
            {" · "}
            <Link href={mercado}>Abrir estudo de mercado</Link>
          </>
        ) : null}
        {typeof p.detalhes.oportunidade_id === "string" && /^[0-9a-f-]{36}$/i.test(p.detalhes.oportunidade_id) ? (
          <>
            {" · "}
            <Link href={`/oportunidades/${p.detalhes.oportunidade_id}`}>Abrir oportunidade</Link>
          </>
        ) : null}
        {typeof p.detalhes.negocio_id === "string" && /^[0-9a-f-]{36}$/i.test(p.detalhes.negocio_id) ? (
          <>
            {" · "}
            <Link href={`/negocios/${p.detalhes.negocio_id}`}>Abrir negócio</Link>
          </>
        ) : null}
        {podeDelegar && p.tipo === "dossie_enviado" && p.membro ? (
          <>
            {" · "}
            <Link href={`/mesa/planejamentos/${p.membro.id}`}>Abrir planejamento</Link>
          </>
        ) : null}
      </p>
      <Detalhes d={p.detalhes} />

      {p.status === "aberta" && p.tipo === "estudo_mercado" ? (
        <p className={estilos.pedido}>Revise o estudo e decida na tela dele: aprovar ou devolver com parecer.</p>
      ) : p.status === "aberta" ? (
        <div className={estilos.acoes}>
          <label className={estilos.resposta}>
            Resposta ao membro (opcional)
            <textarea rows={2} value={resposta} maxLength={2000} onChange={(e) => setResposta(e.target.value)} />
          </label>
          <div className={estilos.botoes}>
            <button
              type="button"
              className="botao botao-primario"
              disabled={pendente}
              onClick={() => executar(() => concluirPendencia(p.id, "resolvida", resposta))}
            >
              Resolver
            </button>
            <button
              type="button"
              className="botao"
              disabled={pendente}
              onClick={() => executar(() => concluirPendencia(p.id, "recusada", resposta))}
            >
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
          {p.tipo === "estudo_mercado"
            ? p.status === "resolvida"
              ? "Aprovado / encerrado"
              : "Devolvido"
            : p.status === "resolvida"
              ? "Resolvida"
              : "Recusada"}
          {p.resposta ? `: ${p.resposta}` : ""}{" "}
          {p.tipo !== "estudo_mercado" ? (
            <button
              type="button"
              className={estilos.link}
              disabled={pendente}
              onClick={() => executar(() => concluirPendencia(p.id, "aberta", p.resposta ?? ""))}
            >
              Reabrir
            </button>
          ) : null}
        </p>
      )}
      {resultado ? (
        <p className={resultado.ok ? estilos.ok : estilos.erro}>{resultado.ok ? resultado.mensagem : resultado.erro}</p>
      ) : null}
    </article>
  );
}
