import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { run, vazio, type EstudoLoteamento } from "@/lib/viabilidade/loteamento/motor";
import { avisos, exemplo, normalizar, vereditoLot } from "@/lib/viabilidade/loteamento/premissas";
import { estudoInicial } from "@/lib/viabilidade/estudos";

/** Motor original do protótipo (referencia/prototipo-viabilidade-loteamento.html, v2), rodado à parte. */
function motorOriginal(arquivo = "prototipo-viabilidade-loteamento.html") {
  const html = readFileSync(join(__dirname, "../../referencia", arquivo), "utf8");
  const ini = html.indexOf("/* Motor de viabilidade de loteamento");
  const fim = html.indexOf("const $=s=>document");
  const codigo = html.slice(ini, fim).trimEnd().replace(/\{$/, ""); // o bloco da tela começa logo depois
  const ctx: Record<string, unknown> = { Math, JSON, Object, Array, Number, isFinite };
  vm.createContext(ctx);
  vm.runInContext(codigo + "\n;globalThis.ESTIVA = ESTIVA;", ctx);
  return { LotEngine: ctx.LotEngine as { run: (p: unknown) => Record<string, unknown> }, ESTIVA: ctx.ESTIVA };
}
const orig = motorOriginal();
/** Versão 1 (EVF-LOT-03), guardada para provar que estudos antigos não mudam. */
const v1 = motorOriginal("prototipo-viabilidade-loteamento-v1.html");
/** Tira os campos que só existem na v2 (gestão financeira) para comparar com a v1. */
/** Maior diferença relativa entre dois objetos de mesma forma (estrutura diferente = Infinity). */
function diferenca(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) / Math.max(1, Math.abs(b));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return Infinity;
    return Math.max(0, ...kb.map((k) => diferenca((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])));
  }
  return a === b ? 0 : Infinity;
}
const semV2 = (x: unknown): unknown =>
  JSON.parse(JSON.stringify(x), (k, v) => (k === "gest" || k === "vgv" || k === "aprov" ? undefined : v));
const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** Gleba de 30 ha em duas etapas, para exercitar todo o motor. */
function base(): EstudoLoteamento {
  const e = vazio();
  Object.assign(e, {
    nome: "Teste",
    gleba: 300000,
    app: 12000,
    faixas: 3000,
    precoBase: 520,
    etapas: 2,
    intervalo: 18,
    infraE1: 0.6,
    infraE2: 0.4,
    avaliacao: 4_000_000,
  });
  e.lotes = [
    { nome: "Padrão", etapa: 1, qtd: 300, area: 250, agio: 0 },
    { nome: "Esquina", etapa: 1, qtd: 40, area: 300, agio: 0.1 },
    { nome: "Padrão E2", etapa: 2, qtd: 280, area: 250, agio: 0.05 },
  ];
  e.planos[0].pct = 0.1;
  e.planos[1].pct = 0.2;
  e.planos[2].pct = 0.5;
  e.planos[3].pct = 0.2;
  return e;
}

const variacoes: [string, (e: EstudoLoteamento) => void][] = [
  ["permuta financeira, 2 etapas", () => {}],
  [
    "compra + ITBI + Price",
    (e) => Object.assign(e, { terrModalidade: "Compra", compraValor: 6_000_000, comissaoTerreno: 120_000, sistema: "Price" }),
  ],
  [
    "permuta física + SAC + 3 etapas",
    (e) =>
      Object.assign(e, { terrModalidade: "Permuta física", sistema: "SAC", etapas: 3, infraE1: 0.5, infraE2: 0.3, infraE3: 0.2 }),
  ],
  [
    "repasse diferido + cessão + caução + investidores",
    (e) => Object.assign(e, { diferirTerr: "Sim", cessao: "Sim", cessaoMes: 20, caucao: 0.2, invLotes: 30, integraliza: "Sim" }),
  ],
  [
    "condomínio, ETE, poço, paramétrico ajustado",
    (e) =>
      Object.assign(e, {
        tipologia: "Condomínio de lotes",
        esgoto: "ETE própria",
        agua: "Poço próprio",
        calcadas: "Sim",
        eletrica: "Subterrânea",
        fatorRegional: 1.1,
      }),
  ],
  [
    "método paramétrico + preços por velocidade",
    (e) => Object.assign(e, { metodo: "Paramétrico", custoParam: 95, precoLento: 480, precoRapido: 560 }),
  ],
  [
    "valores informados no orçamento + fossa",
    (e) => {
      e.esgoto = "Fossa / biodigestor (comprador)";
      e.precoInf = { PAV: 130, GAL: 520, PURB: 1.5 };
      e.qtdInf = { GAL: 900, ESG: 0 };
    },
  ],
  [
    "cenário ativo pessimista + SCP curta",
    (e) => Object.assign(e, { cenVenda: "Lento", cenCusto: "Pessimista", cenPreco: "Pessimista", scpLimite: 300000 }),
  ],
  ["estudo em branco", (e) => Object.assign(e, vazio())],
];

/** Recursos da v2 (dez/2026). */
const variacoesV2: [string, (e: EstudoLoteamento) => void][] = [
  [
    "aprovação de 18 meses + pré-obra parcial",
    (e) => Object.assign(e, { aprovMeses: 18, aporteIncorpPre: 0.3, scpLimite: 5_000_000 }),
  ],
  [
    "INCC na obra + tabela corrigida + ágios",
    (e) =>
      Object.assign(e, {
        incc: 0.0658,
        ptab: 0.05,
        agioE2: 0.1,
        agioE3: 0.2,
        etapas: 3,
        infraE1: 0.5,
        infraE2: 0.3,
        infraE3: 0.2,
      }),
  ],
  [
    "juros por plano (Price) + gestão financeira",
    (e) => {
      Object.assign(e, { sistema: "Price", juros: 0.1, gestao: 0.02 });
      e.planos[1].juros = 0;
      e.planos[3].juros = 0.0085;
    },
  ],
  [
    "juros por plano (Progressiva) + investidores na aprovação",
    (e) => {
      Object.assign(e, { aprovMeses: 6, invLotes: 20, ipca: 0.04 });
      e.planos[2].juros = 0.01;
    },
  ],
  [
    "tudo junto, cenário lento e pessimista",
    (e) => {
      Object.assign(e, {
        aprovMeses: 12,
        aporteIncorpPre: 0,
        incc: 0.06,
        ptab: 0.06,
        agioE2: 0.1,
        gestao: 0.02,
        cessao: "Sim",
        cessaoMes: 40,
        diferirTerr: "Sim",
        caucao: 0.15,
        cenVenda: "Lento",
        cenCusto: "Pessimista",
      });
      e.planos[1].juros = 0;
    },
  ],
];

describe("motor do loteamento igual ao protótipo", () => {
  it.each(variacoes)("%s", (_n, mudar) => {
    const e = base();
    mudar(e);
    const nosso = run(e);
    const deles = orig.LotEngine.run(copia(e));
    for (const k of ["all", "active", "A", "T", "O", "pre"] as const) expect(copia(nosso[k])).toEqual(copia(deles[k]));
    expect(copia(nosso.B.cal)).toEqual(copia((deles.B as Record<string, unknown>).cal));
  });

  it.each(variacoesV2)("v2: %s", (_n, mudar) => {
    const e = base();
    mudar(e);
    const nosso = run(e);
    const deles = orig.LotEngine.run(copia(e));
    for (const k of ["all", "active", "A", "T", "O", "pre"] as const) expect(copia(nosso[k])).toEqual(copia(deles[k]));
    expect(copia(nosso.B.cal)).toEqual(copia((deles.B as Record<string, unknown>).cal));
  });

  it.each(variacoes)("estudo antigo não muda (igual à v1): %s", (_n, mudar) => {
    const e = base();
    mudar(e);
    const nosso = run(e);
    const antigo = v1.LotEngine.run(copia(e));
    // Mesmos números da v1; só a ordem das somas muda (diferença na 15ª casa).
    for (const k of ["all", "active", "A", "T", "O", "pre"] as const)
      expect(diferenca(semV2(nosso[k]), semV2(antigo[k]))).toBeLessThan(1e-9);
  });

  it("exemplo fictício: mesmo resultado do protótipo, sem avisos e viável", () => {
    const e = exemplo();
    const nosso = run(e);
    const deles = orig.LotEngine.run(copia(e));
    for (const k of ["all", "active", "A", "T", "O", "pre"] as const) expect(copia(nosso[k])).toEqual(copia(deles[k]));
    expect(avisos(e, nosso)).toEqual([]);
    expect(vereditoLot(e, nosso, false).c).toBe("good");
    expect(normalizar(copia(e))).toEqual(e);
    expect(estudoInicial("loteamento", "exemplo", "x")).toEqual(e);
  });

  it("estudo em branco é igual ao do protótipo", () => {
    expect(vazio()).toEqual(orig.ESTIVA);
  });
});

describe("dados salvos, avisos e veredito", () => {
  it("avisa quando a área da tabela de venda não bate com o quadro de áreas", () => {
    const e = base();
    const m = (x: EstudoLoteamento) => avisos(x, run(x)).map((a) => a.m);
    expect(m(e).some((t) => t.includes("tabela de venda soma"))).toBe(true);
    // Viário de projeto que fecha a conta: sem aviso.
    const a = run(e).A;
    e.viarioProj = a.viario + (a.lotes - run(e).T.I21);
    expect(m(e).some((t) => t.includes("tabela de venda soma"))).toBe(false);
  });

  it("juros do plano: guarda quando informado e some quando vazio", () => {
    const e = base();
    e.planos[3].juros = 0.0085;
    const n = normalizar(copia(e));
    expect(n.planos[3].juros).toBe(0.0085);
    expect("juros" in n.planos[1]).toBe(false);
    expect(normalizar({ ...copia(e), planos: [{}, { juros: "x" }, {}, {}] }).planos[1]).not.toHaveProperty("juros");
  });

  it("normalizar preserva um estudo válido e descarta lixo", () => {
    const e = base();
    e.precoInf = { PAV: 130 };
    expect(normalizar(copia(e))).toEqual(e);
    const sujo = normalizar({
      ...copia(e),
      gleba: "muito",
      sistema: "Outro",
      hack: 1,
      precoInf: { PAV: "x", "<script>": 1, GAL: 400 },
    });
    expect(sujo.gleba).toBe(0);
    expect(sujo.sistema).toBe("Progressiva");
    expect(sujo.precoInf).toEqual({ GAL: 400 });
    expect("hack" in sujo).toBe(false);
    expect(normalizar(null)).toEqual(vazio());
  });

  it("estudo em branco: pede gleba, lotes e preço, e o mix de planos", () => {
    const e = vazio();
    const r = run(e);
    const av = avisos(e, r);
    expect(av[0]).toEqual({
      sev: "imp",
      m: "Para calcular, preencha a área da gleba, a quantidade de lotes na tabela de venda e o preço base por m².",
    });
    expect(vereditoLot(e, r, true).c).toBe("warn");
  });

  it("veredito segue lucro e VPL do cenário ativo", () => {
    const e = base();
    const r = run(e);
    expect(avisos(e, r).filter((a) => a.sev === "imp")).toEqual([]);
    const v = vereditoLot(e, r, false);
    expect(v.c).toBe(r.active.lucro <= 0 ? "bad" : r.active.vpl < 0 ? "warn" : "good");
    e.precoBase = 80;
    const ruim = run(e);
    expect(vereditoLot(e, ruim, false).c).toBe("bad");
  });
});
