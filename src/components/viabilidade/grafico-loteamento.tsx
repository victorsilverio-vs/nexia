/** Gráfico do caixa acumulado do loteamento (port de `draw()` do protótipo EVF-LOT v2), em SVG. */
import type { CenarioLot } from "@/lib/viabilidade/loteamento/motor";
import { ylab } from "@/lib/viabilidade/formato";
import e from "./viabilidade.module.css";

const W = 760;
const H = 300;
const ML = 64;
const MR = 14;
const MT = 16;
const MB = 34;

export function GraficoLoteamento({
  a,
  entregaUlt,
  inicioObra,
  aporteMes0,
}: {
  a: CenarioLot;
  entregaUlt: number;
  /** Mês em que a obra começa (aprovação + lançamento → obra). */
  inicioObra: number;
  /** Fração do pré-obra aportada pelo incorporador no mês 0. */
  aporteMes0: number;
}) {
  const lim = Math.min(300, Math.max((a.be || 60) + 18, entregaUlt + 24));
  const pts = [{ t: 0, acum: -a.pre * (+aporteMes0 || 0), ret: 0, scp: 0 }].concat(
    a.rows.slice(0, lim).map((r) => ({ t: r.t, acum: r.acum, ret: r.terrSaldo, scp: r.saldoSCP })),
  );
  const iw = W - ML - MR;
  const ih = H - MT - MB;
  let mn = Math.min(0, ...pts.map((p) => Math.min(p.acum, -p.scp)));
  let mx = Math.max(0, ...pts.map((p) => Math.max(p.acum, p.ret)));
  const pad = (mx - mn) * 0.08 || 1;
  mn -= pad;
  mx += pad;
  // Coordenadas arredondadas: servidor e navegador fazem contas com diferenças mínimas de ponto flutuante.
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const x = (t: number) => r1(ML + (t / lim) * iw);
  const y = (v: number) => r1(MT + ((mx - v) / (mx - mn)) * ih);
  const passo = [1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7, 5e7].find((s) => (mx - mn) / s <= 6) ?? 1e8;
  const ticks: number[] = [];
  for (let k = Math.ceil(mn / passo); k * passo <= mx; k++) ticks.push(k * passo);
  const meses: number[] = [];
  for (let t = 0; t <= lim; t += lim > 120 ? 24 : 12) meses.push(t);
  const ob0 = x(inicioObra);
  const ob1 = x(entregaUlt);
  const linha = (f: (p: (typeof pts)[number]) => number) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.t)},${y(f(p))}`).join(" ");
  const temRet = pts.some((p) => p.ret > 0.5);
  const temScp = pts.some((p) => p.scp > 0.5);
  const minimo = pts.reduce((m, p) => (p.acum < m.acum ? p : m));
  const be = a.be != null && a.be <= lim ? a.be : null;

  return (
    <svg
      className={e.grafico}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Caixa acumulado do empreendimento por mês, com saldo da SCP e valor retido do terrenista"
    >
      <rect x={ob0} y={MT} width={Math.max(0, ob1 - ob0)} height={ih} fill="var(--claro)" />
      <text x={(ob0 + ob1) / 2} y={MT + ih - 8} textAnchor="middle" style={{ fontWeight: 700 }}>
        OBRA
      </text>
      {ticks.map((v) => (
        <g key={v}>
          <line
            x1={ML}
            x2={W - MR}
            y1={y(v)}
            y2={y(v)}
            stroke={v === 0 ? "var(--cinza-700)" : "var(--cinza-200)"}
            strokeWidth={v === 0 ? 1.5 : 0.6}
          />
          <text x={ML - 8} y={y(v) + 4} textAnchor="end">
            {ylab(v)}
          </text>
        </g>
      ))}
      {meses.map((t) => (
        <text key={t} x={x(t)} y={H - 10} textAnchor="middle">
          {t}
        </text>
      ))}
      {temRet ? (
        <path
          d={`M${x(0)},${y(0)} ${linha((p) => p.ret).replace(/^M/, "L")} L${x(lim)},${y(0)}Z`}
          fill="#e7bc21"
          fillOpacity={0.55}
        />
      ) : null}
      {temScp ? (
        <path d={linha((p) => -p.scp)} fill="none" stroke="var(--cinza-700)" strokeWidth={2} strokeDasharray="5 4" />
      ) : null}
      <path d={linha((p) => p.acum)} fill="none" stroke="var(--preto)" strokeWidth={2.5} strokeLinejoin="round" />
      <circle cx={x(minimo.t)} cy={y(minimo.acum)} r={5} fill="#e7bc21" stroke="var(--preto)" strokeWidth={1.5} />
      <text
        x={Math.min(Math.max(x(minimo.t) + 8, ML + 4), W - MR - 170)}
        y={Math.min(y(minimo.acum) + 20, MT + ih - 22)}
        style={{ fill: "var(--preto)", fontSize: 12 }}
      >
        mínimo {ylab(minimo.acum)} · mês {minimo.t}
      </text>
      {be != null ? (
        <>
          <line x1={x(be)} x2={x(be)} y1={MT} y2={MT + ih} stroke="var(--preto)" strokeDasharray="2 3" />
          <rect x={x(be) - 5} y={y(0) - 5} width={10} height={10} fill="#e7bc21" stroke="var(--preto)" />
          <text x={Math.min(x(be) + 8, W - MR - 120)} y={MT + 14} style={{ fill: "var(--preto)", fontSize: 12, fontWeight: 700 }}>
            break-even · mês {be}
          </text>
        </>
      ) : null}
      <text x={W - MR} y={H - 10} textAnchor="end">
        meses
      </text>
    </svg>
  );
}
