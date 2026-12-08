import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { SUBETAPAS } from "@/lib/planejamento/etapas";
import type { Conteudo } from "@/lib/planejamento/conteudo";
import { calcularTrajetoria, formatarReais, margem, reaisPorExtenso, type Premissas } from "@/lib/planejamento/trajetoria";
import estilos from "./documento.module.css";

function Lista({ itens }: { itens: string[] }) {
  return itens.length ? (
    <ul>
      {itens.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ul>
  ) : null;
}

const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

/** O planejamento como documento (tela, prévia e impressão/PDF). */
export function DocumentoPlanejamento({
  nome,
  conteudo: c,
  premissas: p,
  rodape,
  assinatura,
  etapaAtual,
}: {
  nome: string;
  conteudo: Conteudo;
  premissas: Premissas;
  rodape?: string;
  assinatura?: string | null;
  etapaAtual?: number | null;
}) {
  const t = calcularTrajetoria(p);
  const etapasDoPlano = [...new Set(c.planoAcao.map((a) => a.etapa))].sort((a, b) => a - b);
  // Sem etapa definida no empreendimento, vale a do plano de ação (quando ele trata de uma etapa só).
  const etapaMarcada = etapaAtual ?? (etapasDoPlano.length === 1 ? etapasDoPlano[0] : null);
  const primeiro = nome.split(" ")[0] || "O membro";
  const meta = reaisPorExtenso(t.metaPatrimonio);
  const swot = [
    ["Forças", c.forcas],
    ["Fraquezas", c.fraquezas],
    ["Oportunidades", c.oportunidades],
    ["Ameaças", c.ameacas],
  ] as const;

  return (
    <article className={estilos.documento}>
      <header className={estilos.capa}>
        <p className={estilos.marca}>NEXIA · Ecossistema VS</p>
        <h1>Planejamento Estratégico</h1>
        <p className={estilos.nome}>{nome}</p>
        {rodape ? <p className={estilos.meta}>{rodape}</p> : null}
      </header>

      <section>
        <h2>1. Diagnóstico da situação atual</h2>
        {c.quemE ? (
          <>
            <h3>Quem é</h3>
            <p>{c.quemE}</p>
          </>
        ) : null}
        <h3>Padrão de vida ideal</h3>
        <p>
          {primeiro} projetou um custo de vida mensal ideal de aproximadamente {formatarReais(p.custoVidaMensal)}. Considerando um
          rendimento de {pct(p.rendaMensalPct)} ao mês, esse padrão de vida pede {formatarReais(t.metaPadraoVida)} aplicados.
          {t.metaReinvestimento > 0 ? (
            <>
              {" "}
              Somando {formatarReais(t.metaReinvestimento)} para continuar reinvestindo em novos empreendimentos (
              {pct(p.reinvestimentoPct)} do total), a{" "}
              <strong>Meta de Patrimônio Ideal é de {formatarReais(t.metaPatrimonio)}</strong>.
            </>
          ) : (
            <>
              {" "}
              A <strong>Meta de Patrimônio Ideal é de {formatarReais(t.metaPatrimonio)}</strong>.
            </>
          )}{" "}
          Esta meta patrimonial é o norte deste planejamento.
        </p>
        {c.padraoVida ? <p>{c.padraoVida}</p> : null}
        {c.missao ? (
          <>
            <h3>Missão</h3>
            <p>{c.missao}</p>
          </>
        ) : null}
        {c.visao ? (
          <>
            <h3>Visão</h3>
            <p>{c.visao}</p>
          </>
        ) : null}
        {c.posicionamento ? (
          <>
            <h3>Posicionamento inicial</h3>
            <p>{c.posicionamento}</p>
          </>
        ) : null}
        {c.terrenos.length ? (
          <>
            <h3>Terrenos em prospecção</h3>
            <Lista itens={c.terrenos} />
          </>
        ) : null}
        {swot.some(([, l]) => l.length) ? (
          <>
            <h3>SWOT</h3>
            <div className={estilos.swot}>
              {swot.map(([titulo, itens]) => (
                <div key={titulo}>
                  <h4>{titulo}</h4>
                  <Lista itens={[...itens]} />
                </div>
              ))}
            </div>
          </>
        ) : null}
      </section>

      <section>
        <h2>
          2. Meta estratégica: {meta} em {p.prazoAnos} anos
        </h2>
        {c.leituraMeta ? <p>{c.leituraMeta}</p> : null}
        <h3>Premissas do cenário-base (ilustrativo)</h3>
        <ul>
          <li>
            Empreendimento de referência: VGV de aproximadamente {formatarReais(p.vgv)}, com lucro estimado de{" "}
            {formatarReais(p.lucro)} (margem de {pct(margem(p) * 100)}).
          </li>
          <li>{pct(p.investidoresPct)} do lucro destinado aos investidores que aportam o capital.</li>
          <li>
            Do restante, {primeiro} começa com {pct(p.participacaoInicialPct)} de participação
            {p.participacaoAvancadaPct !== p.participacaoInicialPct
              ? `, evoluindo para ${pct(p.participacaoAvancadaPct)} a partir do ${p.cicloVirada}º empreendimento`
              : ""}
            .
          </li>
          {p.crescimentoVgvPct ? <li>VGV crescendo {pct(p.crescimentoVgvPct)} a cada empreendimento.</li> : null}
          {p.patrimonioInicial ? <li>Patrimônio de partida: {formatarReais(p.patrimonioInicial)}.</li> : null}
        </ul>
        <p className={estilos.nota}>
          Nem todo empreendimento terá o mesmo VGV: o cenário é ilustrativo e é recalibrado a cada operação real. O princípio
          (participação crescente e reinvestimento dos lucros) é o que sustenta a aceleração.
        </p>
        <div className={estilos.tabelaRolagem}>
          <table className={estilos.tabela}>
            <thead>
              <tr>
                <th>Período</th>
                <th>VGV estimado</th>
                <th>Lucro do empreendimento</th>
                <th>Lucro líquido {primeiro}</th>
                <th>Patrimônio acumulado</th>
              </tr>
            </thead>
            <tbody>
              {t.linhas.map((l) => (
                <tr key={l.ciclo} className={t.cicloMeta === l.ciclo ? estilos.linhaMeta : undefined}>
                  <td>
                    {l.ciclo}º · Anos {l.anoInicio}–{l.anoFim}
                  </td>
                  <td>{formatarReais(l.vgv)}</td>
                  <td>{formatarReais(l.lucro)}</td>
                  <td>{formatarReais(l.lucroMembro)}</td>
                  <td>{formatarReais(l.acumulado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          {t.cicloMeta === 0
            ? `O patrimônio de partida já alcança a meta de ${meta}.`
            : t.cicloMeta
              ? `No cenário-base, a meta de ${meta} é atingida no ${t.cicloMeta}º empreendimento, até o ${t.anoMeta}º ano.`
              : `No cenário-base, a meta de ${meta} não é atingida em ${p.prazoAnos} anos: o plano precisa de mais ritmo, participação ou prazo.`}
        </p>
      </section>

      <section>
        <h2>3. As 7 etapas do desenvolvimento imobiliário</h2>
        <p>
          Cada empreendimento percorre as mesmas 7 etapas da metodologia NEXIA. Cada uma reúne muitas atividades; estas são as
          principais:
        </p>
        <ol className={estilos.etapas}>
          {ETAPAS.map((e, i) => (
            <li key={e} className={etapaMarcada === i + 1 ? estilos.etapaAtual : undefined}>
              <strong>{e}</strong>
              {etapaMarcada === i + 1 ? " (etapa atual)" : ""}:{" "}
              {SUBETAPAS[i].map((x, j) => (j ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join("; ")}.
            </li>
          ))}
        </ol>
        <p>
          O plano de ação trabalha uma etapa de cada vez: a etapa em que você está, desdobrada nas atividades que fazem sentido
          para o seu momento. As próximas etapas entram no plano quando chegar a vez delas.
        </p>
      </section>

      {c.planoAcao.length ? (
        <section>
          <h2>
            4. Plano de ação
            {etapasDoPlano.length === 1 ? ` · Etapa ${etapasDoPlano[0]}. ${ETAPAS[etapasDoPlano[0] - 1]}` : ""}
          </h2>
          <div className={estilos.tabelaRolagem}>
            <table className={estilos.tabela}>
              <thead>
                <tr>
                  {etapasDoPlano.length > 1 ? <th>Etapa</th> : null}
                  <th>Atividade</th>
                  <th>Responsável</th>
                </tr>
              </thead>
              <tbody>
                {c.planoAcao.map((a) => (
                  <tr key={a.id}>
                    {etapasDoPlano.length > 1 ? (
                      <td>
                        {a.etapa}. {ETAPAS[a.etapa - 1]}
                      </td>
                    ) : null}
                    <td>{a.acao}</td>
                    <td>{a.responsavel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {c.kpis.length ? (
        <section>
          <h2>5. Indicadores-chave de sucesso</h2>
          <Lista itens={c.kpis} />
        </section>
      ) : null}

      {c.monitoramento.length ? (
        <section>
          <h2>6. Monitoramento e ajustes</h2>
          <Lista itens={c.monitoramento} />
        </section>
      ) : null}

      <footer className={estilos.assinatura}>
        {assinatura ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={assinatura} alt="Assinatura de Victor Silvério" />
        ) : (
          <span className={estilos.linhaAssinatura} />
        )}
        <strong>Victor Silvério</strong>
        <span>Ecossistema VS · NEXIA</span>
      </footer>
    </article>
  );
}
