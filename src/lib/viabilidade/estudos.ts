/** Estudos de viabilidade guardados por empreendimento: tipos e resumo calculado pelo motor (nunca pela IA). */
import { indiceCenario, matriz27 } from "./edificio/motor";
import * as edificio from "./edificio/premissas";
import * as hotel from "./hotel/premissas";
import { run, vazio as vazioLot } from "./loteamento/motor";
import * as loteamento from "./loteamento/premissas";

export const TIPOS_ESTUDO = {
  edificio: { rotulo: "Edifício (incorporação vertical)", curto: "Edifício", disponivel: true, exemplo: true },
  loteamento: { rotulo: "Loteamento ou condomínio de lotes", curto: "Loteamento", disponivel: true, exemplo: true },
  hotel: { rotulo: "Hotel, resort ou pousada", curto: "Hotel", disponivel: true, exemplo: true },
} as const;
export type TipoEstudo = keyof typeof TIPOS_ESTUDO;

export type LinhaEstudo = {
  id: string;
  empreendimento_id: string;
  tipo: TipoEstudo;
  nome: string;
  dados: unknown;
  travado: boolean;
  travado_em: string | null;
  atualizado_em: string;
};

export const COLUNAS_ESTUDO = "id, empreendimento_id, tipo, nome, dados, travado, travado_em, atualizado_em";

/** Dados iniciais de um estudo novo. Edifício (ECO), loteamento (fictício) e hotel (Fazenda Poço Velho) têm exemplo pronto. */
export function estudoInicial(tipo: TipoEstudo, modelo: "branco" | "exemplo", nome: string): { nome: string } {
  if (tipo === "loteamento") return modelo === "exemplo" ? loteamento.exemplo() : { ...vazioLot(), nome };
  if (tipo === "hotel") return modelo === "exemplo" ? hotel.exemplo() : { ...hotel.vazio(), nome };
  const e = modelo === "exemplo" ? edificio.exemplo() : edificio.vazio();
  if (modelo === "branco") e.nome = nome;
  return e;
}

/** Valida os dados conforme o tipo do estudo (o tipo vem do banco, nunca do navegador). */
export function normalizarPorTipo(tipo: TipoEstudo, bruto: unknown): { nome: string } {
  if (tipo === "loteamento") return loteamento.normalizar(bruto);
  if (tipo === "hotel") return hotel.normalizar(bruto);
  return edificio.normalizar(bruto);
}

export type ResumoEstudo = {
  veredito: { c: "good" | "warn" | "bad"; h: string; t: string };
  bloqueado: boolean;
  /** Rótulo do valor principal: VGV nos estudos de venda, investimento no hotel. */
  rotuloValor: string;
  vgv: number;
  lucro: number | null;
  margem: number | null;
  tirA: number | null;
  vpl: number | null;
  /** Lucro em dólar (hotel com investidor estrangeiro). */
  lucroUsd?: boolean;
};

/** Resultado do cenário escolhido no estudo, para a lista do empreendimento. */
export function resumir(tipo: TipoEstudo, dados: unknown): ResumoEstudo {
  if (tipo === "loteamento") {
    const e = loteamento.normalizar(dados);
    const r = run(e);
    const bloqueado = loteamento.avisos(e, r).some((x) => x.sev === "imp");
    const a = bloqueado ? null : r.active;
    return {
      veredito: loteamento.vereditoLot(e, r, bloqueado),
      bloqueado,
      rotuloValor: "VGV",
      vgv: r.active.vgvVista,
      lucro: a?.lucro ?? null,
      margem: a?.margem ?? null,
      tirA: a?.tirA ?? null,
      vpl: a?.vpl ?? null,
    };
  }
  if (tipo === "hotel") {
    const e = hotel.normalizar(dados);
    const a = hotel.analisar(e);
    const at = !a.bloqueado && a.r ? hotel.ativo(e, a.r) : null;
    return {
      veredito: hotel.veredito(e, a),
      bloqueado: a.bloqueado,
      rotuloValor: "Investimento",
      vgv: a.r ? a.r.investimento : a.d.capex + (e.terreno.preco || 0),
      lucro: at ? at.ind.lucro : null,
      margem: null,
      tirA: at ? at.ind.tir : null,
      vpl: at ? at.ind.vpl : null,
      lucroUsd: e.macro.moedaInv === "usd",
    };
  }
  const e = edificio.normalizar(dados);
  const pend = edificio.pendencias(e);
  const bloqueado = pend.some((x) => x.sev === "imp");
  const t = edificio.totais(e);
  const p = edificio.premissas(e);
  let r = null;
  if (t.areaVenda > 0 && t.preco > 0 && p.custoObraBase > 0) r = matriz27(p)[indiceCenario(e.sel)];
  const ok = bloqueado ? null : r;
  return {
    veredito: edificio.veredito(e, r, bloqueado),
    bloqueado,
    rotuloValor: "VGV",
    vgv: t.vgvLiq,
    lucro: ok?.lucro ?? null,
    margem: ok?.margem ?? null,
    tirA: ok?.tirA ?? null,
    vpl: ok?.vpl ?? null,
  };
}
