import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { calcular, derivar, type EstudoHotel } from "@/lib/viabilidade/hotel/motor";
import { analisar, ativo, exemplo, normalizar, pendencias, vazio, veredito, estresse } from "@/lib/viabilidade/hotel/premissas";

/** Protótipo original (referencia/prototipo-viabilidade-hotel.html): motor + funções puras da tela, rodados à parte. */
function prototipo() {
  const html = readFileSync(join(__dirname, "../../referencia/prototipo-viabilidade-hotel.html"), "utf8");
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.trim());
  const motorJs = scripts.find((s) => s.includes("function calcular"))!;
  const exemploJs = scripts.find((s) => s.includes("function exemploHotel"))!;
  const telaJs = scripts.find((s) => s.includes("function pendencias"))!;
  const ctx: Record<string, unknown> = { window: {}, Intl, Math, JSON, console, Date };
  vm.createContext(ctx);
  vm.runInContext(motorJs.replace("(typeof window !== 'undefined' ? window : this)", "(window)"), ctx);
  vm.runInContext(exemploJs.replace(/window\.__INICIO\s*=\s*'branco';/, ""), ctx);
  const corpo = telaJs.slice(telaJs.indexOf("'use strict';") + 13, telaJs.indexOf("/* ---------- telas"));
  const api = vm.runInContext(
    `(function(){ var document = {}; ${corpo}
      return { vazio: vazio, usar: function (x) { S = x; recompute(); return { pend: cache.pend, blocked: cache.blocked, sel: S.sel, vd: veredito() }; } };
    })()`,
    ctx,
  );
  const Motor = (ctx.window as { MotorHotel: { calcular: (s: unknown) => unknown; derivar: (s: unknown) => unknown } })
    .MotorHotel;
  return { Motor, exemplo: ctx.exemploHotel as () => EstudoHotel, ...api } as {
    Motor: typeof Motor;
    exemplo: () => EstudoHotel;
    vazio: () => EstudoHotel;
    usar: (s: EstudoHotel) => { pend: unknown; blocked: boolean; sel: unknown; vd: unknown };
  };
}
const proto = prototipo();
const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x));

const VARIACOES: [string, (e: EstudoHotel) => void][] = [
  ["exemplo (US$, dívida, multipropriedade e expansão)", () => {}],
  [
    "investidor brasileiro, dívida em reais",
    (e) => {
      e.macro.moedaInv = "brl";
      e.div.moeda = "brl";
    },
  ],
  [
    "só o hotel de renda, sem dívida",
    (e) => {
      e.div.pct = 0;
      e.exp.on = false;
      e.mp.on = false;
    },
  ],
  [
    "residências com marca e casas prontas",
    (e) => {
      e.exp.resOn = 1;
      e.exp.casasPct = 0.3;
    },
  ],
  [
    "juros pagos na obra, sem sweep, terreno parcelado",
    (e) => {
      e.div.cap = 0;
      e.div.sweep = 0;
      e.terreno.parcelas = 6;
      e.terreno.intervalo = 3;
    },
  ],
  [
    "implantação de 3 anos e real desvalorizando",
    (e) => {
      e.macro.impl = 3;
      e.macro.desv = 0.02;
      e.div.ultimo = 3;
    },
  ],
  [
    "diária baixa (prejuízo)",
    (e) => {
      e.tip.forEach((t) => (t.diaria = 200));
    },
  ],
  [
    "transição tributária adiantada e sem bandeira",
    (e) => {
      e.macro.ano1 = 2031;
      e.op.b1 = 0;
      e.op.b2 = 0;
      e.capex.taxaTec = 0;
    },
  ],
  [
    "duas tipologias e mix que não fecha",
    (e) => {
      e.tip = e.tip.slice(0, 2);
      e.mp.preco = e.mp.preco.slice(0, 2);
      e.mp.pA = e.mp.pA.slice(0, 2);
      e.mp.pB = e.mp.pB.slice(0, 2);
    },
  ],
];

describe("motor do hotel igual ao protótipo", () => {
  it("exemplo e estudo em branco são os mesmos", () => {
    expect(exemplo()).toEqual(proto.exemplo());
    expect(vazio()).toEqual(copia(proto.vazio()));
  });

  for (const [nome, mexer] of VARIACOES) {
    it(nome, () => {
      const e = exemplo();
      mexer(e);
      expect(copia(derivar(e))).toEqual(copia(proto.Motor.derivar(copia(e))));
      expect(copia(calcular(e))).toEqual(copia(proto.Motor.calcular(copia(e))));
      const p = proto.usar(copia(e));
      const a = analisar(normalizar(e));
      expect(a.pend).toEqual(copia(p.pend));
      expect(a.bloqueado).toBe(p.blocked);
      expect(veredito(normalizar(e), a)).toEqual(copia(p.vd));
    });
  }

  it("estudo em branco: calcula sem quebrar e fica com pendências", () => {
    const e = vazio();
    expect(copia(calcular(e))).toEqual(copia(proto.Motor.calcular(copia(e))));
    const a = analisar(e);
    expect(a.bloqueado).toBe(true);
    expect(a.pend).toEqual(copia(proto.usar(copia(e)).pend));
  });
});

describe("validação do estudo de hotel", () => {
  it("o exemplo passa intacto", () => {
    expect(normalizar(exemplo())).toEqual(exemplo());
  });

  it("descarta lixo e mantém as cotas alinhadas às tipologias", () => {
    const e = normalizar({
      nome: 5,
      cub: "muito",
      chaves: 120,
      tip: [{ n: "Suíte", mix: 1, a: 30, diaria: 500, extra: "x" }, null],
      mp: { preco: [100], pA: "a" },
      macro: { moedaInv: "eur" },
      sel: { cen: "c2a" },
      hack: true,
    }) as unknown as Record<string, unknown> & EstudoHotel;
    expect(e.hack).toBeUndefined();
    expect(e.nome).toBe("Novo estudo hoteleiro");
    expect(e.cub).toBe(0);
    expect(e.chaves).toBe(120);
    expect(e.tip).toHaveLength(2);
    expect((e.tip[0] as unknown as Record<string, unknown>).extra).toBeUndefined();
    expect(e.tip[1]).toEqual({ n: "", mix: 0, a: 0, fab: 1.3, fcub: 2.2, ffe: 0, diaria: 0 });
    expect(e.mp.preco).toEqual([100, 0]);
    expect(e.mp.pA).toEqual([1, 1]);
    expect(e.mp.pB).toEqual([0, 0]);
    expect(e.macro.moedaInv).toBe("brl");
    expect(e.sel.cen).toBe("c1b"); // multipropriedade desligada
  });

  it("cenário ativo e estresse calculam sobre o exemplo", () => {
    const e = exemplo();
    const a = analisar(e);
    const at = ativo(e, a.r!);
    expect(at.ind.tir).not.toBeNull();
    const t = estresse(e);
    expect(t.linhas.length).toBe(7);
    expect(t.colunas[0]).toBe("TIR investidor — renda base");
  });

  it("pendências apontam a etapa certa", () => {
    const e = vazio();
    const p = pendencias(e, derivar(e), null);
    expect(p.find((x) => x.m.includes("chaves"))?.st).toBe(1);
  });
});
