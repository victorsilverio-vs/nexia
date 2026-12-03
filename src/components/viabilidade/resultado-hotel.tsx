"use client";

import { useMemo } from "react";
import type { EstudoHotel, IdCenario } from "@/lib/viabilidade/hotel/motor";
import {
  ETAPAS,
  NOMES_CENARIO,
  ativo,
  estresse,
  sensibilidadeCambio,
  veredito,
  type Analise,
  type TabelaNumeros,
} from "@/lib/viabilidade/hotel/premissas";
import { brl, mi, moeda, num, pc, vezes } from "@/lib/viabilidade/formato";
import { Segmento } from "./campos";
import { GraficoBarras } from "./graficos";
import e from "./viabilidade.module.css";

const CLASSE_VEREDITO = { good: e.vereditoGood, warn: e.vereditoWarn, bad: e.vereditoBad } as const;

function Cartao({ rotulo, valor, sub, ruim }: { rotulo: string; valor: string; sub: string; ruim?: boolean }) {
  return (
    <div className={e.cartao}>
      <span>{rotulo}</span>
      <b className={ruim ? e.negativo : undefined}>{valor}</b>
      <small>{sub}</small>
    </div>
  );
}

function Parte({ titulo, linhas }: { titulo: string; linhas: [string, string][] }) {
  return (
    <div className={e.parte}>
      <h4>{titulo}</h4>
      <dl>
        {linhas.map(([a, b]) => (
          <div key={a} style={{ display: "contents" }}>
            <dt>{a}</dt>
            <dd>{b}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Tabela({ primeira, t }: { primeira: string; t: TabelaNumeros }) {
  return (
    <div className={e.rolagem}>
      <table className={e.tabela}>
        <thead>
          <tr>
            <th className={e.esq}>{primeira}</th>
            {t.colunas.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.linhas.map((l) => (
            <tr key={l.rotulo}>
              <td className={e.esq}>{l.rotulo}</td>
              {l.valores.map((v, i) => (
                <td key={i}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ResultadoHotel({
  S,
  an,
  escolher,
  irPara,
}: {
  S: EstudoHotel;
  an: Analise;
  escolher: (sel: Partial<EstudoHotel["sel"]>) => void;
  irPara: (etapa: number) => void;
}) {
  const { pend, r, d } = an;
  const vd = veredito(S, an);
  const pronto = r != null && S.chaves > 0 && d.diariaMedia > 0;
  return (
    <>
      <h2>Resultado</h2>
      <div className={CLASSE_VEREDITO[vd.c]}>
        <h3>{vd.h}</h3>
        <div>{vd.t}</div>
      </div>
      {pend.length ? (
        <div className={e.secao}>
          <h3>Pendências e observações</h3>
          <ul className={e.pendencias}>
            {pend.map((x) => (
              <li key={x.st + x.m}>
                <span className={x.sev === "imp" ? e.seloBad : e.seloWarn}>{x.sev === "imp" ? "impede" : "atenção"}</span>
                <span>
                  {x.m}{" "}
                  <button type="button" className={e.botaoTexto} onClick={() => irPara(x.st)}>
                    ir para {ETAPAS[x.st]}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {pronto ? (
        <Detalhe S={S} an={an} escolher={escolher} />
      ) : (
        <p className={e.nota}>Preencha hospedagem, investimento e operação para ver os números.</p>
      )}
    </>
  );
}

function Detalhe({ S, an, escolher }: { S: EstudoHotel; an: Analise; escolher: (sel: Partial<EstudoHotel["sel"]>) => void }) {
  const r = an.r!;
  const u = S.macro.moedaInv === "usd";
  const cur = u ? "US$" : "R$";
  const fm = (v: number | null | undefined) => moeda(v, u);
  const cens: IdCenario[] = ["c1b", "c1s", ...(S.mp.on ? (["c2a", "c2b"] as IdCenario[]) : [])];
  const { sc, ind } = ativo(S, r);
  const ae = r.anoEstab;
  const isM = sc.id === "c2a" || sc.id === "c2b";
  const comDiv = S.sel.div && S.div.pct > 0;
  const comExp = S.sel.exp && S.exp.on;
  const dv = S.div.pct > 0;
  const lab = r.civ.slice(1).map(String);
  const fl = ind.fluxo.slice(1);
  const cm = ind.cum.slice(1);
  // Cada linha recalcula o estudo inteiro: só refaz quando as premissas mudam.
  const tabEstresse = useMemo(() => estresse(S), [S]);
  const tabCambio = useMemo(() => (u ? sensibilidadeCambio(S) : null), [S, u]);

  return (
    <>
      <div className={e.cenario} role="region" aria-label="Cenário em análise">
        <span>Cenário em análise</span>
        <div className={e.escolhas}>
          <Segmento
            rotulo="Cenário"
            valor={S.sel.cen}
            opcoes={cens.map((k) => [k, NOMES_CENARIO[k]] as [IdCenario, string])}
            aoEscolher={(v) => escolher({ cen: v })}
          />
          {S.exp.on ? (
            <Segmento
              rotulo="Expansão"
              valor={S.sel.exp ? "1" : "0"}
              opcoes={[
                ["0", "Sem"],
                ["1", "Com"],
              ]}
              aoEscolher={(v) => escolher({ exp: v === "1" })}
            />
          ) : null}
          {dv ? (
            <Segmento
              rotulo="Dívida"
              valor={S.sel.div ? "1" : "0"}
              opcoes={[
                ["0", "Sem"],
                ["1", "Com"],
              ]}
              aoEscolher={(v) => escolher({ div: v === "1" })}
            />
          ) : null}
        </div>
      </div>

      <div className={e.secao}>
        <div className={e.cartoes}>
          <Cartao
            rotulo="Investimento total"
            valor={mi(r.investimento)}
            sub={`Terreno + CAPEX corrigido pela inflação${u ? ` · ${moeda(r.investimentoU, true)}` : ""}.`}
          />
          <Cartao rotulo="CAPEX por chave" valor={mi(r.d.capex / S.chaves)} sub="Em valores de hoje, sem o terreno." />
          <Cartao
            rotulo={`Diária e ocupação ${ae}`}
            valor={`${brl(sc.diariaEstab)} · ${pc(sc.occEstab, 0)}`}
            sub="Ano estabilizado, diária já corrigida."
          />
          <Cartao
            rotulo={`NOI ${ae}`}
            valor={mi(sc.noiEstab)}
            sub={`Resultado operacional do hotel${isM ? ` retido (${num(sc.retidas)} UH)` : ""}, antes do IR.`}
          />
          <Cartao
            rotulo={`Resultado mensal ${ae}`}
            valor={mi(sc.mensalEstab)}
            sub={`Após os impostos da empresa${u ? ` · ${moeda(sc.mensalEstab / r.fx[r.stab], true)}` : ""}.`}
          />
          {sc.rend != null ? (
            <Cartao
              rotulo="Rendimento anual"
              valor={pc(sc.rend, 1)}
              sub="Resultado anual ÷ investimento. O “aluguel” que o hotel paga."
            />
          ) : (
            <Cartao rotulo="VGV das cotas" valor={mi(sc.vgv)} sub={`${num(sc.cotas)} cotas vendidas, com correção.`} />
          )}
          <Cartao
            rotulo="TIR do projeto"
            valor={`${pc(ind.tirProj, 1)} a.a.`}
            sub="Em reais nominais, sem dívida, antes dos impostos do investidor."
          />
          <Cartao
            rotulo="TIR do investidor"
            valor={`${pc(ind.tir, 1)} a.a.`}
            sub={`${u ? "Em dólar, após IR na remessa" : "Em reais, após IR na venda"}${comDiv ? ", com dívida" : ""}.`}
            ruim={ind.tir != null && ind.tir < S.macro.taxaDesc}
          />
          <Cartao
            rotulo="Múltiplo do capital"
            valor={vezes(ind.mult)}
            sub={`Quanto volta para cada ${u ? "dólar" : "real"} investido.`}
          />
          <Cartao rotulo="Lucro do investidor" valor={fm(ind.lucro)} sub={`Soma do que entra menos o que sai, em ${cur}.`} />
          <Cartao
            rotulo="VPL"
            valor={fm(ind.vpl)}
            sub={`Valor hoje acima da TMA de ${pc(S.macro.taxaDesc, 1)}.`}
            ruim={ind.vpl < 0}
          />
          <Cartao rotulo="Capital máximo exposto" valor={fm(ind.capMax)} sub="Maior saldo negativo acumulado do investidor." />
        </div>
      </div>

      <div className={e.secao}>
        <h3>Fluxo do investidor por ano ({cur})</h3>
        <GraficoBarras barras={fl} linha={cm} rotulos={lab.slice(0, fl.length)} rotulo="Fluxo anual e acumulado do investidor" />
        <div className={e.legenda}>
          <span>
            <i style={{ background: "var(--c2)" }} />
            Entrada no ano
          </span>
          <span>
            <i style={{ background: "var(--c3)" }} />
            Saída no ano
          </span>
          <span>
            <i style={{ background: "var(--c1)" }} />
            Acumulado
          </span>
        </div>
        {sc.id === "c2a" && !comExp ? (
          <p className={e.nota}>
            No 2A o estudo termina no ano {S.macro.impl + 6}, quando entra a última parcela das cotas: não há hotel para vender.
          </p>
        ) : null}
      </div>

      <div className={e.secao}>
        <h3>Comparação dos cenários</h3>
        <div className={e.rolagem}>
          <table className={`${e.tabela} ${e.semQuebra}`}>
            <thead>
              <tr>
                <th className={e.esq}>Cenário</th>
                <th>NOI {ae}</th>
                <th>TIR projeto</th>
                <th>TIR investidor</th>
                <th>Múltiplo</th>
                <th>Lucro ({cur})</th>
                {dv ? (
                  <>
                    <th>TIR com dívida</th>
                    <th>DSCR mín.</th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {cens.map((k) => {
                const c = r.sc[k];
                const b = comExp ? c.com : c.sem;
                return (
                  <tr key={k} style={k === S.sel.cen ? { fontWeight: 700 } : undefined}>
                    <td className={e.esq}>{NOMES_CENARIO[k]}</td>
                    <td>{Math.abs(c.noiEstab) > 0.5 ? mi(c.noiEstab) : "—"}</td>
                    <td>{pc(b.tirProj, 1)}</td>
                    <td>{pc(b.tirInv, 1)}</td>
                    <td>{vezes(b.mult)}</td>
                    <td>{fm(b.lucro)}</td>
                    {dv ? (
                      <>
                        <td>{pc(c.div.tir, 1)}</td>
                        <td>{vezes(c.div.dscrMin)}</td>
                      </>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={e.nota}>
          {S.exp.on ? `${S.sel.exp ? "Com" : "Sem"} a expansão de lotes. ` : ""}
          {dv ? "A dívida é calculada sempre com a expansão ligada quando ela existe." : ""}
        </p>
      </div>

      {dv ? <Financiamento S={S} an={an} lab={lab} /> : null}

      {S.exp.on ? (
        <div className={e.secao}>
          <h3>Expansão de lotes</h3>
          <div className={e.cartoes}>
            <Cartao
              rotulo="Lotes"
              valor={num(r.exp.lotes)}
              sub={`${num(r.exp.areaBruta / 10000, 1)} ha brutos, ${num(r.exp.areaVend / 10000, 1)} ha vendáveis.`}
            />
            <Cartao
              rotulo="VGV nominal"
              valor={mi(r.exp.vgv)}
              sub={`Lotes${r.exp.vgvCasas ? ", casas" : ""}${r.exp.vgvRes ? ", residências" : ""}, com correção.`}
            />
            <Cartao
              rotulo="Resultado líquido"
              valor={mi(r.exp.resultado)}
              sub={`${pc(r.exp.margem, 1)} do VGV, depois de obra, venda e impostos.`}
              ruim={r.exp.resultado < 0}
            />
            <Cartao rotulo="Exposição máxima" valor={mi(r.exp.expMax)} sub="Maior caixa negativo acumulado da expansão." />
          </div>
        </div>
      ) : null}

      <div className={e.secao}>
        <h3>Teste de estresse</h3>
        <Tabela primeira="Choque" t={tabEstresse} />
        <p className={e.nota}>
          Cada linha recalcula o estudo inteiro com a premissa alterada. Ocupação e diária mexem no cenário Base.
        </p>
      </div>

      {tabCambio ? (
        <div className={e.secao}>
          <h3>Câmbio: TIR do investidor em dólar</h3>
          <Tabela primeira="Cenário · desvalorização extra do real ao ano" t={tabCambio} />
          <p className={e.nota}>
            Sem dívida. 0% = câmbio pela diferença de inflação entre Brasil e EUA, somada à desvalorização já informada.
          </p>
        </div>
      ) : null}

      <p className={e.nota} style={{ marginTop: 18 }}>
        Estudo calculado por regras fixas (as mesmas da planilha HOTEL-EVF), sem inteligência artificial nos números. Projeções
        não são garantia de resultado. Confirme tributos com o contador e números de operação com uma operadora.
      </p>
    </>
  );
}

function Financiamento({ S, an, lab }: { S: EstudoHotel; an: Analise; lab: string[] }) {
  const r = an.r!;
  const { sc } = ativo(S, r);
  const D = sc.div;
  const u = S.macro.moedaInv === "usd";
  const du = S.div.moeda === "usd";
  const fm = (v: number | null | undefined) => moeda(v, u);
  const f2 = (v: number | null | undefined) => moeda(v, du);
  const c1 = !(sc.id === "c2a" || sc.id === "c2b");
  const ae = r.anoEstab;
  const divida: ([string, string] | null)[] = [
    ["Dívida contratada", f2(D.contratada)],
    ["Saldo máximo, com juros da obra", f2(D.saldoMax)],
    ["Dívida ÷ custo total (LTC)", pc(D.ltc, 1)],
    c1 ? ["Saldo máx. ÷ valor do hotel (LTV)", pc(D.ltv, 1)] : null,
    c1 ? [`Debt yield (${ae})`, pc(D.dy, 1)] : null,
    ["Cobertura mínima da dívida (DSCR)", vezes(D.dscrMin)],
    ["Cobertura média", vezes(D.dscrMed)],
    c1 ? ["Cobertura mínima só do hotel", vezes(D.dscrHotel)] : null,
    c1 ? [`Ocupação de equilíbrio em ${ae}`, pc(D.ocupEq, 1)] : null,
  ];
  return (
    <div className={e.secao}>
      <h3>Financiamento — {NOMES_CENARIO[sc.id]}</h3>
      <div className={e.duas}>
        <Parte titulo="Dívida" linhas={divida.filter((x): x is [string, string] => x != null)} />
        <Parte
          titulo="Investidor"
          linhas={[
            ["TIR sem dívida", pc(sc.com.tirInv, 1)],
            ["TIR com dívida", pc(D.tir, 1)],
            ["Múltiplo com dívida", vezes(D.mult)],
            ["Capital próprio máximo", fm(D.capMax)],
            ["VPL com dívida", fm(D.vpl)],
            ["Payback", D.payback ? String(D.payback) : `depois de ${S.macro.ano1 + r.H - 1}`],
            ["Lucro com dívida", fm(D.lucro)],
          ]}
        />
      </div>
      <p className={e.nota}>
        DSCR = caixa do ano depois dos impostos ÷ parcela da dívida. Abaixo de 1,20× o banco costuma exigir conta reserva; abaixo
        de 1,00× o caixa não paga a parcela.
      </p>
      <h3 style={{ marginTop: 16 }}>Saldo da dívida ({du ? "US$" : "R$"})</h3>
      <GraficoBarras barras={D.saldo.slice(1)} rotulos={lab} rotulo="Saldo devedor por ano" />
    </div>
  );
}
