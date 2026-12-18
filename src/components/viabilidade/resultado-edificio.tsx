"use client";

import { cenarioDoIndice, indiceCenario, VELOCIDADES, type Cenario, type Resultado } from "@/lib/viabilidade/edificio/motor";
import { ETAPAS, veredito, type Estudo, type Pendencia, type Totais } from "@/lib/viabilidade/edificio/premissas";
import type { Premissas } from "@/lib/viabilidade/edificio/motor";
import { brl, mi, num, pc, ylab } from "@/lib/viabilidade/formato";
import { Segmento } from "./campos";
import { GraficoLinhas, GraficoPilha } from "./graficos";
import e from "./viabilidade.module.css";

export type Metrica = "lucro" | "margem" | "tir" | "vpl";
const METRICAS: Record<Metrica, { n: string; f: (r: Resultado) => number | null; fmt: (v: number) => string }> = {
  lucro: { n: "Lucro", f: (r) => r.lucro, fmt: ylab },
  margem: { n: "Margem", f: (r) => r.margem, fmt: (v) => pc(v, 1) },
  tir: { n: "TIR a.a.", f: (r) => r.tirA, fmt: (v) => pc(v, 0) },
  vpl: { n: "VPL", f: (r) => r.vpl, fmt: ylab },
};

export const NOME_VENDA = { lento: "Venda lenta", base: "Venda base", rapido: "Venda rápida" } as const;
const NOME_CUSTO = { base: "Custo esperado", ot: "Custo reduzido", pe: "Custo aumentado" } as const;
const NOME_PRECO = { base: "Preço médio", ot: "Preço otimista", pe: "Preço pessimista" } as const;

// Cor de cada célula do mapa de calor. Tom e luz saem arredondados: o servidor e o navegador calculam os
// cenários com diferenças na última casa decimal, e um valor longo no estilo quebrava a hidratação.
function calor(v: number | null, lo: number, hi: number) {
  if (v == null) return "var(--cinza-100)";
  const x = hi === lo ? 0.5 : (v - lo) / (hi - lo);
  const h = x < 0.5 ? 8 + x * 2 * 40 : 48 + (x - 0.5) * 2 * 97;
  return `hsl(${Math.round(h)},62%,${(80 - Math.abs(x - 0.5) * 6).toFixed(1)}%)`;
}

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

// Ordem na tela: do melhor para o pior (o do meio é o intermediário). Nos quadros, o melhor fica em cima
// à esquerda e o pior embaixo à direita. Só a exibição muda: o índice de cada cenário vem do motor.
const EXIBIR_VENDA = ["rapido", "base", "lento"] as const;
const EXIBIR_VARIACAO = ["ot", "base", "pe"] as const;

export function ResultadoEdificio({
  S,
  t,
  P,
  pend,
  bloqueado,
  m27,
  metrica,
  setMetrica,
  escolherCenario,
  irPara,
}: {
  S: Estudo;
  t: Totais;
  P: Premissas;
  pend: Pendencia[];
  bloqueado: boolean;
  m27: Resultado[] | null;
  metrica: Metrica;
  setMetrica: (m: Metrica) => void;
  escolherCenario: (c: Cenario) => void;
  irPara: (etapa: number) => void;
}) {
  const r = m27 ? m27[indiceCenario(S.sel)] : null;
  const vd = veredito(S, r, bloqueado);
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
      {!m27 || !r ? (
        <p className={e.nota}>Preencha produto, obra e vendas para ver os gráficos.</p>
      ) : (
        <Detalhe S={S} t={t} P={P} r={r} m27={m27} metrica={metrica} setMetrica={setMetrica} escolherCenario={escolherCenario} />
      )}
    </>
  );
}

function Detalhe({
  S,
  t,
  P,
  r,
  m27,
  metrica,
  setMetrica,
  escolherCenario,
}: {
  S: Estudo;
  t: Totais;
  P: Premissas;
  r: Resultado;
  m27: Resultado[];
  metrica: Metrica;
  setMetrica: (m: Metrica) => void;
  escolherCenario: (c: Cenario) => void;
}) {
  const H = Math.min(Math.max(r.mesFinal + 3, S.obra.lanc + S.obra.prazo + 6), 100);
  const me = METRICAS[metrica];
  const vals = m27.map(me.f).filter((x): x is number => x != null);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  let melhor = -1;
  let pior = -1;
  m27.forEach((x, i) => {
    const v = me.f(x);
    if (v == null) return;
    if (melhor < 0 || v > (me.f(m27[melhor]) as number)) melhor = i;
    if (pior < 0 || v < (me.f(m27[pior]) as number)) pior = i;
  });
  const sel = indiceCenario(S.sel);
  const perm = t.vgvPerm;
  const vp = S.terreno.vp;
  const fin = t.pF > 0;
  const tcap = perm > 0 && vp > 0 ? Math.pow(perm / vp, 12 / (P.lanc + P.obra)) - 1 : null;
  const duracoes = [S.vendas.durLento, S.vendas.durBase, S.vendas.durRapido];

  return (
    <>
      <div className={e.cenario} role="region" aria-label="Cenário em análise">
        <span>Cenário em análise</span>
        <div className={e.escolhas}>
          <Segmento
            rotulo="Venda"
            valor={S.sel.venda}
            opcoes={[
              ["rapido", "Rápida"],
              ["base", "Base"],
              ["lento", "Lenta"],
            ]}
            aoEscolher={(v) => escolherCenario({ ...S.sel, venda: v })}
          />
          <Segmento
            rotulo="Custo de obra"
            valor={S.sel.custo}
            opcoes={[
              ["ot", "Reduzido"],
              ["base", "Esperado"],
              ["pe", "Aumentado"],
            ]}
            aoEscolher={(v) => escolherCenario({ ...S.sel, custo: v })}
          />
          <Segmento
            rotulo="Preço"
            valor={S.sel.preco}
            opcoes={[
              ["ot", "Otimista"],
              ["base", "Médio"],
              ["pe", "Pessimista"],
            ]}
            aoEscolher={(v) => escolherCenario({ ...S.sel, preco: v })}
          />
        </div>
      </div>

      <div className={e.secao}>
        <div className={e.cartoes}>
          <Cartao
            rotulo={fin ? "VGV (100% à venda)" : "VGV líquido"}
            valor={mi(t.vgvLiq)}
            sub={
              fin
                ? `Você vende tudo e repassa ${pc(t.pF, 1)} ao dono do terreno.`
                : "Preço cheio das unidades à venda, sem a permuta."
            }
          />
          <Cartao
            rotulo="Receita recebida"
            valor={mi(r.vgvRecebido)}
            sub="O que entra no caixa, já com a correção do pós-chaves."
          />
          <Cartao
            rotulo="Lucro"
            valor={mi(r.lucro)}
            sub={pc(r.margem, 1) + (fin ? " da sua receita (sem a parte do terrenista)" : " da receita")}
            ruim={r.lucro < 0}
          />
          <Cartao
            rotulo="VPL"
            valor={mi(r.vpl)}
            sub={`Quanto sobra, em valor de hoje, acima da TMA de ${pc(S.capital.tma, 1)}.`}
            ruim={r.vpl < 0}
          />
          <Cartao rotulo="TIR" valor={`${pc(r.tirA, 1)} a.a.`} sub="Rendimento anual do capital do incorporador." />
          <Cartao
            rotulo="MTIR"
            valor={`${pc(r.mtirA, 1)} a.a.`}
            sub="Igual à TIR, mas assume que o dinheiro é reaplicado à TMA. Mais realista."
          />
          <Cartao rotulo="Pico de dívida" valor={mi(r.picoExp)} sub="Maior soma de SCP + Fundo devida ao mesmo tempo." />
          <Cartao rotulo="Seu capital" valor={mi(r.I17)} sub="Aportado no início, antes da captação." />
        </div>
      </div>

      <div className={e.secao}>
        <h3>Fluxo de caixa acumulado</h3>
        <GraficoLinhas
          H={H}
          rotulo="Fluxo de caixa acumulado do empreendimento e do incorporador por mês"
          series={[
            { v: r.serie.Iop.slice(0, H + 1), cor: "var(--c3)", area: true },
            { v: r.serie.fluxoAcum.slice(0, H + 1), cor: "var(--c1)" },
          ]}
        />
        <div className={e.legenda}>
          <span>
            <i style={{ background: "var(--c3)" }} />
            Empreendimento (antes de captar dinheiro)
          </span>
          <span>
            <i style={{ background: "var(--c1)" }} />
            Incorporador (depois de SCP e Fundo)
          </span>
        </div>
      </div>

      <div className={e.secao}>
        <h3>Dívida mês a mês</h3>
        <GraficoPilha
          a={r.serie.U.slice(0, H + 1)}
          b={r.serie.Q.slice(0, H + 1)}
          H={H}
          corA="var(--c2)"
          corB="var(--c3)"
          rotulo="Saldo devedor de SCP e Fundo por mês"
        />
        <div className={e.legenda}>
          <span>
            <i style={{ background: "var(--c3)", opacity: 0.7 }} />
            Fundo / banco
          </span>
          <span>
            <i style={{ background: "var(--c2)" }} />
            Investidor SCP
          </span>
        </div>
      </div>

      <div className={e.secao}>
        <h3>Os 27 cenários</h3>
        <div style={{ marginBottom: 10 }}>
          <Segmento
            rotulo="Indicador"
            mostrarRotulo={false}
            valor={metrica}
            opcoes={(Object.keys(METRICAS) as Metrica[]).map((k) => [k, METRICAS[k].n])}
            aoEscolher={setMetrica}
          />
        </div>
        <div className={e.matriz}>
          {EXIBIR_VENDA.map((v) => (
            <div key={v}>
              <h4>
                {NOME_VENDA[v]} ({duracoes[VELOCIDADES.indexOf(v)]} meses)
              </h4>
              <table>
                <thead>
                  <tr>
                    <th />
                    {EXIBIR_VARIACAO.map((p) => (
                      <th key={p}>{NOME_PRECO[p].replace("Preço ", "")}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {EXIBIR_VARIACAO.map((c) => (
                    <tr key={c}>
                      <th scope="row">{NOME_CUSTO[c].replace("Custo ", "")}</th>
                      {EXIBIR_VARIACAO.map((p) => {
                        const i = indiceCenario({ venda: v, custo: c, preco: p });
                        const val = me.f(m27[i]);
                        return (
                          <td key={p}>
                            <button
                              type="button"
                              className={e.celula}
                              aria-pressed={sel === i}
                              style={{ background: calor(val, lo, hi) }}
                              title={`${NOME_VENDA[v]} · ${NOME_CUSTO[c]} · ${NOME_PRECO[p]}`}
                              onClick={() => escolherCenario(cenarioDoIndice(i))}
                            >
                              {val == null ? "n/d" : me.fmt(val)}
                              {i === melhor ? " ▲" : i === pior ? " ▼" : ""}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
        <p className={e.nota}>
          ▲ melhor cenário · ▼ pior cenário. Linhas: custo de obra. Colunas: preço de venda. Toque para ver o cenário em detalhe.
        </p>
      </div>

      <div className={e.secao}>
        <h3>Retorno de cada parte</h3>
        <div className={e.duas}>
          <Parte
            titulo="Investidor SCP"
            linhas={[
              ["Aporta", brl(r.capSCP)],
              ["Recebe de juros", brl(r.jurosSCP)],
              ["Múltiplo do capital", r.capSCP ? `${num(1 + r.jurosSCP / r.capSCP, 2)}×` : "—"],
              ["Taxa contratada", `${pc(Math.pow(1 + S.capital.scpJuros, 12) - 1, 1)} a.a.`],
            ]}
          />
          <Parte
            titulo="Incorporador"
            linhas={[
              ["Aporta", brl(r.I17)],
              ["Lucro", brl(r.lucro)],
              ["TIR", `${pc(r.tirA, 1)} a.a.`],
              ["MTIR", `${pc(r.mtirA, 1)} a.a.`],
            ]}
          />
          <Parte
            titulo="Fundo / banco"
            linhas={[
              ["Capta", brl(r.capFundo)],
              ["Juros pagos", brl(r.jurosFundo)],
              ["Entra no mês", r.mesFundo ? String(r.mesFundo) : "—"],
              ["Limite", brl(S.capital.fundoLimite)],
            ]}
          />
          {fin ? (
            <Parte
              titulo="Dono do terreno (permuta financeira)"
              linhas={[
                ["Recebe em dinheiro", brl(r.repasse)],
                ["Valor do terreno hoje", vp > 0 ? brl(vp) : "—"],
                ["Ganho", vp > 0 ? brl(r.repasse - vp) : "—"],
                ["Taxa anual", r.tirTerrA == null ? "—" : pc(r.tirTerrA, 1)],
              ]}
            />
          ) : (
            <Parte
              titulo={`Dono do terreno${perm > 0 ? " (permuta física)" : ""}`}
              linhas={[
                ["Recebe em unidades", brl(perm)],
                ["Valor do terreno hoje", vp > 0 ? brl(vp) : "—"],
                ["Ganho", perm > 0 && vp > 0 ? brl(perm - vp) : "—"],
                ["Taxa anual", tcap == null ? "—" : pc(tcap, 1)],
              ]}
            />
          )}
        </div>
      </div>

      <div className={e.secao}>
        <h3>Resumo dos custos</h3>
        <div className={e.duas}>
          <Parte
            titulo="Custos"
            linhas={[
              ["Pré-obra e capital próprio", brl(r.I17)],
              ["Construção", brl(r.construcao)],
              ["Marketing, taxas, impostos e corretagem", brl(r.outros)],
              ["Juros do SCP", brl(r.jurosSCP)],
              ["Juros do Fundo", brl(r.jurosFundo)],
              ["Custo total", brl(r.custoTotal)],
            ]}
          />
          <div className={e.parte}>
            <p className={e.nota} style={{ margin: 0 }}>
              Receita recebida de {brl(r.vgvRecebido)} menos custo total de {brl(r.custoTotal)} dá o lucro de{" "}
              <b>{brl(r.lucro)}</b>. Estudo calculado por regras fixas, sem inteligência artificial nos números. Projeções não são
              garantia de resultado.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
