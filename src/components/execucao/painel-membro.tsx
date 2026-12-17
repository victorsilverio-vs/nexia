"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  anexarLink,
  apagarNota,
  criarNota,
  marcarItem,
  registrarArquivo,
  removerEvidencia,
  type Resultado,
} from "@/app/(area)/planejamento/acoes";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import {
  ROTULO_NOTA,
  ROTULO_STATUS,
  TIPOS_NOTA,
  aceitaEvidencia,
  dataCurta,
  podeConcluir,
  podeDesfazer,
  progresso,
} from "@/lib/execucao/regras";
import type { ItemExecucao } from "@/lib/execucao/servidor";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import estilos from "./execucao.module.css";

const TAMANHO_MAX = 20 * 1024 * 1024;
const TIPOS_ARQUIVO = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
];

function nomeSeguro(nome: string): string {
  const base = nome.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return (
    base
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .slice(-80) || "arquivo"
  );
}

type Props = { membroId: string; itens: ItemExecucao[] };

/** Execução do plano de ação pelo membro: concluir, evidências e notas. O texto do plano não é editável. */
export function PainelExecucaoMembro({ membroId, itens }: Props) {
  const p = progresso(itens.map((i) => i.status));
  const etapas = [...new Set(itens.map((i) => i.etapa))].sort((a, b) => a - b);

  return (
    <section className={estilos.naoImprimir} aria-labelledby="titulo-execucao">
      <h2 id="titulo-execucao">Execução do plano de ação</h2>
      <div className={estilos.progresso}>
        <div className={estilos.barra} aria-hidden="true">
          <span style={{ width: `${p.pct}%` }} />
        </div>
        <p className={estilos.legenda}>
          {p.confirmados} de {p.total} itens confirmados
          {p.aguardando ? ` · ${p.aguardando} aguardando a equipe` : ""}
          {p.devolvidos ? ` · ${p.devolvidos} devolvido${p.devolvidos > 1 ? "s" : ""} para ajuste` : ""}
        </p>
        <p className={estilos.legenda}>
          Terminou uma ação? Anexe o comprovante (arquivo ou link) e clique em <strong>Concluí</strong>. A equipe NEXIA confere e
          confirma. Ficou com dúvida ou precisa de algo? Deixe uma nota no item: dúvidas e necessidades entram na pauta do Board.
        </p>
      </div>
      {etapas.map((etapa) => (
        <div key={etapa}>
          <h3 className={estilos.etapa}>
            {etapa}. {ETAPAS[etapa - 1]}
          </h3>
          <div className={estilos.lista}>
            {itens
              .filter((i) => i.etapa === etapa)
              .map((i) => (
                <CartaoItem key={i.id} item={i} membroId={membroId} />
              ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function CartaoItem({ item, membroId }: { item: ItemExecucao; membroId: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<"evidencia" | "nota" | null>(null);

  function executar(acao: () => Promise<Resultado>, depois?: () => void) {
    setErro(null);
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) setErro(r.erro);
      else {
        depois?.();
        router.refresh();
      }
    });
  }

  const editavel = aceitaEvidencia(item.status);

  return (
    <article className={`${estilos.item} ${estilos[item.status]}`}>
      <div className={estilos.cabeca}>
        <p className={estilos.acao}>{item.acao}</p>
        <span className={`${estilos.selo} ${estilos[item.status]}`}>{ROTULO_STATUS[item.status]}</span>
      </div>
      <p className={estilos.meta}>
        {[
          item.responsavel && `Responsável: ${item.responsavel}`,
          item.concluidoEm && `Concluído em ${dataCurta(item.concluidoEm)}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {item.comentario && (item.status === "devolvido" || item.status === "confirmado") ? (
        <p className={estilos.comentario}>
          <strong>{item.status === "devolvido" ? "O que ajustar: " : "Comentário da equipe: "}</strong>
          {item.comentario}
        </p>
      ) : null}

      {item.evidencias.length ? (
        <div className={estilos.bloco}>
          <h4>Evidências</h4>
          <ul className={estilos.evidencias}>
            {item.evidencias.map((e) => (
              <li key={e.id}>
                {e.href ? (
                  <a href={e.href} target="_blank" rel="noreferrer noopener">
                    {e.nome}
                  </a>
                ) : (
                  <span>{e.nome}</span>
                )}
                {editavel ? (
                  <button
                    type="button"
                    className={estilos.link}
                    disabled={pendente}
                    onClick={() => {
                      if (window.confirm(`Remover "${e.nome}"?`)) executar(() => removerEvidencia(e.id));
                    }}
                  >
                    Remover
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {item.notas.length ? (
        <div className={estilos.bloco}>
          <h4>Notas</h4>
          <ul className={estilos.notas}>
            {item.notas.map((n) => (
              <li key={n.id}>
                <span className={estilos.tipoNota}>{ROTULO_NOTA[n.tipo]}</span>
                <span className={estilos.textoNota}>{n.texto}</span>
                {n.resposta ? (
                  <p className={estilos.respostaNota}>
                    <strong>Resposta: </strong>
                    {n.resposta}
                  </p>
                ) : n.discutidaEm ? (
                  <p className={estilos.respostaNota}>Discutida no Board em {dataCurta(n.discutidaEm)}.</p>
                ) : (
                  <>
                    {" "}
                    <button
                      type="button"
                      className={estilos.link}
                      disabled={pendente}
                      onClick={() => {
                        if (window.confirm("Apagar esta nota?")) executar(() => apagarNota(n.id));
                      }}
                    >
                      Apagar
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={estilos.botoes}>
        {podeConcluir(item.status) ? (
          <button
            type="button"
            className="botao botao-primario"
            disabled={pendente}
            onClick={() => executar(() => marcarItem(item.id, true))}
          >
            {item.status === "devolvido" ? "Ajustei, concluí de novo" : "Concluí"}
          </button>
        ) : null}
        {podeDesfazer(item.status) ? (
          <button
            type="button"
            className={estilos.link}
            disabled={pendente}
            onClick={() => executar(() => marcarItem(item.id, false))}
          >
            Desfazer &quot;concluí&quot;
          </button>
        ) : null}
        {editavel ? (
          <button
            type="button"
            className={estilos.link}
            disabled={pendente}
            onClick={() => setAberto(aberto === "evidencia" ? null : "evidencia")}
          >
            Anexar evidência
          </button>
        ) : null}
        <button
          type="button"
          className={estilos.link}
          disabled={pendente}
          onClick={() => setAberto(aberto === "nota" ? null : "nota")}
        >
          Deixar nota
        </button>
      </div>

      {aberto === "evidencia" ? (
        <FormEvidencia
          itemId={item.id}
          membroId={membroId}
          pendente={pendente}
          aoErro={setErro}
          executar={executar}
          fechar={() => setAberto(null)}
        />
      ) : null}
      {aberto === "nota" ? (
        <FormNota itemId={item.id} pendente={pendente} executar={executar} fechar={() => setAberto(null)} />
      ) : null}

      {erro ? (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </article>
  );
}

type Executar = (acao: () => Promise<Resultado>, depois?: () => void) => void;

function FormEvidencia(props: {
  itemId: string;
  membroId: string;
  pendente: boolean;
  aoErro: (e: string | null) => void;
  executar: Executar;
  fechar: () => void;
}) {
  const [url, setUrl] = useState("");
  const [nome, setNome] = useState("");
  const [enviando, setEnviando] = useState(false);
  const ocupado = props.pendente || enviando;

  async function enviarArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    props.aoErro(null);
    if (!TIPOS_ARQUIVO.includes(arquivo.type))
      return props.aoErro("Envie imagem, PDF, Word, Excel ou PowerPoint. Para outros, use um link.");
    if (arquivo.size > TAMANHO_MAX) return props.aoErro("O arquivo passa de 20 MB. Use um link (Drive, Dropbox).");
    setEnviando(true);
    const caminho = `${props.membroId}/${props.itemId}/${crypto.randomUUID()}-${nomeSeguro(arquivo.name)}`;
    const { error } = await criarClienteNavegador()
      .storage.from("evidencias")
      .upload(caminho, arquivo, { contentType: arquivo.type });
    setEnviando(false);
    if (error) return props.aoErro("Não conseguimos enviar o arquivo. Tente de novo.");
    props.executar(() => registrarArquivo(props.itemId, caminho, arquivo.name, arquivo.size), props.fechar);
  }

  return (
    <div className={estilos.form}>
      <label className="botao" style={{ alignSelf: "flex-start" }}>
        {enviando ? "Enviando…" : "Enviar arquivo"}
        <input
          type="file"
          className="visualmente-oculto"
          accept={TIPOS_ARQUIVO.join(",")}
          disabled={ocupado}
          onChange={(e) => {
            void enviarArquivo(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      <p className={estilos.legenda}>ou cole um link (Google Drive, Dropbox, site):</p>
      <label>
        Link
        <input
          type="url"
          inputMode="url"
          value={url}
          maxLength={1000}
          placeholder="https://"
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      <label>
        Descrição (opcional)
        <input
          type="text"
          value={nome}
          maxLength={200}
          placeholder="Ex.: Planilha dos terrenos visitados"
          onChange={(e) => setNome(e.target.value)}
        />
      </label>
      <div className={estilos.linhaForm}>
        <button
          type="button"
          className="botao"
          disabled={ocupado || !url.trim()}
          onClick={() => props.executar(() => anexarLink(props.itemId, url, nome), props.fechar)}
        >
          Salvar link
        </button>
        <button type="button" className={estilos.link} onClick={props.fechar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

function FormNota(props: { itemId: string; pendente: boolean; executar: Executar; fechar: () => void }) {
  const [tipo, setTipo] = useState<(typeof TIPOS_NOTA)[number]>("duvida");
  const [texto, setTexto] = useState("");
  return (
    <div className={estilos.form}>
      <label>
        Tipo
        <select value={tipo} onChange={(e) => setTipo(e.target.value as (typeof TIPOS_NOTA)[number])}>
          {TIPOS_NOTA.map((t) => (
            <option key={t} value={t}>
              {ROTULO_NOTA[t]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nota
        <textarea rows={3} value={texto} maxLength={3000} onChange={(e) => setTexto(e.target.value)} />
      </label>
      <p className={estilos.legenda}>Dúvidas e necessidades vão para a pauta do próximo Board NEXIA.</p>
      <div className={estilos.linhaForm}>
        <button
          type="button"
          className="botao"
          disabled={props.pendente || texto.trim().length < 2}
          onClick={() => props.executar(() => criarNota(props.itemId, tipo, texto), props.fechar)}
        >
          Salvar nota
        </button>
        <button type="button" className={estilos.link} onClick={props.fechar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
