"use client";

import {
  BASES,
  NIVEIS,
  VEREDITOS,
  conclusaoDaAnalise,
  tratada,
  type Afinacao,
  type Analise,
  type LeituraTipologia,
} from "@/lib/mercado/analise";
import { MAX_PRODUTOS, TIPOLOGIAS_MERCADO, novoId, type EstudoMercado } from "@/lib/mercado/estudo";
import { brl, num, pc } from "@/lib/viabilidade/formato";
import e from "@/components/viabilidade/viabilidade.module.css";
import m from "./mercado.module.css";

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });

const faixa = (min: number | null, max: number | null, f: (v: number) => string) =>
  min !== null && max !== null && Math.round(min) !== Math.round(max)
    ? `${f(min)} a ${f(max)}`
    : min !== null
      ? f(min)
      : max !== null
        ? f(max)
        : "—";

const nivel = (n: LeituraTipologia["oferta"]) => (n ? NIVEIS[n] : "—");

function Selo({ base, confianca }: { base: LeituraTipologia["base"]; confianca?: LeituraTipologia["confianca"] }) {
  return (
    <span className={base === "estimativa" ? m.seloEstimativa : m.seloPesquisa}>
      {BASES[base]}
      {confianca ? ` · confiança ${NIVEIS[confianca].toLowerCase()}` : ""}
    </span>
  );
}

/**
 * Tela "Análise da IA": a IA pesquisa e responde tudo, marcando o que é estimativa. O membro afina
 * respondendo às perguntas e pede de novo. Daqui o membro leva a recomendação para a conclusão.
 */
export function TelaAnalise({
  S,
  muda,
  desab,
  iaDisponivel,
  rodando,
  pedir,
  irParaConclusao,
}: {
  S: EstudoMercado;
  muda: (f: (s: EstudoMercado) => EstudoMercado) => void;
  desab: boolean;
  iaDisponivel: boolean;
  rodando: boolean;
  pedir: () => void;
  irParaConclusao: () => void;
}) {
  const a = S.analise;
  const semCidade = !S.regiao.cidade.trim();
  const respondidasNovas = S.afinacao.filter(tratada).length - (a?.respostasUsadas ?? 0);
  const mudaPergunta = (id: string, f: (q: Afinacao) => Afinacao) =>
    muda((s) => ({ ...s, afinacao: s.afinacao.map((q) => (q.id === id ? f(q) : q)) }));

  const botaoPedir =
    !desab && iaDisponivel ? (
      <div className={m.acoes}>
        <button type="button" className="botao botao-primario" disabled={rodando || semCidade} onClick={pedir}>
          {rodando ? "A IA está pesquisando…" : a ? "Refazer a análise com as respostas" : "Pedir a análise da IA"}
        </button>
        {semCidade ? <span className={e.dica}>Informe a cidade no ponto de partida.</span> : null}
        {a && !rodando && respondidasNovas > 0 ? (
          <span className={e.dica}>{respondidasNovas} resposta(s) nova(s) ainda não usada(s) pela IA.</span>
        ) : null}
      </div>
    ) : null;

  return (
    <>
      <h2>Análise da IA</h2>
      <p className={e.lead}>
        A IA pesquisa a região na internet e responde o que o estudo precisa: que produto tem procura, a que preço, quanto vende e
        quem compra. Onde não acha dado, ela estima pelo que sabe de cidades e produtos parecidos e avisa que é estimativa. Depois
        ela faz perguntas para afinar: responda o que souber, ou marque &quot;não sei&quot;, e peça de novo.
      </p>
      {!iaDisponivel ? (
        <p className={e.nota}>A análise automática não está disponível agora. Siga pelas outras telas; nada trava.</p>
      ) : null}
      {rodando ? (
        <p className={m.tarefa}>
          A IA está pesquisando. Leva de 2 a 5 minutos; pode continuar preenchendo, o resultado aparece aqui.
        </p>
      ) : null}
      {!a ? (
        <>
          <p className={m.vazio}>
            Nenhuma análise ainda. Quanto mais você contar no ponto de partida (produto, preço que pensa cobrar, o que ouviu de
            corretores, concorrentes que conhece), mais afinada ela vem.
          </p>
          {botaoPedir}
        </>
      ) : (
        <>
          <p className={e.nota}>
            Análise de {dataHora(a.geradaEm)}
            {a.respostasUsadas ? `, com ${a.respostasUsadas} resposta(s) sua(s)` : ""}. Os números da IA são ponto de partida:
            confira o que puder. Eles só vão para a viabilidade depois que você os levar para a conclusão e o Victor aprovar.
          </p>
          {a.resumo ? (
            <div className={e.secao}>
              <h3>O que o mercado diz</h3>
              <p className={m.textoIA}>{a.resumo}</p>
              {a.demanda ? <p className={m.textoIA}>{a.demanda}</p> : null}
            </div>
          ) : null}

          {a.mercado.length ? (
            <div className={e.secao}>
              <h3>O que a região paga e procura</h3>
              <div className={e.rolagem}>
                <table className={`${e.tabela} ${m.tabelaIA}`}>
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th>R$/m²</th>
                      <th>Mais provável</th>
                      <th>Área</th>
                      <th>Unidade</th>
                      <th>Vende por mês</th>
                      <th>Procura</th>
                      <th>Oferta</th>
                      <th>Base</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.mercado.map((x) => (
                      <tr key={x.tipologia}>
                        <td>{TIPOLOGIAS_MERCADO[x.tipologia]}</td>
                        <td>{faixa(x.precoM2Min, x.precoM2Max, (v) => brl(v))}</td>
                        <td>{x.precoM2Provavel ? brl(x.precoM2Provavel) : "—"}</td>
                        <td>{faixa(x.areaMin, x.areaMax, (v) => `${num(v, 0)} m²`)}</td>
                        <td>{faixa(x.ticketMin, x.ticketMax, (v) => brl(v))}</td>
                        <td>{x.vendasMes ? `${num(x.vendasMes, 1)} un.` : "—"}</td>
                        <td>{nivel(x.demanda)}</td>
                        <td>{nivel(x.oferta)}</td>
                        <td>
                          <Selo base={x.base} confianca={x.confianca} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className={m.comentariosIA}>
                {a.mercado
                  .filter((x) => x.comentario)
                  .map((x) => (
                    <li key={x.tipologia}>
                      <b>{TIPOLOGIAS_MERCADO[x.tipologia]}:</b> {x.comentario}
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}

          {a.seuProduto.length ? (
            <div className={e.secao}>
              <h3>Seu produto diante do mercado</h3>
              <ul className={m.confrontos}>
                {a.seuProduto.map((c, i) => (
                  <li
                    key={i}
                    className={
                      c.veredito === "sustenta" ? m.confrontoOk : c.veredito === "sem_preco" ? undefined : m.confrontoAlerta
                    }
                  >
                    <b>{c.produto}</b>
                    <span>
                      {VEREDITOS[c.veredito]}
                      {c.precoPensadoM2 ? `: você pensou em ${brl(c.precoPensadoM2)}/m²` : ""}
                      {c.faixaMin !== null || c.faixaMax !== null
                        ? `; a região paga ${faixa(c.faixaMin, c.faixaMax, (v) => brl(v))}/m²`
                        : ""}
                      .
                    </span>
                    {c.comentario ? <p>{c.comentario}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {a.alternativas.length ? (
            <div className={e.secao}>
              <h3>Produtos para considerar</h3>
              <ul className={m.confrontos}>
                {a.alternativas.map((x, i) => (
                  <li key={i}>
                    <b>{x.produto}</b>
                    {x.porque ? <p>{x.porque}</p> : null}
                    {x.sugestao ? <p className={e.dica}>{x.sugestao}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {a.recomendacao ? <Recomendacao a={a} S={S} muda={muda} desab={desab} irParaConclusao={irParaConclusao} /> : null}

          {a.fontes.length ? (
            <details className={e.secao}>
              <summary>Fontes consultadas ({a.fontes.length})</summary>
              <ul className={m.fontes}>
                {a.fontes.map((f) => (
                  <li key={f}>
                    <a href={f} target="_blank" rel="noopener noreferrer nofollow">
                      {f.replace(/^https?:\/\/(www\.)?/, "").slice(0, 90)}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}

      {S.afinacao.length ? (
        <div className={e.secao}>
          <h3>Perguntas para afinar</h3>
          <p className={e.nota}>
            Responda o que souber, do seu jeito. Se não souber, marque &quot;não sei&quot;: a IA segue com a estimativa dela. Nada
            aqui impede o estudo de seguir.
          </p>
          <ol className={m.perguntas}>
            {S.afinacao.map((q) => (
              <li key={q.id} className={tratada(q) ? m.respondida : undefined}>
                <b>{q.pergunta}</b>
                {q.porque ? <p className={e.dica}>{q.porque}</p> : null}
                <textarea
                  className={m.texto}
                  rows={2}
                  maxLength={2000}
                  value={q.resposta}
                  disabled={desab || q.naoSei}
                  aria-label={q.pergunta}
                  onChange={(ev) => {
                    const v = ev.currentTarget.value;
                    mudaPergunta(q.id, (x) => ({ ...x, resposta: v }));
                  }}
                />
                <label className={m.conferi}>
                  <input
                    type="checkbox"
                    checked={q.naoSei}
                    disabled={desab}
                    onChange={(ev) => {
                      const v = ev.currentTarget.checked;
                      mudaPergunta(q.id, (x) => ({ ...x, naoSei: v }));
                    }}
                  />
                  Não sei
                </label>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      {a ? botaoPedir : null}
    </>
  );
}

function Recomendacao({
  a,
  S,
  muda,
  desab,
  irParaConclusao,
}: {
  a: Analise;
  S: EstudoMercado;
  muda: (f: (s: EstudoMercado) => EstudoMercado) => void;
  desab: boolean;
  irParaConclusao: () => void;
}) {
  const r = a.recomendacao!;
  const c = conclusaoDaAnalise(a);
  const pg = r.pagamento;
  const partes = (
    [
      ["entrada", pg.entrada],
      ["mensais", pg.mensais],
      ["reforços", pg.reforcos],
      ["chaves", pg.chaves],
      ["pós-chaves", pg.pos],
    ] as const
  ).filter(([, v]) => v);
  const levar = () => {
    const temAlgo = S.conclusao.produtos.length > 0 || S.conclusao.texto.trim() !== "";
    if (temAlgo && !window.confirm("Trocar o que está na conclusão pela recomendação da IA? Você poderá ajustar depois.")) return;
    muda((s) => ({
      ...s,
      conclusao: {
        ...s.conclusao,
        produtos: c.produto ? [{ id: novoId(), ...c.produto, unidades: null }].slice(0, MAX_PRODUTOS) : s.conclusao.produtos,
        pagamento: c.pagamento ? { ...s.conclusao.pagamento, ...c.pagamento } : s.conclusao.pagamento,
        velocidade: c.velocidade ?? s.conclusao.velocidade,
        texto: c.texto || s.conclusao.texto,
      },
    }));
    irParaConclusao();
  };
  return (
    <div className={e.secao}>
      <h3>Recomendação da IA</h3>
      <p>
        <b>
          {r.tipologia ? TIPOLOGIAS_MERCADO[r.tipologia] : "Produto"}
          {r.area ? ` de ${num(r.area, 0)} m²` : ""}
          {r.precoM2 ? ` a ${brl(r.precoM2)}/m²` : ""}
        </b>
        {r.area && r.precoM2 ? ` (unidade de ${brl(r.area * r.precoM2)})` : ""}
        {r.vendasMes ? `, vendendo cerca de ${num(r.vendasMes, 1)} por mês` : ""}.
      </p>
      {partes.length ? <p>Pagamento típico: {partes.map(([k, v]) => `${pc(v!, 0)} ${k}`).join(", ")}.</p> : null}
      {r.porque ? <p className={m.textoIA}>{r.porque}</p> : null}
      {!desab ? (
        <div className={m.acoes}>
          <button type="button" className="botao" onClick={levar}>
            Levar para a conclusão
          </button>
          <span className={e.dica}>Você revisa e ajusta lá antes de enviar ao Victor.</span>
        </div>
      ) : null}
    </div>
  );
}
