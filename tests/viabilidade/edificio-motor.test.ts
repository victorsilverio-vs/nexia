import { describe, expect, it } from "vitest";
import { irr, matriz27, mirr, npv, simular } from "@/lib/viabilidade/edificio/motor";
import {
  exemplo,
  normalizar,
  pendencias,
  premissas,
  totais,
  veredito,
  vazio,
  type Estudo,
} from "@/lib/viabilidade/edificio/premissas";
import { carregarPrototipo } from "./prototipo";

const proto = carregarPrototipo();
const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** Variações do exemplo ECO que passam por todos os caminhos do motor. */
const variacoes: [string, (e: Estudo) => void][] = [
  ["exemplo ECO", () => {}],
  ["compra do terreno", (e) => Object.assign(e.terreno, { forma: "compra", compra: 2_500_000, comissao: 50_000 })],
  ["permuta em porcentagem", (e) => Object.assign(e.terreno.perm, { modo: "pct", pct: 0.15 })],
  [
    "permuta financeira com taxa",
    (e) =>
      Object.assign(e.terreno, {
        forma: "mista",
        compra: 400_000,
        perm: { tipo: "financeira", modo: "unidades", pct: 0.12, desc: "sim" },
      }),
  ],
  ["pós-chaves", (e) => Object.assign(e.vendas, { chaves: 0.4, pos: 0.2, posMeses: 36 })],
  ["SCP contado por aporte", (e) => Object.assign(e.capital, { scpContagem: "cada", scpPrazo: 18 })],
  ["fundo quita o SCP", (e) => Object.assign(e.capital, { quitar: "sim", pctFundo: 0.2, fundoLimite: 8_000_000 })],
  [
    "área comum e custos extras",
    (e) => {
      e.area = { modo: "comum", total: 0, comum: 1900 };
      Object.assign(e.obra, { custoComum: 2600, extra: 350_000, prazo: 30, lanc: 4 });
      Object.assign(e.custos, { taxasPct: 0.01, infra: 120_000 });
      e.capital.aporteEf = 0.6;
    },
  ],
  ["prejuízo", (e) => e.tip.forEach((t) => (t.p = 5200))],
];

describe("motor do edifício igual ao protótipo", () => {
  it.each(variacoes)("%s: premissas, 27 cenários, pendências e veredito", (_nome, mudar) => {
    const estudo = exemplo();
    mudar(estudo);
    const p = premissas(estudo);
    proto.usar(copia(estudo));
    expect(p).toEqual(proto.params());
    expect(totais(estudo)).toEqual(proto.tot());
    expect(pendencias(estudo)).toEqual(proto.pendencias());
    const nosso = matriz27(p);
    const deles = proto.Motor.matriz27(copia(p)) as unknown[];
    expect(copia(nosso)).toEqual(copia(deles));
    for (const i of [0, 13, 26]) expect(veredito(estudo, nosso[i], false)).toEqual(proto.veredito(deles[i]));
  });

  it("exemplo ECO: números de referência do cenário base", () => {
    const r = simular(premissas(exemplo()), { venda: "base", custo: "base", preco: "base" });
    // Valores do protótipo (planilha ECO-EVF-09); se mudarem, o motor mudou.
    expect(Math.round(r.VGV)).toBe(Math.round(proto.usar(exemplo() as never).sel.VGV));
    expect(r.lucro).toBeGreaterThan(0);
    expect(r.tirA).not.toBeNull();
  });

  it("funções financeiras", () => {
    const cf = [-1000, 300, 400, 500];
    expect(irr(cf)).toBeCloseTo(proto.Motor.irr(cf) as number, 12);
    expect(mirr(cf, 0.01, 0.02)).toBe(proto.Motor.mirr(cf, 0.01, 0.02));
    expect(npv(0.01, cf)).toBe(proto.Motor.npv(0.01, cf));
    expect(irr([100, 200])).toBeNull();
  });
});

describe("estudo em branco e dados salvos", () => {
  it("estudo em branco tem pendências que impedem a conclusão", () => {
    const e = vazio();
    expect(pendencias(e).some((x) => x.sev === "imp")).toBe(true);
    expect(e).toEqual(proto.vazio());
    expect(exemplo()).toEqual(proto.exemplo());
  });

  it("normalizar completa campos ausentes e descarta lixo", () => {
    const e = normalizar({
      nome: "X",
      tip: [{ n: "A", u: "3", a: 50 }],
      capital: { tma: 0.2, scpContagem: "outra" },
      extra: "ignorar",
    });
    expect(e.nome).toBe("X");
    expect(e.tip).toEqual([{ n: "A", u: 0, a: 50, p: 0, perm: 0 }]);
    expect(e.capital.tma).toBe(0.2);
    expect(e.capital.scpContagem).toBe("1o");
    expect("extra" in e).toBe(false);
    expect(normalizar(exemplo())).toEqual(exemplo());
    expect(normalizar(null)).toEqual(vazio());
  });

  it("normalizar converte o formato antigo do protótipo", () => {
    const antigo = { ...exemplo(), area: undefined, obra: { ...exemplo().obra, areaConst: 5000, custoM2: 2800 } } as unknown;
    const e = normalizar(antigo);
    expect(e.area).toEqual({ modo: "total", total: 5000, comum: 0 });
    expect(e.obra.custoPriv).toBe(2800);
  });
});
