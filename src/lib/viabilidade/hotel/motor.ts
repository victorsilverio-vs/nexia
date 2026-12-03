/**
 * Motor de viabilidade hoteleira — port fiel de `referencia/prototipo-viabilidade-hotel.html`
 * (réplica da planilha HOTEL-EVF-10 do Ecossistema VS: Premissas, Terreno, C1_Renda, C2_Multipropriedade,
 * Expansao_Lotes, Financiamento, Sensibilidade). Modelo anual, valores nominais, funções puras.
 * NÃO altere a lógica sem atualizar o protótipo: tests/viabilidade/hotel-motor.test.ts compara os dois.
 */

export type Moeda = "brl" | "usd";
export type IdCenario = "c1b" | "c1s" | "c2a" | "c2b";

export type Tipologia = { n: string; mix: number; a: number; fab: number; fcub: number; ffe: number; diaria: number };
export type AreaComum = { n: string; area: number; fcub: number };
export type ItemInfra = { n: string; v: number };
export type LoteExpansao = { n: string; area: number; qtd: number; preco: number };
type Par = [number, number];

/** Premissas do hotel (mesmas chaves do protótipo). Percentuais como fração (0,04 = 4%). */
export type EstudoHotel = {
  nome: string;
  local: string;
  resp: string;
  exemplo: boolean;
  macro: {
    ano1: number;
    impl: number;
    fx0: number;
    ipca: number;
    infUS: number;
    desv: number;
    moedaInv: Moeda;
    irRem: number;
    irGC: number;
    capRate: number;
    taxaDesc: number;
  };
  terreno: { preco: number; parcelas: number; intervalo: number; edificavel: number };
  cub: number;
  chaves: number;
  tip: Tipologia[];
  comuns: AreaComum[];
  infra: ItemInfra[];
  capex: { ffeComum: number; proj: number; preAb: number; taxaTec: number; cont: number; crono: number[][] };
  op: {
    occ: Par;
    fat: Par;
    ab: Par;
    out: Par;
    custos: Par;
    ramp1: number;
    ramp2: number;
    dias: number;
    b1: number;
    b2: number;
    ffe: number;
    seg: number;
    irpj: number;
    dep1: number;
    dep2: number;
  };
  trib: {
    cbs: number;
    ibs: number;
    red: number;
    iss: number;
    compras: number;
    credCapex: number;
    ini: number;
    pleno: number;
    ret: number;
  };
  mp: {
    on: boolean;
    cotas: number;
    preco: number[];
    pA: number[];
    pB: number[];
    com: number;
    mkt: number;
    dist: number;
    ent: number;
    prazo: number;
    juros: number;
    clube: number;
    curva: number[];
  };
  exp: {
    on: boolean;
    areaResort: number;
    comuns: number;
    urb: number;
    proj: number;
    cont: number;
    com: number;
    mkt: number;
    ret: number;
    dist: number;
    ent: number;
    prazo: number;
    juros: number;
    lotes: LoteExpansao[];
    vendas: number[];
    obra: number[];
    casasPct: number;
    casaArea: number[];
    casaPreco: number;
    casaCusto: number;
    casaProj: number;
    casaMkt: number;
    resOn: number;
    resN: number;
    resArea: number;
    resPreco: number;
    resFator: number;
    resCusto: number;
    resProj: number;
    resCom: number;
    resMkt: number;
    resTrib: number;
    resDist: number;
    resVendas: number[];
    resObra: number[];
  };
  div: {
    pct: number;
    juros: number;
    car: number;
    ultimo: number;
    prazo: number;
    cap: number;
    sweep: number;
    fee: number;
    gu: number;
    moeda: Moeda;
  };
  sel: { cen: IdCenario; exp: boolean; div: boolean };
};

export function irr(cf: number[]): number | null {
  const f = (r: number) => {
    let s = 0;
    for (let t = 0; t < cf.length; t++) s += cf[t] / Math.pow(1 + r, t);
    return s;
  };
  let pos = false;
  let neg = false;
  cf.forEach((v) => {
    if (v > 0) pos = true;
    if (v < 0) neg = true;
  });
  if (!pos || !neg) return null;
  let lo = -0.99;
  let hi = 5;
  let flo = f(lo);
  const fhi = f(hi);
  if (!isFinite(flo) || !isFinite(fhi) || flo * fhi > 0) return null;
  for (let i = 0; i < 300; i++) {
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
export function npvXL(rate: number, cf: number[]): number {
  let s = 0;
  for (let t = 0; t < cf.length; t++) s += cf[t] / Math.pow(1 + rate, t + 1);
  return s;
}
function sum(a: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] || 0;
  return s;
}
/** Vetor indexado de 1 a n (posição 0 sem uso). */
function zeros(n: number): number[] {
  const a: number[] = [];
  for (let i = 0; i <= n; i++) a.push(0);
  return a;
}
export function cumul(a: number[]): number[] {
  const o = [0];
  let s = 0;
  for (let i = 1; i < a.length; i++) {
    s += a[i];
    o.push(s);
  }
  return o;
}
function multiple(cf: number[]): number | null {
  let p = 0;
  let n = 0;
  cf.forEach((v) => {
    if (v > 0) p += v;
    else n -= v;
  });
  return n > 0 ? p / n : null;
}
function rnd(x: number): number {
  return Math.round(x + 1e-9 * Math.sign(x));
}

/* ---------- quantidades derivadas da aba Premissas ---------- */
export function derivar(S: EstudoHotel) {
  const cub = S.cub;
  const d = {
    tip: [] as { u: number; ab: number; cm2: number; obra: number; ffe: number; diaria: number }[],
    un: 0,
    areaBruta: 0,
    obraUH: 0,
    ffeUH: 0,
    diariaMedia: 0,
    mix: 0,
    areaComum: 0,
    obraComum: 0,
    infra: 0,
    cx: { obraUH: 0, obraComum: 0, infra: 0, ffeUH: 0, ffeComum: 0, projetos: 0, preAb: 0, taxaTec: 0, cont: 0 },
    capex: 0,
    areaConst: 0,
    ocupTerreno: 0,
    dep25: 0,
    dep10: 0,
  };
  S.tip.forEach((t) => {
    const u = rnd(S.chaves * (t.mix || 0));
    const ab = u * (t.a || 0) * (t.fab || 0);
    const cm2 = (t.fcub || 0) * cub;
    d.tip.push({ u, ab, cm2, obra: ab * cm2, ffe: u * (t.ffe || 0), diaria: t.diaria || 0 });
    d.un += u;
    d.areaBruta += ab;
    d.obraUH += ab * cm2;
    d.ffeUH += u * (t.ffe || 0);
  });
  d.diariaMedia = d.un ? d.tip.reduce((s, t) => s + t.u * t.diaria, 0) / d.un : 0;
  d.mix = sum(S.tip.map((t) => t.mix || 0));
  d.areaComum = 0;
  d.obraComum = 0;
  S.comuns.forEach((c) => {
    d.areaComum += c.area || 0;
    d.obraComum += (c.area || 0) * (c.fcub || 0) * cub;
  });
  d.infra = sum(S.infra.map((x) => x.v || 0));
  const C = S.capex;
  const base = d.obraUH + d.obraComum + d.infra;
  d.cx = {
    obraUH: d.obraUH,
    obraComum: d.obraComum,
    infra: d.infra,
    ffeUH: d.ffeUH,
    ffeComum: C.ffeComum || 0,
    projetos: base * (C.proj || 0),
    preAb: S.chaves * (C.preAb || 0),
    taxaTec: S.chaves * (C.taxaTec || 0),
    cont: (base + d.ffeUH + (C.ffeComum || 0)) * (C.cont || 0),
  };
  const x = d.cx;
  d.capex = x.obraUH + x.obraComum + x.infra + x.ffeUH + x.ffeComum + x.projetos + x.preAb + x.taxaTec + x.cont;
  d.areaConst = d.areaBruta + d.areaComum;
  d.ocupTerreno = S.terreno.edificavel > 0 ? d.areaConst / S.terreno.edificavel : 0;
  d.dep25 = d.capex ? (x.obraUH + x.obraComum + x.infra + x.projetos + x.cont) / d.capex : 0;
  d.dep10 = d.capex ? (x.ffeUH + x.ffeComum) / d.capex : 0;
  return d;
}
export type Derivados = ReturnType<typeof derivar>;

export type Hotel = {
  RB: number[];
  NOI: number[];
  DEP: number[];
  FO: number[];
  SEG: number[];
  OCC: number[];
  DIA: number[];
  saldo: number;
};
export type Investidor = {
  proj: number[];
  inv: number[];
  invU: number[];
  acc: number[];
  tirProj: number | null;
  tirInv: number | null;
  mult: number | null;
  lucro: number;
  n: number;
};
export type Divida = {
  on: boolean;
  contratada: number;
  saldoMax: number;
  saldo: number[];
  serv: number[];
  fd: number[];
  eco: number[];
  des: number[];
  ltc: number;
  ltv: number | null;
  dy: number | null;
  dscrMin: number | null;
  dscrMed: number | null;
  dscrHotel: number | null;
  ocupEq: number | null;
  capMax: number;
  tir: number | null;
  mult: number | null;
  lucro: number;
  vpl: number;
  payback: number | null;
  inv: Investidor;
  cum: number[];
};
export type CenarioHotel = {
  id: IdCenario;
  h: Hotel;
  sem: Investidor;
  com: Investidor;
  div: Divida;
  venda: number[];
  pre: number[];
  preX: number[];
  exposicao: number;
  receitaEstab: number;
  noiEstab: number;
  foEstab: number;
  mensalEstab: number;
  diariaEstab: number;
  occEstab: number;
  vpl: number;
  rend: number | null;
  unidadesHotel: number;
  vendidas?: number;
  cotas?: number;
  vgv?: number;
  multi?: number[];
  resultadoMulti?: number;
  retidas?: number;
};
export type Expansao = {
  on: boolean;
  areaBruta: number;
  areaVend: number;
  lotes: number;
  casas: number;
  res: number;
  vgvLotes: number;
  vgvCasas: number;
  vgvRes: number;
  vgv: number;
  resLotes: number;
  resCasas: number;
  resRes: number;
  resultado: number;
  margem: number;
  expMax: number;
  vgv26: number;
  flow: number[];
};

/* ---------- motor ---------- */
export function calcular(S: EstudoHotel) {
  const M = S.macro;
  const impl = Math.max(1, Math.round(M.impl));
  const H = impl + 10;
  const stab = impl + 3;
  const desv = M.desv;
  const d = derivar(S);
  let y: number;
  const I = zeros(H);
  const FX = zeros(H);
  const SH = zeros(H);
  const OPY = zeros(H);
  const CIV = zeros(H);
  for (y = 1; y <= H; y++) {
    I[y] = Math.pow(1 + M.ipca, y);
    FX[y] = M.fx0 * Math.pow(((1 + M.ipca) / (1 + M.infUS)) * (1 + desv), y);
    CIV[y] = M.ano1 + y - 1;
    const T = S.trib;
    SH[y] = CIV[y] >= T.pleno ? 1 : CIV[y] >= T.ini ? (CIV[y] - T.ini + 1) / 10 : 0;
    OPY[y] = Math.max(0, y - impl);
  }
  const usd = M.moedaInv === "usd";
  const fxI = usd ? FX : I.map(() => 1);
  const fxD = S.div.moeda === "usd" ? FX : I.map(() => 1);
  const irRem = usd ? M.irRem : 0;

  // terreno (meses → ano do estudo)
  const TER = zeros(H);
  const te = S.terreno;
  const np = Math.max(1, Math.round(te.parcelas || 1));
  const iv = Math.max(1, Math.round(te.intervalo || 1));
  for (let m = 1; m <= H * 12; m++) if ((m - 1) % iv === 0 && (m - 1) / iv < np) TER[Math.ceil(m / 12)] -= te.preco / np;

  // CAPEX corrigido (cronograma de 5 anos)
  const x = d.cx;
  const cr = S.capex.crono;
  const CAPEX = zeros(H);
  for (y = 1; y <= H; y++) {
    const yy = y;
    const s = (r: number) => (yy <= 5 ? cr[r][yy - 1] || 0 : 0);
    CAPEX[y] =
      -(
        (x.projetos + x.taxaTec) * s(0) +
        (x.obraUH + x.obraComum + x.infra + x.cont) * s(1) +
        (x.ffeUH + x.ffeComum) * s(2) +
        x.preAb * s(3)
      ) * I[y];
  }
  const capexTot = sum(CAPEX);
  const capex2026 = d.capex;

  const O = S.op;
  const Tb = S.trib;
  function hotel(
    units: number,
    diaria2026: number,
    occ: number,
    fat: number,
    ab: number,
    out: number,
    custos: number,
    frac: number,
  ): Hotel {
    const r: Hotel = {
      RB: zeros(H),
      NOI: zeros(H),
      DEP: zeros(H),
      FO: zeros(H),
      SEG: zeros(H),
      OCC: zeros(H),
      DIA: zeros(H),
      saldo: 0,
    };
    let saldo = 0;
    const depAnual = capexTot * frac * (d.dep25 * O.dep1 + d.dep10 * O.dep2);
    for (let y = 1; y <= H; y++) {
      const op = OPY[y];
      const un = op > 0 ? units * O.dias : 0;
      const oc = op === 0 ? 0 : (op === 1 ? O.ramp1 : op === 2 ? O.ramp2 : 1) * occ;
      const dia = op > 0 ? diaria2026 * fat * I[y] : 0;
      const hosp = un * oc * dia;
      const RB = hosp * (1 + ab + out);
      const ibs = -RB * (1 - Tb.red) * (Tb.cbs + Tb.ibs * SH[y]);
      const iss = -RB * Tb.iss * (1 - SH[y]);
      const RL = RB + ibs + iss;
      const GOP = RL - RB * custos;
      const seg = -(op > 0 ? capex2026 * frac * O.seg * I[y] : 0);
      const cred = RB * Tb.compras * (Tb.cbs + Tb.ibs * SH[y]);
      const gen = -CAPEX[y] * Tb.credCapex * frac;
      const used = Math.min(saldo + gen, Math.max(0, -ibs - cred));
      saldo = saldo + gen - used;
      const NOI = GOP - RL * O.b1 - GOP * O.b2 - RL * O.ffe + seg + cred + used;
      const dep = op > 0 ? depAnual : 0;
      const ir = -Math.max(0, NOI + dep) * O.irpj;
      r.RB[y] = RB;
      r.NOI[y] = NOI;
      r.DEP[y] = dep;
      r.FO[y] = NOI + ir;
      r.SEG[y] = seg;
      r.OCC[y] = oc;
      r.DIA[y] = dia;
    }
    return r;
  }
  function receb(V: number[], ent: number, prazo: number, juros: number) {
    const R = zeros(H);
    const f = (1 + M.ipca) * (1 + juros);
    for (let y = 1; y <= H; y++) {
      let v = V[y] * ent;
      for (let k = 1; k <= prazo && y - k >= 1; k++) v += ((V[y - k] * (1 - ent)) / prazo) * Math.pow(f, k);
      R[y] = v;
    }
    return R;
  }
  function curva(c: number[], y: number) {
    return y <= 8 ? c[y - 1] || 0 : 0;
  }

  // ---------- expansão ----------
  const E = S.exp;
  const EXP = zeros(H);
  const ex = { on: !!E.on } as Expansao;
  (function () {
    const areaBruta = Math.max(0, te.edificavel - E.areaResort);
    const areaVend = areaBruta * (1 - E.comuns);
    const comp = E.lotes.map((l, i) => (i === 2 ? (l.qtd || 0) * (1 - (E.resOn ? 1 : 0)) : l.qtd || 0));
    const vgv26 = E.lotes.reduce((s, l, i) => s + comp[i] * (l.area || 0) * (l.preco || 0), 0);
    const areaCasas = (comp[0] * E.casaArea[0] + comp[1] * E.casaArea[1] + comp[2] * E.casaArea[2]) * E.casasPct;
    const resArea = E.resOn ? E.resN * E.resArea : 0;
    const VL = zeros(H);
    const VC = zeros(H);
    const VR = zeros(H);
    let y: number;
    for (y = 1; y <= H; y++) {
      VL[y] = vgv26 * curva(E.vendas, y) * I[y];
      VC[y] = areaCasas * E.casaPreco * curva(E.vendas, y) * I[y];
      VR[y] = resArea * E.resPreco * curva(E.resVendas, y) * I[y];
    }
    const RL_ = receb(VL, E.ent, E.prazo, E.juros);
    const RC = receb(VC, E.ent, E.prazo, E.juros);
    const RR = receb(VR, E.ent, E.prazo, E.juros);
    const rl = zeros(H);
    const rc = zeros(H);
    const rr = zeros(H);
    for (y = 1; y <= H; y++) {
      rl[y] =
        RL_[y] -
        VL[y] * (E.com + E.mkt) -
        RL_[y] * (E.ret + E.dist) -
        areaBruta * E.urb * (1 + E.proj + E.cont) * curva(E.obra, y) * I[y];
      const c1 = y - 1 >= 1 ? curva(E.vendas, y - 1) : 0;
      const c2 = y - 2 >= 1 ? curva(E.vendas, y - 2) : 0;
      rc[y] =
        RC[y] -
        VC[y] * (E.com + E.casaMkt) -
        RC[y] * (E.ret + E.dist) -
        areaCasas * E.casaCusto * (1 + E.casaProj) * (0.5 * c1 + 0.5 * c2) * I[y];
      rr[y] =
        RR[y] -
        VR[y] * (E.resCom + E.resMkt) -
        RR[y] * (E.resTrib + E.resDist) -
        resArea * E.resFator * E.resCusto * (1 + E.resProj) * curva(E.resObra, y) * I[y];
      EXP[y] = ex.on ? rl[y] + rc[y] + rr[y] : 0;
    }
    ex.areaBruta = areaBruta;
    ex.areaVend = areaVend;
    ex.lotes = comp[0] + comp[1] + comp[2];
    ex.casas = rnd(ex.lotes * E.casasPct);
    ex.res = E.resOn ? E.resN : 0;
    ex.vgvLotes = sum(VL);
    ex.vgvCasas = sum(VC);
    ex.vgvRes = sum(VR);
    ex.vgv = ex.vgvLotes + ex.vgvCasas + ex.vgvRes;
    ex.resLotes = sum(rl);
    ex.resCasas = sum(rc);
    ex.resRes = sum(rr);
    ex.resultado = ex.resLotes + ex.resCasas + ex.resRes;
    ex.margem = ex.vgv ? ex.resultado / ex.vgv : 0;
    let acc = 0;
    let mn = 0;
    for (y = 1; y <= H; y++) {
      acc += rl[y] + rc[y] + rr[y];
      mn = Math.min(mn, acc);
    }
    ex.expMax = mn;
    ex.vgv26 = vgv26;
    ex.flow = rl.map((v, i) => v + rc[i] + rr[i]);
  })();

  // ---------- cenários operacionais ----------
  function investidor(pre: number[], venda: number[], nAnos?: number): Investidor {
    let acc = 0;
    const inv = zeros(H);
    const invU = zeros(H);
    const proj = zeros(H);
    const accA = zeros(H);
    for (let y = 1; y <= H; y++) {
      acc += pre[y];
      accA[y] = acc;
      proj[y] = pre[y] + venda[y];
      const irD = -Math.max(0, Math.min(pre[y], acc)) * irRem;
      const irG = -Math.max(0, venda[y] - Math.max(0, -acc)) * M.irGC;
      inv[y] = proj[y] + irD + irG;
      invU[y] = inv[y] / fxI[y];
    }
    const n = nAnos || H;
    const sl = (a: number[]) => a.slice(1, n + 1);
    return {
      proj,
      inv,
      invU,
      acc: accA,
      tirProj: irr(sl(proj)),
      tirInv: irr(sl(invU)),
      mult: multiple(sl(invU)),
      lucro: sum(sl(invU)),
      n,
    };
  }
  function divida(pre: number[], venda: number[], h: Hotel, sweep: number): Divida {
    const D = S.div;
    const ult = Math.max(1, Math.round(D.ultimo));
    const car = Math.round(D.car);
    const pz = Math.max(1, Math.round(D.prazo));
    const on = D.pct > 0;
    const des = zeros(H);
    let y: number;
    let j: number;
    for (y = 1; y <= H; y++) des[y] = on && y <= ult ? (D.pct * (-CAPEX[y] - TER[y])) / fxD[y] : 0;
    const tr: { k: number; end: number[] }[] = [];
    for (j = 1; j <= ult; j++) tr.push({ k: j, end: zeros(H) });
    const JU = zeros(H);
    const CAP = zeros(H);
    const AM = zeros(H);
    const SALDO = zeros(H);
    const SERV = zeros(H);
    const FD = zeros(H);
    const ECO = zeros(H);
    for (y = 1; y <= H; y++) {
      const yy = y;
      let startTot = 0;
      tr.forEach((t) => {
        startTot += t.end[yy - 1] || 0;
      });
      tr.forEach((t) => {
        const st = t.end[yy - 1] || 0;
        const ds = yy === t.k ? des[t.k] : 0;
        const ju = D.juros * (st + 0.5 * ds);
        const cp = yy <= ult && D.cap ? ju : 0;
        let am: number;
        if (yy === H) am = st;
        else {
          const sch = yy > t.k + car && yy <= t.k + car + pz ? (t.end[t.k + car] || 0) / pz : 0;
          const sw = yy > ult && startTot > 0 ? (((sweep * Math.max(0, pre[yy])) / fxD[yy]) * st) / startTot : 0;
          am = Math.min(st, Math.max(sch, sw));
        }
        t.end[yy] = st + ds + cp - am;
        JU[yy] += ju;
        CAP[yy] += cp;
        AM[yy] += am;
        SALDO[yy] += t.end[yy];
      });
      const pago = JU[y] - CAP[y];
      const fee = D.fee * des[y];
      const gu = (JU[y] * D.gu) / (1 - D.gu);
      SERV[y] = pago + AM[y] + fee + gu;
      FD[y] = (des[y] - SERV[y]) * fxD[y];
      ECO[y] = Math.min((pago + gu) * fxD[y], Math.max(0, h.NOI[y] + h.DEP[y])) * O.irpj;
    }
    const ap = zeros(H);
    for (y = 1; y <= H; y++) ap[y] = pre[y] + FD[y] + ECO[y];
    const r = investidor(ap, venda);
    const dscr: number[] = [];
    const dscrH: number[] = [];
    for (y = 1; y <= H; y++)
      if (y > ult && y < H && SERV[y] > 0) {
        dscr.push((pre[y] + ECO[y]) / (SERV[y] * fxD[y]));
        if (h.FO[y] !== 0) dscrH.push((h.FO[y] + ECO[y]) / (SERV[y] * fxD[y]));
      }
    const cum = cumul(r.invU);
    const mnC = Math.min(...cum.slice(1));
    const neg = cum.slice(1).filter((v) => v < 0).length;
    const maxS = Math.max(...SALDO.slice(1));
    const noiS = h.NOI[stab];
    return {
      on,
      contratada: sum(des),
      saldoMax: maxS,
      saldo: SALDO,
      serv: SERV,
      fd: FD,
      eco: ECO,
      des,
      ltc: sum(des.map((v, i) => v * fxD[i])) / -(sum(TER) + capexTot),
      ltv: noiS ? (maxS * fxD[stab]) / (noiS / M.capRate) : null,
      dy: noiS ? noiS / (maxS * fxD[stab]) : null,
      dscrMin: dscr.length ? Math.min(...dscr) : null,
      dscrMed: dscr.length ? sum(dscr) / dscr.length : null,
      dscrHotel: dscrH.length ? Math.min(...dscrH) : null,
      ocupEq: noiS ? (h.OCC[stab] * (SERV[stab] * fxD[stab] - h.SEG[stab])) / (noiS - h.SEG[stab]) : null,
      capMax: -Math.min(0, mnC),
      tir: r.tirInv,
      mult: r.mult,
      lucro: r.lucro,
      vpl: npvXL(M.taxaDesc, r.invU.slice(1)),
      payback: mnC >= 0 ? M.ano1 : cum[H] < 0 ? null : M.ano1 + neg,
      inv: r,
      cum,
    };
  }
  function cenario(
    id: IdCenario,
    h: Hotel,
    multi: number[] | null,
    sweep: number,
    vendaOn: boolean,
    nSem: number,
    extra: Partial<CenarioHotel>,
  ): CenarioHotel {
    const pre = zeros(H);
    const preX = zeros(H);
    const venda = zeros(H);
    let y: number;
    for (y = 1; y <= H; y++) {
      venda[y] = vendaOn && y === H ? h.NOI[y] / M.capRate : 0;
      pre[y] = h.FO[y] + TER[y] + CAPEX[y] + (multi ? multi[y] : 0);
      preX[y] = pre[y] + EXP[y];
    }
    const sem = investidor(pre, venda, nSem);
    const com = investidor(preX, venda);
    const dv = divida(preX, venda, h, sweep);
    const accP = cumul(pre.map((v, i) => (i === 0 ? 0 : v)));
    let expo = 0;
    for (y = 1; y <= (nSem || H); y++) expo = Math.min(expo, accP[y]);
    const o = {
      id,
      h,
      sem,
      com,
      div: dv,
      venda,
      pre,
      preX,
      exposicao: expo,
      receitaEstab: h.RB[stab],
      noiEstab: h.NOI[stab],
      foEstab: h.FO[stab],
      mensalEstab: h.FO[stab] / 12,
      diariaEstab: h.DIA[stab],
      occEstab: h.OCC[stab],
    } as CenarioHotel;
    for (const kk in extra) (o as Record<string, unknown>)[kk] = (extra as Record<string, unknown>)[kk];
    o.vpl = npvXL(M.taxaDesc, (ex.on ? com : sem).invU.slice(1, (ex.on ? H : nSem || H) + 1));
    return o;
  }
  const hb = hotel(S.chaves, d.diariaMedia, O.occ[0], O.fat[0], O.ab[0], O.out[0], O.custos[0], 1);
  const hs = hotel(S.chaves, d.diariaMedia, O.occ[1], O.fat[1], O.ab[1], O.out[1], O.custos[1], 1);
  const invTot = -(sum(TER) + capexTot);
  const invTotU = -sum(TER.map((v, i) => (i ? (v + CAPEX[i]) / fxI[i] : 0)));
  const sc = {} as Record<IdCenario, CenarioHotel>;
  sc.c1b = cenario("c1b", hb, null, 0, true, H, { rend: hb.FO[stab] / invTot, unidadesHotel: S.chaves });
  sc.c1s = cenario("c1s", hs, null, 0, true, H, { rend: hs.FO[stab] / invTot, unidadesHotel: S.chaves });

  // multipropriedade 2A / 2B
  const P = S.mp;
  function multi(pcts: number[], vendaHotel: boolean, nSem: number, id: IdCenario) {
    let vend = 0;
    let vgv = 0;
    let diaR = 0;
    d.tip.forEach((t, i) => {
      const q = rnd(t.u * (pcts[i] || 0));
      vend += q;
      vgv += q * P.cotas * (P.preco[i] || 0);
      diaR += (t.u - q) * t.diaria;
    });
    const retidas = S.chaves - vend;
    diaR = retidas ? diaR / retidas : 0;
    const frac = retidas / S.chaves;
    const cotas = vend * P.cotas;
    const V = zeros(H);
    let y: number;
    for (y = 1; y <= H; y++) V[y] = (P.on ? vgv : 0) * curva(P.curva, y) * I[y];
    const R = receb(V, P.ent, P.prazo, P.juros);
    const tv = Math.max(1, sum(V));
    let ac = 0;
    const MU = zeros(H);
    for (y = 1; y <= H; y++) {
      ac += V[y];
      const clube = OPY[y] > 0 ? (ac / tv) * cotas * P.clube * I[y] * (1 - O.irpj) : 0;
      MU[y] = R[y] - V[y] * (P.com + P.mkt) - R[y] * (Tb.ret + P.dist) + clube;
    }
    const h = hotel(retidas, diaR, O.occ[0], O.fat[0], O.ab[0], O.out[0], O.custos[0], frac);
    return cenario(id, h, MU, S.div.sweep, vendaHotel, nSem, {
      vendidas: vend,
      cotas,
      vgv: sum(V),
      multi: MU,
      resultadoMulti: sum(MU.slice(1, nSem + 1)),
      retidas,
      mensalEstab: h.FO[stab] / 12,
      rend: null,
      unidadesHotel: retidas,
    });
  }
  sc.c2a = multi(P.pA, false, impl + 6, "c2a");
  sc.c2b = multi(P.pB, true, H, "c2b");
  return {
    H,
    impl,
    stab,
    anoEstab: CIV[stab],
    civ: CIV,
    fx: FX,
    I,
    d,
    terreno: TER,
    capex: CAPEX,
    investimento: invTot,
    investimentoU: invTotU,
    capex2026,
    exp: ex,
    usd,
    sc,
  };
}
export type ResultadoHotel = ReturnType<typeof calcular>;

export type Indicadores = {
  tir: number | null;
  mult: number | null;
  lucro: number;
  vpl: number | null;
  fluxo: number[];
  cum: number[];
};

/** Resultado “ativo”: com/sem expansão; com/sem dívida. */
export function indicadores(sc: CenarioHotel, comExp: boolean, comDiv: boolean): Indicadores {
  const b = comExp ? sc.com : sc.sem;
  if (comDiv && sc.div.on)
    return { tir: sc.div.tir, mult: sc.div.mult, lucro: sc.div.lucro, vpl: sc.div.vpl, fluxo: sc.div.inv.invU, cum: sc.div.cum };
  const n = comExp ? b.invU.length - 1 : b.n;
  return {
    tir: b.tirInv,
    mult: b.mult,
    lucro: b.lucro,
    vpl: null,
    fluxo: b.invU.slice(0, n + 1),
    cum: cumul(b.invU.slice(0, n + 1)),
  };
}
