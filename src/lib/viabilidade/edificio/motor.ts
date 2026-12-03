/**
 * Motor de cálculo do Estudo de Viabilidade de incorporação vertical (edifício).
 *
 * Port fiel de `referencia/prototipo-viabilidade.html` (que por sua vez reproduz a planilha ECO-EVF-09).
 * Funções puras, sem tela. NÃO altere a lógica sem atualizar o protótipo: os testes comparam os dois
 * resultado a resultado (tests/viabilidade/edificio-motor.test.ts).
 */

export const N = 180; // meses simulados
const EPS = 1e-6;

export type Velocidade = "lento" | "base" | "rapido";
export type Variacao = "base" | "ot" | "pe";
export type Cenario = { venda: Velocidade; custo: Variacao; preco: Variacao };

/** Premissas já consolidadas que o motor recebe (ver `params` em premissas.ts). */
export type Premissas = {
  areaVenda: number;
  preco: number;
  custoObraBase: number;
  varCustoOt: number;
  varCustoPe: number;
  varPreco: number;
  lanc: number;
  obra: number;
  durLento: number;
  durBase: number;
  durRapido: number;
  entrada: number;
  parcelas: number;
  reforcos: number;
  chaves: number;
  pos: number;
  posMeses: number;
  ipca: number;
  atualiz: number;
  pctFundo: number;
  fundoJuros: number;
  fundoLimite: number;
  fundoCarencia: number;
  scpJuros: number;
  scpCarencia: number;
  scpPrazo: number;
  scpPrimeiro: number;
  scpContagem: "1o" | "cada";
  quitarFundo: boolean;
  mktLanc: number;
  mkt: number;
  taxaAdm: number;
  taxasPct: number;
  aporteEf: number;
  tmaAA: number;
  preObra: number;
  infra: number;
  admObra: number;
  impostos: number;
  corretagem: number;
  fundoPos: number;
  permutaFin: number;
  descTaxa: boolean;
  vpTerreno: number;
  /** Só para testes de comparação com a planilha antiga. */
  _legadoPos?: boolean;
};

export function curvaVenda(tipo: Velocidade, dur: number): number[] {
  // pesos iguais aos da aba "Cenários de Venda": Lento m^1,5*(D-m+1)^0,6 · Base m*(D-m+1) · Rápido m^0,6*(D-m+1)^1,5
  const a = { lento: [1.5, 0.6], base: [1, 1], rapido: [0.6, 1.5] }[tipo];
  const w = [0];
  let tot = 0;
  for (let m = 1; m <= 60; m++) {
    const v = m <= dur ? Math.pow(m, a[0]) * Math.pow(dur - m + 1, a[1]) : 0;
    w.push(v);
    tot += v;
  }
  return w.map((v) => (tot ? v / tot : 0)); // índice = mês (1..60)
}

export function curvaObra(dur: number): number[] {
  // curva-S: m^2 * (D-m+1)^1,5
  const w = [0];
  let tot = 0;
  for (let m = 1; m <= 60; m++) {
    const v = m <= dur ? m * m * Math.pow(dur - m + 1, 1.5) : 0;
    w.push(v);
    tot += v;
  }
  return w.map((v) => (tot ? v / tot : 0));
}

export function irr(cf: number[]): number | null {
  const f = (r: number) => {
    let s = 0;
    for (let t = 0; t < cf.length; t++) s += cf[t] / Math.pow(1 + r, t);
    return s;
  };
  let lo = -0.5;
  let hi = 1.5;
  let flo = f(lo);
  const fhi = f(hi);
  if (!isFinite(flo) || !isFinite(fhi) || flo * fhi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (flo * fm <= 0) hi = mid;
    else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

export function mirr(cf: number[], fin: number, rei: number): number | null {
  const T = cf.length - 1;
  let fv = 0;
  let pv = 0;
  for (let t = 0; t <= T; t++) {
    if (cf[t] > 0) fv += cf[t] * Math.pow(1 + rei, T - t);
    else if (cf[t] < 0) pv += cf[t] / Math.pow(1 + fin, t);
  }
  if (fv <= 0 || pv >= 0) return null;
  return Math.pow(fv / -pv, 1 / T) - 1;
}

export function npv(rate: number, cf: number[]): number {
  let s = 0;
  for (let t = 0; t < cf.length; t++) s += cf[t] / Math.pow(1 + rate, t);
  return s;
}

export type Resultado = ReturnType<typeof simular>;

export function simular(p: Premissas, sc: Cenario) {
  const durV = { lento: p.durLento, base: p.durBase, rapido: p.durRapido }[sc.venda];
  const mPreco = { base: 1, ot: 1 + p.varPreco, pe: 1 - p.varPreco }[sc.preco];
  const mCusto = { base: 1, ot: 1 + p.varCustoOt, pe: 1 + p.varCustoPe }[sc.custo];
  const VGV = p.areaVenda * p.preco * mPreco;
  const custoObra = p.custoObraBase * mCusto;
  const s = curvaVenda(sc.venda, durV);
  const cv = curvaObra(p.obra);
  const C9 = p.lanc;
  const C10 = p.obra;
  const C11 = C9 + C10;
  const corr = p.ipca + p.atualiz;
  const preObra = p.preObra;
  const I17 = preObra * p.aporteEf;
  const T = Math.round(p.scpPrazo);
  const cap = p.fundoLimite;
  const i = p.scpJuros;
  const corr1 = Math.pow(1 + i, T);

  // ---------- recebíveis ----------
  const sv = (j: number) => (j >= 1 && j <= 60 ? s[j] : 0);
  const D = [0];
  const B = [0];
  const Cp = [0];
  for (let m = 1; m <= N; m++) {
    let b = p.entrada * sv(m) * VGV;
    if (m <= C11) {
      let sp = 0;
      let sr = 0;
      for (let j = 1; j < m && j < C11; j++) sp += sv(j) / (C11 - j);
      b += p.parcelas * VGV * sp;
      for (let j = 1; j < m && j < C11; j++) {
        const d = m - j;
        const k = Math.floor((C11 - j) / 12);
        if (d % 12 === 0 && k > 0) sr += sv(j) / k;
      }
      b += p.reforcos * VGV * sr;
    }
    if (m === C11) {
      let sa = 0;
      let sb = 0;
      for (let j = 1; j < C11; j++) {
        sa += sv(j);
        if (C11 - j < 12) sb += sv(j);
      }
      b += p.chaves * VGV * sa + p.reforcos * VGV * sb;
    }
    if (m >= C11) b += (p.parcelas + p.reforcos + p.chaves) * sv(m) * VGV;
    let c = 0;
    if (p.pos > 0 && p.posMeses > 0) {
      let denMax = 1;
      if (p._legadoPos) for (let j = 1; j <= 60; j++) denMax = Math.max(denMax, j + p.posMeses - (C11 >= j ? C11 : j));
      for (let j = 1; j <= 60; j++) {
        if (sv(j) <= 0) continue;
        const st = C11 >= j ? C11 : j; // pós-chaves começa no mês seguinte à entrega (ou à venda, se vendeu depois)
        if (p._legadoPos) {
          // comportamento da planilha antiga (só para testes de comparação)
          if (m >= st + 1 && m <= j + p.posMeses) c += ((p.pos * VGV * sv(j)) / denMax) * Math.pow(1 + corr, m - j);
        } else if (m >= st + 1 && m <= st + p.posMeses) {
          // N parcelas iguais após a entrega, corrigidas
          c += ((p.pos * VGV * sv(j)) / p.posMeses) * Math.pow(1 + corr, m - j);
        }
      }
    }
    B.push(b);
    Cp.push(c);
    D.push(b + c);
  }

  // ---------- custos e fluxo ----------
  const E = [0];
  const F = [0];
  const G = [0];
  const H = [0];
  const Iop = [0];
  const Rep = [0];
  let be: number | null = null;
  const pF = p.permutaFin || 0; // permuta financeira: % repassada ao terrenista
  const fee = p.descTaxa ? p.taxaAdm : 0;
  for (let m = 1; m <= N; m++) {
    const k2 = m - C9;
    const e = k2 >= 1 && k2 <= C10 ? cv[k2] * custoObra : 0;
    E.push(e);
    F.push(F[m - 1] + e);
    G.push(custoObra ? F[m] / custoObra : 0);
    let h = 0;
    if (m <= C9 && C9 > 0) h += (p.mktLanc * p.mkt * VGV) / C9;
    else if (m > C9 && m <= 2 * C9 && C9 > 0) h += ((1 - p.mktLanc) * p.mkt * VGV) / C9;
    if (m <= C11 && C11 > 0) h += ((p.taxaAdm + (p.taxasPct || 0)) * VGV) / C11; // taxas e custos gerais (% VGV) + taxa de incorporação, diluídas até a entrega
    if (m === 1) h += p.infra + (preObra - I17);
    h += p.admObra * e + p.impostos * D[m] + p.corretagem * sv(m) * VGV;
    if (m === C11) h += p.fundoPos * custoObra;
    const rep = pF * ((1 - p.impostos - fee) * D[m] - p.corretagem * sv(m) * VGV); // repasse líquido de imposto e corretagem
    Rep.push(rep);
    h += rep;
    H.push(h);
    Iop.push(Iop[m - 1] + D[m] - e - h);
    if (be === null && Iop[m] >= 0) be = m;
  }
  const C41 = Math.max(p.scpCarencia, be === null ? 0 : be);
  const limite = p.scpPrimeiro + T;

  // ---------- captação (Fundo / SCP) ----------
  const Q = [0];
  const U = [0];
  const V = [0];
  const W = [-I17];
  const Ka = [0];
  const Ra = [0];
  const Sa = [0];
  const Oa = [0];
  const Pa = [0];
  const Ta = [0];
  const Xa = [0];
  const posCaixa = [0];
  let sumK = 0;
  let sumR = 0;
  let sumS = 0;
  let sumO = 0;
  let picoExp = 0;
  let mesFundo: number | null = null;
  let mesQuitSCP: number | null = null;
  for (let m = 1; m <= N; m++) {
    const op = D[m] - E[m] - H[m];
    const Kj = Q[m - 1] * p.fundoJuros;
    const L = V[m - 1] + op - Kj;
    const M = Math.max(0, -L);
    const Nn = Math.max(0, L);
    const Rj = U[m - 1] * i;
    const bal = U[m - 1] + Rj;
    const fundoOn = G[m] >= p.pctFundo;
    const fun = p.quitarFundo && fundoOn;
    let X: number;
    if (p.scpContagem === "cada") {
      if (fun) X = bal;
      else {
        const due = m - T >= 1 ? Sa[m - T] * corr1 : 0;
        X = bal - due < 0.5 ? bal : due;
      }
      if (X < EPS) X = 0;
    } else {
      X = (m >= limite || fun) && bal > EPS ? bal : 0;
    }
    const F1 = fundoOn ? Math.min(M, Math.max(0, cap - Q[m - 1])) : 0;
    const Pj = m >= p.fundoCarencia ? Math.min(Nn, Q[m - 1]) : 0;
    const extra = X > 0 ? Math.min(Math.max(0, X - Math.max(0, Nn - Pj)), Math.max(0, cap - Q[m - 1] - F1)) : 0;
    const Oj = F1 + extra;
    const Sj = M - F1;
    const Tj =
      X > 0
        ? Math.min(X, Math.max(0, Nn - Pj) + extra)
        : m >= C41 && p.scpContagem !== "cada"
          ? Math.min(Math.max(0, Nn - Pj), bal)
          : 0;
    let Qj = Q[m - 1] + Oj - Pj;
    let Uj = U[m - 1] + Rj + Sj - Tj;
    if (Math.abs(Qj) < EPS) Qj = 0;
    if (Math.abs(Uj) < EPS) Uj = 0;
    const pre = L + Oj + Sj - Pj - Tj;
    const dist = Qj === 0 && Uj === 0 && m >= C11 ? Math.max(0, pre) : 0;
    Q.push(Qj);
    U.push(Uj);
    V.push(pre - dist);
    W.push(dist);
    Ka.push(Kj);
    Ra.push(Rj);
    Sa.push(Sj);
    Oa.push(Oj);
    Pa.push(Pj);
    Ta.push(Tj);
    Xa.push(X);
    sumK += Kj;
    sumR += Rj;
    sumS += Sj;
    sumO += Oj;
    if (mesFundo === null && fundoOn) mesFundo = m;
    if (U[m - 1] > EPS && Uj === 0) mesQuitSCP = m;
    posCaixa.push(-(Qj + Uj));
    picoExp = Math.max(picoExp, Qj + Uj);
  }

  let rec = 0;
  let sE = 0;
  let sH = 0;
  for (let k = 1; k <= N; k++) {
    rec += D[k];
    sE += E[k];
    sH += H[k];
  }
  const custoFin = sumK + sumR;
  const custoTotal = I17 + sE + sH + custoFin;
  const lucro = rec - custoTotal;
  let repTot = 0;
  const ft = [-(p.vpTerreno || 0)];
  for (let k = 1; k <= N; k++) {
    repTot += Rep[k];
    ft.push(Rep[k]);
  }
  const tirT = pF > 0 && p.vpTerreno > 0 ? irr(ft) : null;
  const tirM = irr(W);
  const tma = Math.pow(1 + p.tmaAA, 1 / 12) - 1;
  const mt = mirr(W, tma, tma);
  let lastPos = 0;
  for (let k = 1; k <= N; k++) if (D[k] > 0 || W[k] > 0) lastPos = k;
  // exposição de caixa: maior saldo devedor (Fundo + SCP) em algum mês
  const fluxoAcum: number[] = [];
  let acc = 0;
  for (let k = 0; k <= N; k++) {
    acc += W[k];
    fluxoAcum.push(acc);
  }
  let payback: number | null = null;
  for (let k = 1; k <= N; k++)
    if (fluxoAcum[k] >= 0 && fluxoAcum[0] < 0) {
      payback = k;
      break;
    }
  return {
    sc,
    VGV,
    custoObra,
    vgvRecebido: rec,
    I17,
    capSCP: sumS,
    capFundo: sumO,
    jurosSCP: sumR,
    jurosFundo: sumK,
    custoFin,
    construcao: sE,
    outros: sH,
    custoTotal,
    lucro,
    margem: rec ? lucro / (rec * (1 - pF)) : 0,
    repasse: repTot,
    tirTerrM: tirT,
    tirTerrA: tirT === null ? null : Math.pow(1 + tirT, 12) - 1,
    retornoNom: I17 ? lucro / I17 : null,
    tirM,
    tirA: tirM === null ? null : Math.pow(1 + tirM, 12) - 1,
    vpl: npv(tma, W),
    mtirM: mt,
    mtirA: mt === null ? null : Math.pow(1 + mt, 12) - 1,
    picoExp,
    breakEven: be,
    mesFundo,
    mesQuitSCP,
    payback,
    mesFinal: lastPos,
    tma,
    serie: { Rep, D, E, H, W, Q, U, S: Sa, O: Oa, X: Xa, V, G, fluxoAcum, Iop },
  };
}

export const VELOCIDADES: Velocidade[] = ["lento", "base", "rapido"];
export const VARIACOES: Variacao[] = ["base", "ot", "pe"];

/** Os 27 cenários, na ordem venda × custo × preço (índice = venda*9 + custo*3 + preço). */
export function matriz27(p: Premissas): Resultado[] {
  const out: Resultado[] = [];
  for (const venda of VELOCIDADES)
    for (const custo of VARIACOES) for (const preco of VARIACOES) out.push(simular(p, { venda, custo, preco }));
  return out;
}

export const indiceCenario = (s: Cenario) =>
  VELOCIDADES.indexOf(s.venda) * 9 + VARIACOES.indexOf(s.custo) * 3 + VARIACOES.indexOf(s.preco);
export const cenarioDoIndice = (i: number): Cenario => ({
  venda: VELOCIDADES[Math.floor(i / 9)],
  custo: VARIACOES[Math.floor(i / 3) % 3],
  preco: VARIACOES[i % 3],
});
