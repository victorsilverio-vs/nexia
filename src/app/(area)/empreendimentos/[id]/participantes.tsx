"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BuscaPessoa } from "@/components/busca-pessoa/busca-pessoa";
import type { OpcaoPessoa } from "@/lib/negocios/busca";
import type { Resultado } from "../acoes";
import {
  apagarComentario,
  cancelarConvite,
  comentar,
  convidarParticipante,
  definirDono,
  removerDoEmpreendimento,
  responderConvite,
} from "../participantes-acoes";
import estilos from "../empreendimentos.module.css";

function Mensagem({ r }: { r: Resultado | null }) {
  if (!r) return null;
  return (
    <p className={r.ok ? estilos.ok : estilos.erro} role="status">
      {r.ok ? r.mensagem : r.erro}
    </p>
  );
}

/** Dono (ou equipe): busca por nome, empresa ou especialidade e convida. */
export function ConvidarParticipante({ empreendimentoId, candidatos }: { empreendimentoId: string; candidatos: OpcaoPessoa[] }) {
  const [r, setR] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const [chave, setChave] = useState(0);
  return (
    <form
      className={estilos.formulario}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        iniciar(async () => {
          const res = await convidarParticipante(
            empreendimentoId,
            String(fd.get("convidado") ?? ""),
            String(fd.get("papel") ?? ""),
            String(fd.get("mensagem") ?? ""),
          );
          setR(res);
          if (res.ok) setChave((k) => k + 1);
        });
      }}
    >
      <div className={estilos.duas} key={chave}>
        <label>
          Quem
          <BuscaPessoa name="convidado" modo="id" required opcoes={candidatos} placeholder="Nome, empresa ou especialidade" />
        </label>
        <label>
          Papel
          <select name="papel" defaultValue="socio">
            <option value="socio">Sócio</option>
            <option value="parceiro_projeto">Parceiro de projeto</option>
            <option value="titular">Titular</option>
          </select>
        </label>
      </div>
      <label>
        Mensagem (opcional)
        <textarea name="mensagem" rows={2} maxLength={500} key={`m${chave}`} />
      </label>
      <p className={estilos.ajuda}>
        A pessoa recebe um e-mail e aceita ou recusa na plataforma. Quem entra vê os estudos deste empreendimento e comenta; não
        vê o seu dossiê nem os seus outros empreendimentos, e não altera os estudos.
      </p>
      <button type="submit" className="botao botao-primario" disabled={pendente}>
        {pendente ? "Enviando..." : "Enviar convite"}
      </button>
      <Mensagem r={r} />
    </form>
  );
}

export function BotaoCancelarConvite({ empreendimentoId, conviteId }: { empreendimentoId: string; conviteId: string }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={estilos.link}
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await cancelarConvite(empreendimentoId, conviteId);
            setErro(r.ok ? null : r.erro);
          })
        }
      >
        Cancelar convite
      </button>
      {erro ? <span className={estilos.erro}>{erro}</span> : null}
    </>
  );
}

/** Remover alguém (dono/equipe) ou sair (a própria pessoa). */
export function BotaoRemoverParticipante({
  empreendimentoId,
  membroId,
  nome,
  sair,
}: {
  empreendimentoId: string;
  membroId: string;
  nome: string;
  sair?: boolean;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={estilos.link}
        disabled={pendente}
        onClick={() => {
          if (!window.confirm(sair ? "Sair deste empreendimento? Você deixa de ver os estudos." : `Remover ${nome}?`)) return;
          iniciar(async () => {
            const r = await removerDoEmpreendimento(empreendimentoId, membroId);
            setErro(r.ok ? null : r.erro);
            if (r.ok && sair) router.push("/empreendimentos");
          });
        }}
      >
        {sair ? "Sair" : "Remover"}
      </button>
      {erro ? <span className={estilos.erro}>{erro}</span> : null}
    </>
  );
}

export function TrocarDono({
  empreendimentoId,
  participantes,
  atual,
}: {
  empreendimentoId: string;
  participantes: { id: string; nome: string }[];
  atual: string | null;
}) {
  const [r, setR] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <form
      className={estilos.formulario}
      onSubmit={(e) => {
        e.preventDefault();
        const id = String(new FormData(e.currentTarget).get("dono") ?? "");
        iniciar(async () => setR(await definirDono(empreendimentoId, id)));
      }}
    >
      <label>
        Quem altera os estudos (dono)
        <select name="dono" defaultValue={atual ?? ""} required>
          <option value="" disabled>
            Escolha
          </option>
          {participantes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="botao" disabled={pendente}>
        Salvar dono
      </button>
      <Mensagem r={r} />
    </form>
  );
}

export type Comentario = { id: string; autor: string; texto: string; criado_em: string; meu: boolean };

export function Comentarios({
  empreendimentoId,
  comentarios,
  ehAdmin,
}: {
  empreendimentoId: string;
  comentarios: Comentario[];
  ehAdmin: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <>
      {comentarios.length ? (
        <ul className={estilos.comentarios}>
          {comentarios.map((c) => (
            <li key={c.id}>
              <small>
                <strong>{c.autor}</strong> ·{" "}
                {new Date(c.criado_em).toLocaleString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </small>
              <p>{c.texto}</p>
              {c.meu || ehAdmin ? (
                <button
                  type="button"
                  className={estilos.link}
                  disabled={pendente}
                  onClick={() => {
                    if (!window.confirm("Apagar este comentário?")) return;
                    iniciar(async () => {
                      const r = await apagarComentario(empreendimentoId, c.id);
                      setErro(r.ok ? null : r.erro);
                    });
                  }}
                >
                  Apagar
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className={estilos.ajuda}>Nenhum comentário ainda.</p>
      )}
      <form
        className={estilos.formulario}
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            const r = await comentar(empreendimentoId, texto);
            setErro(r.ok ? null : r.erro);
            if (r.ok) setTexto("");
          });
        }}
      >
        <label>
          Comentário
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={2000} required />
        </label>
        <button type="submit" className="botao" disabled={pendente || !texto.trim()}>
          {pendente ? "Enviando..." : "Comentar"}
        </button>
        {erro ? <p className={estilos.erro}>{erro}</p> : null}
      </form>
    </>
  );
}

export type ConvitePendente = {
  id: string;
  empreendimento_id: string;
  empreendimento: string;
  convidado_por: string;
  mensagem: string | null;
};

/** No Início: convites esperando resposta. */
export function ConvitesEmpreendimento({ convites }: { convites: ConvitePendente[] }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [msg, setMsg] = useState<Resultado | null>(null);
  return (
    <section className="cartao" id="convites" style={{ marginBottom: 16 }}>
      <h2>{convites.length === 1 ? "Convite para um empreendimento" : `${convites.length} convites para empreendimentos`}</h2>
      <ul className={estilos.convites}>
        {convites.map((c) => (
          <li key={c.id}>
            <p>
              <strong>{c.convidado_por}</strong> convidou você para <strong>{c.empreendimento}</strong>.
            </p>
            {c.mensagem ? <p className={estilos.ajuda}>“{c.mensagem}”</p> : null}
            <div className={estilos.acoesLinha}>
              <button
                type="button"
                className="botao botao-primario"
                disabled={pendente}
                onClick={() =>
                  iniciar(async () => {
                    const r = await responderConvite(c.id, true);
                    setMsg(r);
                    if (r.ok) router.push(`/empreendimentos/${c.empreendimento_id}`);
                  })
                }
              >
                Aceitar
              </button>
              <button
                type="button"
                className="botao"
                disabled={pendente}
                onClick={() => iniciar(async () => setMsg(await responderConvite(c.id, false)))}
              >
                Recusar
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className={estilos.ajuda}>
        Quem participa vê os estudos do empreendimento e comenta. Quem altera os estudos é quem criou o empreendimento.
      </p>
      <Mensagem r={msg} />
    </section>
  );
}
