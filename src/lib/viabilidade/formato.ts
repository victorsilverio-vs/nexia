/** Formatação dos números dos estudos de viabilidade (igual ao protótipo). */
const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

const vazio = (v: number | null | undefined): v is null | undefined => v == null || !isFinite(v);

export function brl(v: number | null | undefined): string {
  return vazio(v) ? "—" : (v < 0 ? "−" : "") + "R$ " + nf0.format(Math.abs(Math.round(v)));
}

export function mi(v: number | null | undefined): string {
  if (vazio(v)) return "—";
  const a = Math.abs(v);
  const s = v < 0 ? "−" : "";
  return a >= 1e6
    ? s + "R$ " + (a / 1e6).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " Mi"
    : a >= 1e3
      ? s + "R$ " + nf0.format(a / 1e3) + " mil"
      : s + "R$ " + nf0.format(a);
}

export function pc(v: number | null | undefined, d = 1): string {
  return vazio(v) ? "—" : (v * 100).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }) + "%";
}

export function num(v: number | null | undefined, d = 0): string {
  return vazio(v) ? "—" : v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
}

/** Rótulo curto de eixo de gráfico (ex.: "1,2 Mi", "350 mil"). */
export function ylab(v: number): string {
  const a = Math.abs(v);
  return (
    (v < 0 ? "−" : "") +
    (a >= 1e6
      ? (a / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " Mi"
      : a >= 1e3
        ? nf0.format(a / 1e3) + " mil"
        : nf0.format(a))
  );
}

/** Valor de campo para exibir (porcentagens guardadas como fração aparecem ×100). */
export function paraCampo(v: number | null | undefined, tipo: "money" | "num" | "int" | "pct" | "ano", dec = 2): string {
  if (v == null || isNaN(v)) return "";
  if (tipo === "ano") return String(v);
  const x = tipo === "pct" ? v * 100 : v;
  return x.toLocaleString("pt-BR", { maximumFractionDigits: dec });
}

/** Lê o que a pessoa digitou (aceita "1.234,56", "1234.5", "1.000.000"). Igual a `parseIn` do protótipo. */
export function doCampo(s: string, tipo: "money" | "num" | "int" | "pct" | "ano"): number {
  s = String(s).trim();
  if (s === "") return 0;
  let n: number;
  if (s.indexOf(",") >= 0) n = Number(s.replace(/\./g, "").replace(",", "."));
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) n = Number(s.replace(/\./g, ""));
  else n = Number(s);
  if (!isFinite(n)) n = 0;
  return tipo === "pct" ? n / 100 : n;
}

/** Valor em reais ou dólares, curto (ex.: "R$ 12,3 mi", "US$ 1,25 bi"), como no estudo hoteleiro. */
export function moeda(v: number | null | undefined, usd = false): string {
  if (vazio(v)) return "—";
  const a = Math.abs(v);
  const s = v < 0 ? "−" : "";
  const p = usd ? "US$ " : "R$ ";
  return a >= 1e9
    ? s + p + (a / 1e9).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " bi"
    : a >= 1e6
      ? s + p + (a / 1e6).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " mi"
      : a >= 1e3
        ? s + p + nf0.format(a / 1e3) + " mil"
        : s + p + nf0.format(a);
}

/** Múltiplo (ex.: "1,85×"). */
export function vezes(v: number | null | undefined): string {
  return vazio(v) ? "—" : num(v, 2) + "×";
}
