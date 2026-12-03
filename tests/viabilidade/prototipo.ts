/** Carrega o protótipo original (referencia/prototipo-viabilidade.html) para comparar com o motor portado. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const html = readFileSync(join(__dirname, "../../referencia/prototipo-viabilidade.html"), "utf8");
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.trim());

export function carregarPrototipo() {
  const motorJs = scripts.find((s) => s.includes("function simular"))!;
  const telaJs = scripts.find((s) => s.includes("function params()"))!;
  const ctx: Record<string, unknown> = { window: {}, Intl, Math, JSON, console };
  vm.createContext(ctx);
  vm.runInContext(motorJs.replace("(typeof window !== 'undefined' ? window : this)", "(window)"), ctx);
  // Só as funções puras da tela: corta antes das telas (que mexem no documento).
  const corpo = telaJs.slice(telaJs.indexOf("'use strict';") + 13, telaJs.indexOf("/* ---------- telas"));
  const api = vm.runInContext(
    `(function(){${corpo}
      return { exemplo: exemplo, vazio: vazio, tot: tot, params: params, pendencias: pendencias,
        usar: function (x) { S = x; recompute(); return cache; }, veredito: function (r) { return veredito(r); } };
    })()`,
    ctx,
  );
  return { Motor: (ctx.window as { Motor: Record<string, (...a: unknown[]) => unknown> }).Motor, ...api };
}
