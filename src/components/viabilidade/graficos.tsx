/** Gráficos em SVG feitos à mão (port de `chart` e `stack` do protótipo). */
import { ylab } from "@/lib/viabilidade/formato";
import e from "./viabilidade.module.css";

function escala(max: number, min: number) {
  const span = max - min || 1;
  const raw = span / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  const st = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / st) * st;
  const hi = Math.ceil(max / st) * st;
  const t: number[] = [];
  for (let v = lo; v <= hi + st / 2; v += st) t.push(v);
  return { lo, hi, t };
}

const W = 760;
const L = 58;
const R = 14;
const T = 12;
const B = 28;
// Coordenadas com uma casa: servidor e navegador chegam a valores que diferem na última casa decimal,
// e o SVG precisa sair igual dos dois lados para a hidratação não reclamar.
const r1 = (v: number) => Math.round(v * 10) / 10;

function Eixos({
  H,
  Y,
  X,
  ticks,
  h,
  zeroForte,
}: {
  H: number;
  Y: (v: number) => number;
  X: (i: number) => number;
  ticks: number[];
  h: number;
  zeroForte: boolean;
}) {
  const meses: number[] = [];
  for (let i = 0; i <= H; i += H > 60 ? 12 : 6) meses.push(i);
  return (
    <>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--cinza-200)" strokeWidth={zeroForte && v === 0 ? 1.6 : 0.6} />
          <text x={L - 6} y={Y(v) + 4} textAnchor="end">
            {ylab(v)}
          </text>
        </g>
      ))}
      {meses.map((i) => (
        <text key={i} x={X(i)} y={h - 8} textAnchor="middle">
          {i}
        </text>
      ))}
      <text x={L} y={h - 8} textAnchor="end" dx={-6} style={{ fontSize: 10 }}>
        mês
      </text>
    </>
  );
}

export function GraficoLinhas({
  series,
  H,
  rotulo,
}: {
  series: { v: number[]; cor: string; area?: boolean }[];
  H: number;
  rotulo: string;
}) {
  const h = 250;
  const n = H + 1;
  const todos = series.flatMap((s) => s.v.slice(0, n));
  const sc = escala(Math.max(...todos, 0), Math.min(...todos, 0));
  const X = (i: number) => r1(L + ((W - L - R) * i) / Math.max(1, H));
  const Y = (v: number) => r1(T + (h - T - B) * (1 - (v - sc.lo) / (sc.hi - sc.lo)));
  return (
    <svg className={e.grafico} viewBox={`0 0 ${W} ${h}`} role="img" aria-label={rotulo}>
      <Eixos H={H} X={X} Y={Y} ticks={sc.t} h={h} zeroForte />
      {series.map((se, k) => {
        const pts = se.v.slice(0, n).map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
        const ultimo = se.v[n - 1];
        return (
          <g key={k}>
            {se.area ? (
              <polygon points={`${X(0)},${Y(0)} ${pts.join(" ")} ${X(n - 1)},${Y(0)}`} fill={se.cor} fillOpacity={0.16} />
            ) : null}
            <polyline points={pts.join(" ")} fill="none" stroke={se.cor} strokeWidth={2} strokeLinejoin="round" />
            <circle cx={X(n - 1)} cy={Y(ultimo)} r={3.5} fill={se.cor} />
          </g>
        );
      })}
    </svg>
  );
}

/** Duas séries empilhadas: `a` por cima de `b`. */
export function GraficoPilha({
  a,
  b,
  H,
  rotulo,
  corA,
  corB,
}: {
  a: number[];
  b: number[];
  H: number;
  rotulo: string;
  corA: string;
  corB: string;
}) {
  const h = 230;
  const n = H + 1;
  const tot: number[] = [];
  let mx = 0;
  for (let i = 0; i < n; i++) {
    tot.push(a[i] + b[i]);
    mx = Math.max(mx, tot[i]);
  }
  const sc = escala(mx || 1, 0);
  const X = (i: number) => r1(L + ((W - L - R) * i) / Math.max(1, H));
  const Y = (v: number) => r1(T + (h - T - B) * (1 - v / sc.hi));
  const pa: string[] = [];
  const pb: string[] = [];
  for (let k = 0; k < n; k++) {
    pa.push(`${X(k).toFixed(1)},${Y(b[k]).toFixed(1)}`);
    pb.push(`${X(k).toFixed(1)},${Y(tot[k]).toFixed(1)}`);
  }
  return (
    <svg className={e.grafico} viewBox={`0 0 ${W} ${h}`} role="img" aria-label={rotulo}>
      <Eixos H={H} X={X} Y={Y} ticks={sc.t} h={h} zeroForte={false} />
      <polygon points={`${X(0)},${Y(0)} ${pa.join(" ")} ${X(n - 1)},${Y(0)}`} fill={corB} fillOpacity={0.55} />
      <polygon points={`${pa.join(" ")} ${[...pb].reverse().join(" ")}`} fill={corA} fillOpacity={0.8} />
    </svg>
  );
}

/** Barras por ano (positivas e negativas) com linha opcional do acumulado (port de `chartBars` do estudo hoteleiro). */
export function GraficoBarras({
  barras,
  linha,
  rotulos,
  rotulo,
}: {
  barras: number[];
  linha?: number[];
  rotulos: string[];
  rotulo: string;
}) {
  const h = 260;
  const n = rotulos.length;
  const todos = [...barras, ...(linha ?? []), 0];
  const sc = escala(Math.max(...todos), Math.min(...todos));
  const bw = (W - L - R) / Math.max(1, n);
  const X = (i: number) => r1(L + bw * (i + 0.5));
  const Y = (v: number) => r1(T + (h - T - B) * (1 - (v - sc.lo) / (sc.hi - sc.lo)));
  return (
    <svg className={e.grafico} viewBox={`0 0 ${W} ${h}`} role="img" aria-label={rotulo}>
      {sc.t.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--cinza-200)" strokeWidth={v === 0 ? 1.6 : 0.6} />
          <text x={L - 6} y={Y(v) + 4} textAnchor="end">
            {ylab(v)}
          </text>
        </g>
      ))}
      {barras.map((v, i) => {
        const y0 = Y(0);
        const y1 = Y(v);
        return (
          <g key={i}>
            <rect
              x={r1(X(i) - bw * 0.32)}
              width={r1(bw * 0.64)}
              y={Math.min(y0, y1)}
              height={Math.max(1, r1(Math.abs(y1 - y0)))}
              fill={v < 0 ? "var(--c3)" : "var(--c2)"}
            >
              <title>{`${rotulos[i]}: ${ylab(v)}`}</title>
            </rect>
            <text x={X(i)} y={h - 10} textAnchor="middle">
              {rotulos[i]}
            </text>
          </g>
        );
      })}
      {linha ? (
        <>
          <polyline points={linha.map((v, i) => `${X(i)},${Y(v)}`).join(" ")} fill="none" stroke="var(--c1)" strokeWidth={2.2} />
          {linha.map((v, i) => (
            <circle key={i} cx={X(i)} cy={Y(v)} r={3} fill="var(--c1)" />
          ))}
        </>
      ) : null}
    </svg>
  );
}
