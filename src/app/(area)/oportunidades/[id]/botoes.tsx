"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  BUCKET_OPORTUNIDADES,
  MAX_ANEXOS,
  TIPOS_ANEXO,
  caminhoAnexo,
  problemaNoAnexo,
  type Anexo,
} from "@/lib/oportunidades/regras";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import {
  decidirOportunidade,
  demonstrarInteresse,
  renovarOuEncerrar,
  responderInteresse,
  salvarAnexos,
  type ResultadoOp,
} from "../acoes";
import o from "../oportunidades.module.css";

function Mensagem({ r }: { r: ResultadoOp | null }) {
  if (!r) return null;
  return (
    <p role="status" className={r.ok ? o.ok : o.erro}>
      {r.ok ? r.mensagem : r.erro}
    </p>
  );
}

function useAcao() {
  const [r, setR] = useState<ResultadoOp | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();
  const executar = (acao: () => Promise<ResultadoOp>) =>
    iniciar(async () => {
      const x = await acao();
      setR(x);
      if (x.ok) router.refresh();
    });
  return { r, pendente, executar };
}

export function TenhoInteresse({ id }: { id: string }) {
  const [aberto, setAberto] = useState(false);
  const [msg, setMsg] = useState("");
  const { r, pendente, executar } = useAcao();
  if (r?.ok) return <Mensagem r={r} />;
  if (!aberto)
    return (
      <button type="button" className="botao botao-primario" onClick={() => setAberto(true)}>
        Tenho interesse
      </button>
    );
  return (
    <form
      className={o.formulario}
      onSubmit={(e) => {
        e.preventDefault();
        executar(() => demonstrarInteresse(id, msg));
      }}
    >
      <label>
        Mensagem para quem oferece
        <textarea
          rows={3}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          maxLength={1000}
          placeholder="Quem você é, o que já fez e por que esta oportunidade interessa."
        />
      </label>
      <Mensagem r={r} />
      <div className={o.acoes}>
        <button type="submit" className="botao botao-primario" disabled={pendente}>
          Enviar interesse
        </button>
        <button type="button" className="botao" onClick={() => setAberto(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function ResponderInteresse({ id }: { id: string }) {
  const { r, pendente, executar } = useAcao();
  return (
    <>
      <div className={o.acoes}>
        <button
          type="button"
          className="botao botao-primario"
          disabled={pendente}
          onClick={() => executar(() => responderInteresse(id, true))}
        >
          Aceitar e trocar contatos
        </button>
        <button type="button" className="botao" disabled={pendente} onClick={() => executar(() => responderInteresse(id, false))}>
          Recusar
        </button>
      </div>
      <Mensagem r={r} />
    </>
  );
}

export function RenovarEncerrar({ id, publicada }: { id: string; publicada: boolean }) {
  const { r, pendente, executar } = useAcao();
  return (
    <>
      <div className={o.acoes}>
        {publicada ? (
          <button
            type="button"
            className="botao"
            disabled={pendente}
            onClick={() => executar(() => renovarOuEncerrar(id, "renovar"))}
          >
            Renovar por mais 90 dias
          </button>
        ) : null}
        <button
          type="button"
          className="botao"
          disabled={pendente}
          onClick={() => {
            if (window.confirm("Encerrar esta oportunidade? Ela sai da vitrine e libera uma vaga."))
              executar(() => renovarOuEncerrar(id, "encerrar"));
          }}
        >
          Encerrar
        </button>
      </div>
      <Mensagem r={r} />
    </>
  );
}

export function DecisaoAdmin({ id, fase }: { id: string; fase: string }) {
  const [nota, setNota] = useState("");
  const { r, pendente, executar } = useAcao();
  const analisando = fase === "em_analise" || fase === "pedido_ajuste";
  return (
    <div className={o.formulario}>
      <label>
        Nota para o autor {analisando ? "(obrigatória para pedir ajuste ou recusar)" : "(opcional)"}
        <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} />
      </label>
      <div className={o.acoes}>
        {analisando ? (
          <>
            <button
              type="button"
              className="botao botao-primario"
              disabled={pendente}
              onClick={() => executar(() => decidirOportunidade(id, "aprovar", nota))}
            >
              Aprovar
            </button>
            <button
              type="button"
              className="botao"
              disabled={pendente}
              onClick={() => executar(() => decidirOportunidade(id, "ajuste", nota))}
            >
              Pedir ajuste
            </button>
            <button
              type="button"
              className="botao"
              disabled={pendente}
              onClick={() => executar(() => decidirOportunidade(id, "recusar", nota))}
            >
              Recusar
            </button>
          </>
        ) : null}
        {fase === "preferencia_vs" ? (
          <button
            type="button"
            className="botao"
            disabled={pendente}
            onClick={() => executar(() => decidirOportunidade(id, "abrir_agora", nota))}
          >
            Abrir para todos agora
          </button>
        ) : null}
        {fase === "preferencia_vs" || fase === "na_vitrine" ? (
          <button
            type="button"
            className="botao"
            disabled={pendente}
            onClick={() => {
              if (window.confirm("Encerrar esta oportunidade? O autor recebe um e-mail."))
                executar(() => decidirOportunidade(id, "encerrar", nota));
            }}
          >
            Encerrar
          </button>
        ) : null}
      </div>
      <Mensagem r={r} />
    </div>
  );
}

const ROTULO_ANEXO = { matricula: "Matrícula", foto: "Foto", outro: "Outro documento" } as const;

/** O autor anexa matrícula, fotos e documentos enquanto a oportunidade está em análise. */
export function Anexos({
  id,
  anexos,
  links,
  editavel,
}: {
  id: string;
  anexos: Anexo[];
  links: Record<string, string>;
  editavel: boolean;
}) {
  const [tipo, setTipo] = useState<Anexo["tipo"]>("matricula");
  const [enviando, setEnviando] = useState(false);
  const { r, pendente, executar } = useAcao();
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    const problema = problemaNoAnexo(arquivo);
    if (problema) return setErro(problema);
    if (anexos.length >= MAX_ANEXOS) return setErro(`No máximo ${MAX_ANEXOS} anexos.`);
    setEnviando(true);
    const caminho = caminhoAnexo(id, arquivo.type, crypto.randomUUID());
    const { error } = await criarClienteNavegador()
      .storage.from(BUCKET_OPORTUNIDADES)
      .upload(caminho, arquivo, { contentType: arquivo.type });
    setEnviando(false);
    if (error) return setErro("Não conseguimos enviar o arquivo. Tente de novo.");
    executar(() => salvarAnexos(id, [...anexos, { caminho, nome: arquivo.name, tipo }]));
  }

  return (
    <div className={o.formulario}>
      {anexos.length ? (
        <ul>
          {anexos.map((a) => (
            <li key={a.caminho}>
              {ROTULO_ANEXO[a.tipo]}:{" "}
              {links[a.caminho] ? (
                <a href={links[a.caminho]} target="_blank" rel="noreferrer">
                  {a.nome || "arquivo"}
                </a>
              ) : (
                a.nome
              )}
              {editavel ? (
                <>
                  {" "}
                  <button
                    type="button"
                    className="botao"
                    disabled={pendente}
                    onClick={() =>
                      executar(() =>
                        salvarAnexos(
                          id,
                          anexos.filter((x) => x.caminho !== a.caminho),
                        ),
                      )
                    }
                  >
                    Tirar
                  </button>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className={o.detalhe}>Nenhum anexo.</p>
      )}
      {editavel ? (
        <div className={o.acoes}>
          <select value={tipo} onChange={(e) => setTipo(e.target.value as Anexo["tipo"])}>
            {Object.entries(ROTULO_ANEXO).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <label className="botao">
            {enviando || pendente ? "Enviando…" : "Anexar arquivo"}
            <input
              type="file"
              hidden
              accept={Object.keys(TIPOS_ANEXO).join(",")}
              disabled={enviando || pendente}
              onChange={(e) => {
                void enviar(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      ) : null}
      {erro ? <p className={o.erro}>{erro}</p> : null}
      <Mensagem r={r} />
    </div>
  );
}
