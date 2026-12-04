import type { CSSProperties, ReactNode } from "react";
import { AVISO_LEGAL, FONTES, LEITORES, textoSobre, type BusinessPlan } from "@/lib/business-plan/conteudo";
import type { NumerosBP } from "@/lib/business-plan/numeros";
import d from "./documento-bp.module.css";

export const MARCA_DAGUA = "Elaborado na plataforma NEXIA · VS Desenvolvimento Imobiliário";

const IMPACTO = { baixo: "Baixo", medio: "Médio", alto: "Alto" } as const;
const PROB = { baixa: "Baixa", media: "Média", alta: "Alta" } as const;

/** O que ficou em branco aparece marcado, para o leitor (e o autor) verem o que falta. */
export function AConfirmar({ o }: { o?: string }) {
  return <span className={d.confirmar}>A CONFIRMAR{o ? `: ${o}` : ""}</span>;
}

/** Texto livre: linha em branco separa parágrafos; linhas com "- " viram lista. */
export function Texto({ t, falta }: { t: string; falta?: string }) {
  const limpo = t.trim();
  if (!limpo) return <p>{<AConfirmar o={falta} />}</p>;
  return (
    <>
      {limpo.split(/\n\s*\n/).map((bloco, i) => {
        const linhas = bloco
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
        if (linhas.length && linhas.every((l) => /^[-•]\s+/.test(l)))
          return (
            <ul key={i}>
              {linhas.map((l, j) => (
                <li key={j}>{marcar(l.replace(/^[-•]\s+/, ""))}</li>
              ))}
            </ul>
          );
        return <p key={i}>{linhas.map((l, j) => (j ? [<br key={j} />, marcar(l)] : marcar(l)))}</p>;
      })}
    </>
  );
}

/** Destaca os "A CONFIRMAR" que o autor (ou a IA) deixou no meio do texto. */
function marcar(l: string): ReactNode {
  const partes = l.split(/(A CONFIRMAR(?::[^.;\n]*)?)/g);
  return partes.length === 1
    ? l
    : partes.map((p, i) =>
        /^A CONFIRMAR/.test(p) ? (
          <span key={i} className={d.confirmar}>
            {p}
          </span>
        ) : (
          p
        ),
      );
}

function Secao({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <section className={d.secao}>
      <h2>
        <span className={d.num}>{String(n).padStart(2, "0")}</span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function Quadro({ linhas }: { linhas: [string, string][] }) {
  return (
    <table className={d.tabela}>
      <tbody>
        {linhas.map(([a, b]) => (
          <tr key={a}>
            <th scope="row">{a}</th>
            <td className={d.valor}>{b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function DocumentoBP({
  bp,
  numeros,
  empreendimento,
  logoUrl,
  marcaDagua,
}: {
  bp: BusinessPlan;
  numeros: NumerosBP | null;
  empreendimento: { nome: string; local: string };
  logoUrl: string | null;
  marcaDagua: boolean;
}) {
  const c = bp.identidade.cores;
  const estilo = {
    "--bp-p": c.primaria,
    "--bp-s": c.secundaria,
    "--bp-d": c.destaque,
    "--bp-sobre-p": textoSobre(c.primaria),
    "--bp-sobre-d": textoSobre(c.destaque),
    "--bp-fonte": FONTES[bp.identidade.fonte].familia,
  } as CSSProperties;
  const ok = numeros && !numeros.bloqueado;
  const autor = bp.identidade.empresa.trim();
  const p = bp.proposta;
  const proposta: [string, string][] = [
    ["Valor", p.valor],
    ["Instrumento", p.instrumento],
    ["Prazo", p.prazo],
    ["Retorno esperado", p.retorno],
    ["Saída", p.saida],
    ["Governança e prestação de contas", p.governanca],
  ];
  const cron = bp.cronograma.filter((x) => x.marco.trim());
  const riscos = bp.riscos.filter((x) => x.risco.trim());
  const equipe = bp.equipe.filter((x) => x.nome.trim());
  const ct = bp.contato;
  let n = 0;

  return (
    <article className={d.documento} style={estilo} lang="pt-BR">
      <header className={d.capa}>
        <div className={d.capaTopo}>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- arquivo privado com link temporário
            <img src={logoUrl} alt={autor ? `Logomarca de ${autor}` : "Logomarca"} className={d.logo} />
          ) : (
            <span className={d.autor}>{autor || <AConfirmar o="sua empresa" />}</span>
          )}
          {bp.capa.confidencial ? <span className={d.selo}>Confidencial</span> : null}
        </div>
        <div className={d.capaMeio}>
          <p className={d.tipoDoc}>Business plan</p>
          <h1>{empreendimento.nome}</h1>
          {empreendimento.local ? <p className={d.local}>{empreendimento.local}</p> : null}
          {bp.capa.subtitulo ? <p className={d.subtitulo}>{bp.capa.subtitulo}</p> : null}
        </div>
        <div className={d.capaRodape}>
          <span>{bp.capa.data || ""}</span>
          <span>Para: {LEITORES[bp.leitor].rotulo}</span>
        </div>
      </header>

      <Secao n={++n} titulo="Sumário executivo">
        <Texto t={bp.textos.sumario} falta="a oportunidade em uma frase e o que se pede ao leitor" />
        {ok ? (
          <div className={d.destaques}>
            {numeros.destaques.map(([a, b]) => (
              <div key={a}>
                <b>{b}</b>
                <span>{a}</span>
              </div>
            ))}
          </div>
        ) : null}
      </Secao>

      <Secao n={++n} titulo="Por que este negócio">
        <Texto t={bp.textos.tese} falta="as razões do negócio" />
      </Secao>
      <Secao n={++n} titulo="Terreno e situação jurídica">
        <Texto t={bp.textos.terreno} falta="localização, área, zoneamento, forma de aquisição e licenças" />
      </Secao>
      <Secao n={++n} titulo="Mercado">
        <Texto t={bp.textos.mercado} falta="demanda, concorrentes e preços, com fonte e data" />
      </Secao>
      <Secao n={++n} titulo="Produto">
        <Texto t={bp.textos.produto} falta="programa, tipologias e metragens" />
      </Secao>

      <Secao n={++n} titulo="Viabilidade">
        {ok ? (
          <>
            {bp.textos.viabilidade.trim() ? <Texto t={bp.textos.viabilidade} /> : null}
            <Quadro linhas={numeros.quadro} />
            {numeros.estresse.linhas.length ? (
              <>
                <h3>Teste de estresse</h3>
                <div className={d.rolagem}>
                  <table className={d.tabela}>
                    <thead>
                      <tr>
                        <th>Situação</th>
                        {numeros.estresse.colunas.map((x) => (
                          <th key={x}>{x}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {numeros.estresse.linhas.map((l) => (
                        <tr key={l.rotulo}>
                          <th scope="row">{l.rotulo}</th>
                          {l.valores.map((v, i) => (
                            <td key={i} className={d.valor}>
                              {v}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
            <p className={d.nota}>
              {numeros.nota} {numeros.tipo === "hotel" ? "" : "Margens calculadas sobre o VGV. "}Projeções a partir das premissas
              do estudo de viabilidade; não são garantia de resultado.
            </p>
          </>
        ) : (
          <p>
            <AConfirmar o="estudo de viabilidade concluído" />
          </p>
        )}
      </Secao>

      <Secao n={++n} titulo="Estrutura e recursos">
        <Texto t={bp.textos.estrutura} falta="sociedade, regime e origem dos recursos em cada fase" />
      </Secao>

      <Secao n={++n} titulo="Proposta">
        <table className={d.tabela}>
          <tbody>
            {proposta.map(([a, b]) => (
              <tr key={a}>
                <th scope="row">{a}</th>
                <td>{b.trim() ? b : <AConfirmar />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Secao>

      <Secao n={++n} titulo="Cronograma">
        {cron.length ? (
          <ol className={d.marcos}>
            {cron.map((x, i) => (
              <li key={i}>
                <b>{x.marco}</b>
                <span>{x.previsao.trim() || <AConfirmar o="previsão" />}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p>
            <AConfirmar o="marcos do projeto" />
          </p>
        )}
      </Secao>

      <Secao n={++n} titulo="Riscos e mitigação">
        {riscos.length ? (
          <div className={d.rolagem}>
            <table className={d.tabela}>
              <thead>
                <tr>
                  <th>Risco</th>
                  <th>Impacto</th>
                  <th>Probabilidade</th>
                  <th>O que fazemos a respeito</th>
                </tr>
              </thead>
              <tbody>
                {riscos.map((x, i) => (
                  <tr key={i}>
                    <th scope="row">{x.risco}</th>
                    <td>{IMPACTO[x.impacto]}</td>
                    <td>{PROB[x.probabilidade]}</td>
                    <td>{x.mitigacao.trim() || <AConfirmar />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>
            <AConfirmar o="principais riscos e como lidar com eles" />
          </p>
        )}
      </Secao>

      <Secao n={++n} titulo="Quem está por trás">
        {equipe.length ? (
          <div className={d.equipe}>
            {equipe.map((x, i) => (
              <div key={i}>
                <h3>{x.nome}</h3>
                {x.papel ? <p className={d.papel}>{x.papel}</p> : null}
                <Texto t={x.trajetoria} falta="trajetória" />
              </div>
            ))}
          </div>
        ) : (
          <p>
            <AConfirmar o="quem conduz o projeto e a trajetória de cada um" />
          </p>
        )}
      </Secao>

      <Secao n={++n} titulo="Próximos passos">
        <Texto t={bp.textos.proximos} falta="o que acontece depois do sim" />
        <div className={d.contato}>
          <b>{ct.nome || autor || <AConfirmar o="nome para contato" />}</b>
          {autor && ct.nome ? <span>{autor}</span> : null}
          {ct.email ? <span>{ct.email}</span> : null}
          {ct.telefone ? <span>{ct.telefone}</span> : null}
          {ct.site ? <span>{ct.site}</span> : null}
          {!ct.email && !ct.telefone ? <AConfirmar o="e-mail ou telefone" /> : null}
        </div>
      </Secao>

      <footer className={d.aviso}>
        <p>{AVISO_LEGAL}</p>
        {bp.textos.avisoExtra.trim() ? <p>{bp.textos.avisoExtra.trim()}</p> : null}
      </footer>

      <div className={d.rodapePagina}>
        <span>{[autor, bp.capa.confidencial ? "Confidencial" : ""].filter(Boolean).join(" · ")}</span>
        {marcaDagua ? <span className={d.marcaDagua}>{MARCA_DAGUA}</span> : null}
      </div>
    </article>
  );
}
