"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  consultarTarefasMercado,
  encerrarTarefaMercado,
  pedirIAMercado,
  type TarefaMercado,
} from "@/app/(area)/empreendimentos/[id]/mercado/acoes";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import {
  MAX_ANEXOS,
  MAX_EXTERNOS,
  TIPOLOGIAS_MERCADO,
  externoVazio,
  novoId,
  type Anexo,
  type EstudoExterno,
  type EstudoMercado,
} from "@/lib/mercado/estudo";
import type { BuscaConcorrentes, LeituraEstudo } from "@/lib/mercado/ia-pesquisa";
import { trazerConcorrentes, trazerLeitura } from "@/lib/mercado/ia-aplicar";
import e from "@/components/viabilidade/viabilidade.module.css";
import m from "./mercado.module.css";
import { TextoCampo } from "./campos-mercado";

const BUCKET = "mercado";
const TAMANHO_MAX = 20 * 1024 * 1024;
const TIPOS: Record<string, { ext: string; tipo: Anexo["tipo"] }> = {
  "application/pdf": { ext: "pdf", tipo: "pdf" },
  "image/jpeg": { ext: "jpg", tipo: "imagem" },
  "image/png": { ext: "png", tipo: "imagem" },
  "image/webp": { ext: "webp", tipo: "imagem" },
};

/** Envia o arquivo para a pasta do estudo (o RLS confere quem pode). Devolve o anexo ou a mensagem de erro. */
async function enviarArquivo(estudoId: string, arquivo: File, soPdf = false): Promise<Anexo | string> {
  const t = TIPOS[arquivo.type];
  if (!t || (soPdf && t.tipo !== "pdf"))
    return `"${arquivo.name}" precisa ser ${soPdf ? "PDF" : "PDF ou imagem (JPG, PNG, WebP)"}.`;
  if (arquivo.size > TAMANHO_MAX) return `"${arquivo.name}" passa de 20 MB.`;
  const id = novoId();
  const caminho = `${estudoId}/${id}.${t.ext}`;
  const { error } = await criarClienteNavegador().storage.from(BUCKET).upload(caminho, arquivo, { contentType: arquivo.type });
  if (error) return `Não conseguimos enviar "${arquivo.name}". Tente de novo.`;
  return { id, caminho, nome: arquivo.name.slice(0, 160), tipo: t.tipo };
}

async function abrirArquivo(caminho: string) {
  const janela = window.open("", "_blank");
  const { data } = await criarClienteNavegador().storage.from(BUCKET).createSignedUrl(caminho, 600);
  if (data?.signedUrl && janela) janela.location.href = data.signedUrl;
  else janela?.close();
}

const apagarArquivo = (caminho: string) => criarClienteNavegador().storage.from(BUCKET).remove([caminho]);

// ---------- anexos do ponto de partida (imagens, projeto, descrição) ----------

export function AnexosPartida({
  estudoId,
  anexos,
  aoMudar,
  desab,
}: {
  estudoId: string;
  anexos: Anexo[];
  aoMudar: (f: (a: Anexo[]) => Anexo[]) => void;
  desab: boolean;
}) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(lista: FileList | null) {
    if (!lista?.length) return;
    setErro(null);
    setEnviando(true);
    const novos: Anexo[] = [];
    for (const arquivo of Array.from(lista).slice(0, Math.max(0, MAX_ANEXOS - anexos.length))) {
      const r = await enviarArquivo(estudoId, arquivo);
      if (typeof r === "string") setErro(r);
      else novos.push(r);
    }
    setEnviando(false);
    if (novos.length) aoMudar((a) => [...a, ...novos].slice(0, MAX_ANEXOS));
  }

  return (
    <div className={e.secao}>
      <h3>Imagens, projeto ou apresentação (opcional)</h3>
      <p className={e.nota}>Fachada, plantas, estudo de massa, referências. Ajudam a IA a procurar concorrentes parecidos.</p>
      {anexos.length ? (
        <ul className={m.anexos}>
          {anexos.map((a) => (
            <li key={a.id}>
              <button type="button" className={m.link} onClick={() => abrirArquivo(a.caminho)}>
                {a.nome || "Arquivo"}
              </button>
              <small>{a.tipo === "pdf" ? "PDF" : "imagem"}</small>
              {!desab ? (
                <button
                  type="button"
                  className="botao"
                  onClick={() => {
                    if (!window.confirm(`Remover "${a.nome}"?`)) return;
                    void apagarArquivo(a.caminho);
                    aoMudar((lista) => lista.filter((x) => x.id !== a.id));
                  }}
                >
                  Remover
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {!desab && anexos.length < MAX_ANEXOS ? (
        <label className="botao">
          {enviando ? "Enviando…" : "+ Anexar arquivos"}
          <input
            type="file"
            hidden
            multiple
            accept="application/pdf,image/jpeg,image/png,image/webp"
            disabled={enviando}
            onChange={(ev) => {
              void enviar(ev.currentTarget.files);
              ev.currentTarget.value = "";
            }}
          />
        </label>
      ) : null}
      {erro ? <p className={m.erro}>{erro}</p> : null}
    </div>
  );
}

// ---------- tarefas da IA (segundo plano) ----------

/** Acompanha as tarefas da IA do estudo; consulta a cada 5 s enquanto alguma está rodando. */
export function useTarefasIA(estudoId: string) {
  const [tarefas, setTarefas] = useState<TarefaMercado[]>([]);
  const vivo = useRef(true);
  const recarregar = useCallback(async () => {
    const t = await consultarTarefasMercado(estudoId);
    if (vivo.current) setTarefas(t);
  }, [estudoId]);

  useEffect(() => {
    vivo.current = true;
    void recarregar();
    return () => {
      vivo.current = false;
    };
  }, [recarregar]);

  const rodando = tarefas.some((t) => t.status === "rodando");
  useEffect(() => {
    if (!rodando) return;
    const id = window.setInterval(() => void recarregar(), 5000);
    return () => window.clearInterval(id);
  }, [rodando, recarregar]);

  const encerrar = useCallback(
    async (tarefaId: string) => {
      setTarefas((ts) => ts.filter((t) => t.id !== tarefaId));
      await encerrarTarefaMercado(estudoId, tarefaId);
    },
    [estudoId],
  );

  return { tarefas, recarregar, encerrar };
}

export type TarefasIA = ReturnType<typeof useTarefasIA>;

/** Pede uma tarefa à IA com o estudo como está na tela. */
export async function pedirIA(
  estudoId: string,
  tipo: TarefaMercado["tipo"],
  alvo: string | null,
  estudo: EstudoMercado,
  tarefas: TarefasIA,
): Promise<string | null> {
  const r = await pedirIAMercado(estudoId, tipo, alvo, estudo);
  await tarefas.recarregar();
  return r.ok ? null : r.erro;
}

const ehLeitura = (x: unknown): x is LeituraEstudo => typeof x === "object" && x !== null && "conclusao" in x;
const ehBusca = (x: unknown): x is BuscaConcorrentes =>
  typeof x === "object" && x !== null && Array.isArray((x as BuscaConcorrentes).concorrentes);

/** Avisos e resultados da IA ainda não trazidos para o estudo. */
export function PainelTarefas({
  estudo,
  tarefas,
  desab,
  aoTrazer,
  hoje,
}: {
  estudo: EstudoMercado;
  tarefas: TarefasIA;
  desab: boolean;
  aoTrazer: (f: (s: EstudoMercado) => EstudoMercado) => void;
  hoje: string;
}) {
  if (!tarefas.tarefas.length) return null;
  const nomeExterno = (alvo: string | null) => {
    const x = estudo.externos.find((y) => y.id === alvo);
    return x ? x.anexo?.nome || x.fonte || "estudo contratado" : null;
  };
  return (
    <div className={m.tarefas}>
      {tarefas.tarefas.map((t) => {
        const titulo =
          t.tipo === "ler_estudo"
            ? `Leitura do estudo contratado (${nomeExterno(t.alvo) ?? "removido"})`
            : t.tipo === "analisar_mercado"
              ? "Análise de mercado da IA"
              : "Busca de concorrentes na internet";
        // A análise pronta é trazida sozinha por quem edita; quem só lê vê quando ela for trazida.
        if (t.tipo === "analisar_mercado" && t.status === "pronta")
          return desab ? (
            <div key={t.id} className={m.tarefa}>
              <b>{titulo}: pronta.</b> Ela aparece em Análise da IA quando quem edita o estudo abrir esta página.
            </div>
          ) : null;
        if (t.status === "rodando")
          return (
            <div key={t.id} className={m.tarefa}>
              <b>{titulo}:</b> a IA está trabalhando. {t.tipo === "ler_estudo" ? "Leva 1 a 3 minutos." : "Leva de 2 a 5 minutos."}{" "}
              Pode continuar preenchendo; o resultado aparece aqui.
            </div>
          );
        if (t.status === "falhou")
          return (
            <div key={t.id} className={`${m.tarefa} ${m.tarefaFalhou}`}>
              <b>{titulo}:</b> {t.erro ?? "a IA falhou. Tente de novo ou faça à mão; nada trava."}{" "}
              <button type="button" className="botao" onClick={() => void tarefas.encerrar(t.id)}>
                Ok
              </button>
            </div>
          );
        if (t.tipo === "ler_estudo" && ehLeitura(t.resultado)) {
          const leitura = t.resultado;
          const alvoExiste = estudo.externos.some((x) => x.id === t.alvo);
          return (
            <div key={t.id} className={m.tarefa}>
              <b>{titulo}: pronta.</b> A IA transcreveu o que o estudo traz. Ao trazer, os campos ficam marcados &quot;lido pela
              IA&quot;: confira com o PDF antes de marcar &quot;Conferi&quot;.
              <div className={m.acoes}>
                {!desab && alvoExiste ? (
                  <button
                    type="button"
                    className="botao botao-primario"
                    onClick={() => {
                      aoTrazer((s) => trazerLeitura(s, t.alvo as string, leitura));
                      void tarefas.encerrar(t.id);
                    }}
                  >
                    Trazer a leitura
                  </button>
                ) : null}
                <button type="button" className="botao" onClick={() => void tarefas.encerrar(t.id)}>
                  Descartar
                </button>
              </div>
            </div>
          );
        }
        if (t.tipo === "buscar_concorrentes" && ehBusca(t.resultado)) {
          const busca = t.resultado;
          return (
            <div key={t.id} className={m.tarefa}>
              <b>{titulo}: pronta.</b>{" "}
              {busca.concorrentes.length
                ? `A IA achou ${busca.concorrentes.length} concorrente(s), cada um com o link de onde veio. Eles entram marcados "a conferir" e só contam no cálculo depois que você conferir.`
                : "A IA não achou concorrentes com fonte confiável. Pesquise à mão (plantões, corretores, portais)."}
              {busca.observacoes ? <p className={m.obsIA}>{busca.observacoes}</p> : null}
              {busca.concorrentes.length ? (
                <ul className={m.listaIA}>
                  {busca.concorrentes.map((c, i) => (
                    <li key={i}>
                      {c.nome}
                      {c.tipologia ? ` · ${TIPOLOGIAS_MERCADO[c.tipologia]}` : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className={m.acoes}>
                {!desab && busca.concorrentes.length ? (
                  <button
                    type="button"
                    className="botao botao-primario"
                    onClick={() => {
                      aoTrazer((s) => trazerConcorrentes(s, busca, hoje));
                      void tarefas.encerrar(t.id);
                    }}
                  >
                    Trazer para o estudo
                  </button>
                ) : null}
                <button type="button" className="botao" onClick={() => void tarefas.encerrar(t.id)}>
                  {busca.concorrentes.length ? "Descartar" : "Ok"}
                </button>
              </div>
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}

// ---------- estudos contratados (Prospecta e similares) ----------

export function EstudosContratados({
  estudoId,
  externos,
  aoMudar,
  desab,
  aoPedirLeitura,
  lendo,
  iaDisponivel,
}: {
  estudoId: string;
  externos: EstudoExterno[];
  aoMudar: (f: (x: EstudoExterno[]) => EstudoExterno[]) => void;
  desab: boolean;
  aoPedirLeitura: (externoId: string) => void;
  lendo: (externoId: string) => boolean;
  iaDisponivel: boolean;
}) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const muda = (id: string, f: (x: EstudoExterno) => EstudoExterno) => aoMudar((l) => l.map((x) => (x.id === id ? f(x) : x)));

  async function enviar(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    setEnviando(true);
    const r = await enviarArquivo(estudoId, arquivo, true);
    setEnviando(false);
    if (typeof r === "string") setErro(r);
    else aoMudar((l) => [...l, externoVazio(r)].slice(0, MAX_EXTERNOS));
  }

  return (
    <div className={e.secao}>
      <h3>Estudo de mercado contratado</h3>
      <p className={e.nota}>
        Se você contratou um estudo (Prospecta ou outra empresa), anexe o PDF. A IA lê e preenche o que ele traz: perfil da
        região, demanda e a conclusão. Você confere com o documento. O que o estudo não responde (preço por m², ritmo de vendas
        dos concorrentes), a nossa metodologia completa nas telas seguintes.
      </p>
      {externos.map((x) => (
        <div key={x.id} className={m.externo}>
          <div className={m.externoTopo}>
            {x.anexo ? (
              <button type="button" className={m.link} onClick={() => abrirArquivo(x.anexo!.caminho)}>
                {x.anexo.nome || "Estudo contratado"}
              </button>
            ) : (
              <b>Estudo contratado</b>
            )}
            {x.lidoPorIA ? (
              <span className={x.conferido ? m.seloOk : m.seloIA}>
                {x.conferido ? "Lido pela IA · conferido" : "Lido pela IA · a conferir"}
              </span>
            ) : null}
          </div>
          <div className={e.grade}>
            <TextoCampo
              rotulo="Quem fez"
              valor={x.fonte}
              max={200}
              aoMudar={(v) => muda(x.id, (y) => ({ ...y, fonte: v }))}
              desab={desab}
            />
            <TextoCampo
              rotulo="Mês do estudo"
              tipo="month"
              valor={x.data}
              aoMudar={(v) => muda(x.id, (y) => ({ ...y, data: v }))}
              desab={desab}
            />
            <TextoCampo
              rotulo="Produto que o estudo indica"
              valor={x.produtoIndicado}
              max={300}
              aoMudar={(v) => muda(x.id, (y) => ({ ...y, produtoIndicado: v }))}
              desab={desab}
              dica='Ex.: "Standard de 2 quartos, 55 a 65 m²".'
            />
            <TextoCampo
              rotulo="Perfil da região (população, renda)"
              linhas={3}
              max={4000}
              valor={x.sociodemografico}
              aoMudar={(v) => muda(x.id, (y) => ({ ...y, sociodemografico: v }))}
              desab={desab}
            />
            <TextoCampo
              rotulo="Demanda"
              linhas={3}
              max={4000}
              valor={x.demanda}
              aoMudar={(v) => muda(x.id, (y) => ({ ...y, demanda: v }))}
              desab={desab}
            />
            <TextoCampo
              rotulo="Conclusão do estudo"
              linhas={3}
              max={4000}
              valor={x.conclusao}
              aoMudar={(v) => muda(x.id, (y) => ({ ...y, conclusao: v }))}
              desab={desab}
            />
          </div>
          <div className={m.acoes}>
            <label className={m.conferi}>
              <input
                type="checkbox"
                checked={x.conferido}
                disabled={desab}
                onChange={(ev) => {
                  const v = ev.currentTarget.checked;
                  muda(x.id, (y) => ({ ...y, conferido: v }));
                }}
              />
              Conferi com o documento
            </label>
            {!desab && x.anexo && iaDisponivel ? (
              <button type="button" className="botao" disabled={lendo(x.id)} onClick={() => aoPedirLeitura(x.id)}>
                {lendo(x.id) ? "A IA está lendo…" : x.lidoPorIA ? "Ler de novo com a IA" : "Ler com a IA"}
              </button>
            ) : null}
            {!desab ? (
              <button
                type="button"
                className="botao"
                onClick={() => {
                  if (!window.confirm("Tirar este estudo contratado (e o arquivo) do estudo?")) return;
                  if (x.anexo) void apagarArquivo(x.anexo.caminho);
                  aoMudar((l) => l.filter((y) => y.id !== x.id));
                }}
              >
                Remover
              </button>
            ) : null}
          </div>
        </div>
      ))}
      {!desab && externos.length < MAX_EXTERNOS ? (
        <label className="botao">
          {enviando ? "Enviando…" : "+ Anexar estudo contratado (PDF)"}
          <input
            type="file"
            hidden
            accept="application/pdf"
            disabled={enviando}
            onChange={(ev) => {
              void enviar(ev.currentTarget.files?.[0]);
              ev.currentTarget.value = "";
            }}
          />
        </label>
      ) : null}
      {erro ? <p className={m.erro}>{erro}</p> : null}
    </div>
  );
}
