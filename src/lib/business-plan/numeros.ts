/**
 * Números do business plan, tirados do estudo de viabilidade pelo motor (nunca pela IA nem digitados).
 * Margens sempre sobre o VGV, para não misturar bases no mesmo material.
 */
import { indiceCenario, matriz27, type Cenario } from "@/lib/viabilidade/edificio/motor";
import * as edificio from "@/lib/viabilidade/edificio/premissas";
import { brl, mi, moeda, num, pc, vezes } from "@/lib/viabilidade/formato";
import * as hotel from "@/lib/viabilidade/hotel/premissas";
import { run } from "@/lib/viabilidade/loteamento/motor";
import * as loteamento from "@/lib/viabilidade/loteamento/premissas";
import type { TipoEstudo } from "@/lib/viabilidade/estudos";

export type Tabela = { colunas: string[]; linhas: { rotulo: string; valores: string[] }[] };

export type NumerosBP = {
  tipo: TipoEstudo;
  /** Estudo com pendências que impedem a conclusão: os números não entram no documento. */
  bloqueado: boolean;
  veredito: { c: "good" | "warn" | "bad"; h: string; t: string };
  /** 4 a 6 números para o sumário executivo. */
  destaques: [string, string][];
  /** Quadro da viabilidade. */
  quadro: [string, string][];
  estresse: Tabela;
  nota: string;
};

const linhaCenario = (rotulo: string, r: { lucro: number; margem: number; tirA: number | null; vpl: number }) => ({
  rotulo,
  valores: [mi(r.lucro), pc(r.margem, 1), r.tirA == null ? "—" : pc(r.tirA, 1)],
});

function deEdificio(dados: unknown): NumerosBP {
  const e = edificio.normalizar(dados);
  const pend = edificio.pendencias(e);
  const bloqueado = pend.some((x) => x.sev === "imp");
  const t = edificio.totais(e);
  const p = edificio.premissas(e);
  const calcula = t.areaVenda > 0 && t.preco > 0 && p.custoObraBase > 0;
  const m27 = calcula ? matriz27(p) : null;
  const r = m27 ? m27[indiceCenario(e.sel)] : null;
  const veredito = edificio.veredito(e, r, bloqueado);
  if (!m27 || !r || bloqueado)
    return { tipo: "edificio", bloqueado: true, veredito, destaques: [], quadro: [], estresse: vazia(), nota: "" };
  const sel = e.sel;
  // O estresse parte do cenário central (vendas base, custo e preço esperados), não do escolhido no estudo:
  // se o estudo já está no pior caso, as linhas sairiam todas iguais.
  const centro: Cenario = { venda: "base", custo: "base", preco: "base" };
  const cen = (c: Partial<Cenario>) => m27[indiceCenario({ ...centro, ...c })];
  return {
    tipo: "edificio",
    bloqueado: false,
    veredito,
    destaques: [
      ["Unidades", num(t.un)],
      ["Área privativa", `${num(t.areaTot)} m²`],
      ["VGV", mi(r.VGV)],
      ["Custo total", mi(r.custoTotal)],
      ["Margem sobre o VGV", pc(r.margem, 1)],
      ["TIR ao ano", r.tirA == null ? "—" : pc(r.tirA, 1)],
    ],
    quadro: [
      ["VGV (vendas)", mi(r.VGV)],
      ["Custo de obra", mi(r.custoObra)],
      ["Custo total (obra, terreno, despesas, impostos e capital)", mi(r.custoTotal)],
      ["Lucro", mi(r.lucro)],
      ["Margem sobre o VGV", pc(r.margem, 1)],
      ["TIR ao ano", r.tirA == null ? "—" : pc(r.tirA, 1)],
      ["VPL", mi(r.vpl)],
      ["Pico de dívida (SCP + fundo)", mi(r.picoExp)],
      ["Retorno do capital do incorporador (payback)", r.payback ? `mês ${r.payback}` : "—"],
      ...(t.pctPerm > 0 ? ([["Terreno em permuta (parte do VGV)", pc(t.pctPerm, 1)]] as [string, string][]) : []),
    ],
    estresse: {
      colunas: ["Lucro", "Margem s/ VGV", "TIR a.a."],
      linhas: [
        linhaCenario("Cenário central", cen({})),
        linhaCenario(`Obra ${pc(e.obra.varPe, 0)} mais cara`, cen({ custo: "pe" })),
        linhaCenario(`Preço ${pc(e.vendas.varPreco, 0)} menor`, cen({ preco: "pe" })),
        linhaCenario("Vendas mais lentas", cen({ venda: "lento" })),
        linhaCenario(
          "Tudo junto: obra mais cara, preço menor e vendas lentas",
          m27[indiceCenario({ venda: "lento", custo: "pe", preco: "pe" })],
        ),
      ],
    },
    nota: `Quadro no cenário do estudo: vendas ${NOME_VEL[sel.venda]}, custo ${NOME_VAR[sel.custo]}, preço ${NOME_VAR[sel.preco]}. Estresse a partir do cenário central (vendas no ritmo base, custo e preço esperados).`,
  };
}
const NOME_VEL = { lento: "lentas", base: "no ritmo base", rapido: "rápidas" } as const;
const NOME_VAR = { base: "esperado", ot: "otimista", pe: "pessimista" } as const;

function deLoteamento(dados: unknown): NumerosBP {
  const e = loteamento.normalizar(dados);
  const R = run(e);
  const bloqueado = loteamento.avisos(e, R).some((x) => x.sev === "imp");
  const veredito = loteamento.vereditoLot(e, R, bloqueado);
  if (bloqueado) return { tipo: "loteamento", bloqueado: true, veredito, destaques: [], quadro: [], estresse: vazia(), nota: "" };
  const a = R.active;
  const P = R.B.P;
  const lotes = e.lotes.reduce((x, l) => x + (l.qtd || 0), 0);
  return {
    tipo: "loteamento",
    bloqueado: false,
    veredito,
    destaques: [
      ["Lotes", num(lotes)],
      ["Gleba", `${num(e.gleba)} m²`],
      ["VGV", mi(a.vgvNom)],
      ["Lucro", mi(a.lucro)],
      ["Margem sobre o VGV", pc(a.margem, 1)],
      ["TIR ao ano", a.tirA == null ? "—" : pc(a.tirA, 1)],
    ],
    quadro: [
      ["VGV (vendas, a prazo)", mi(a.vgvNom)],
      ["VGV à vista", mi(a.vgvVista)],
      ["Obra de urbanização", mi(a.obra)],
      ["Impostos", mi(a.imp)],
      ["Comissões", mi(a.com)],
      ["Lucro", mi(a.lucro)],
      ["Margem sobre o VGV", pc(a.margem, 1)],
      ["TIR ao ano", a.tirA == null ? "—" : pc(a.tirA, 1)],
      ["VPL", mi(a.vpl)],
      ["Maior exposição de caixa", mi(a.expo)],
    ],
    estresse: {
      colunas: ["Lucro", "Margem s/ VGV", "TIR a.a."],
      linhas: [
        linhaCenario("Cenário central", R.find(1, 0, 0)),
        linhaCenario("Obra mais cara (cenário pessimista)", R.find(1, 2, 0)),
        linhaCenario("Preço menor (cenário pessimista)", R.find(1, 0, 2)),
        linhaCenario("Vendas mais lentas", R.find(0, 0, 0)),
        linhaCenario("Tudo junto: obra, preço e vendas no pior caso", R.find(0, 2, 2)),
      ],
    },
    nota: `Quadro no cenário do estudo: vendas ${P.cenVenda.toLowerCase()}, custo ${P.cenCusto.toLowerCase()}, preço ${P.cenPreco.toLowerCase()}. Estresse a partir do cenário central (vendas base, custo e preço base).`,
  };
}

function deHotel(dados: unknown): NumerosBP {
  const S = hotel.normalizar(dados);
  const an = hotel.analisar(S);
  const veredito = hotel.veredito(S, an);
  if (an.bloqueado || !an.r)
    return { tipo: "hotel", bloqueado: true, veredito, destaques: [], quadro: [], estresse: vazia(), nota: "" };
  const r = an.r;
  const { sc, ind } = hotel.ativo(S, r);
  const u = S.macro.moedaInv === "usd";
  const m = (v: number | null | undefined) => moeda(v, u);
  return {
    tipo: "hotel",
    bloqueado: false,
    veredito,
    destaques: [
      ["Chaves", num(S.chaves)],
      ["Investimento total", mi(r.investimento)],
      [`NOI ${r.anoEstab}`, mi(sc.noiEstab)],
      [`TIR do investidor${u ? " (US$)" : ""}`, pc(ind.tir, 1)],
      ["Múltiplo do capital", vezes(ind.mult)],
      ["VPL", m(ind.vpl)],
    ],
    quadro: [
      ["Investimento total (terreno + obra corrigidos)", mi(r.investimento)],
      ["Investimento por chave (hoje, sem terreno)", mi(r.d.capex / S.chaves)],
      [`Diária e ocupação em ${r.anoEstab}`, `${brl(sc.diariaEstab)} · ${pc(sc.occEstab, 0)}`],
      [`NOI em ${r.anoEstab}`, mi(sc.noiEstab)],
      ["TIR do projeto", pc(ind.tirProj, 1)],
      [`TIR do investidor${u ? " em dólar" : ""}`, pc(ind.tir, 1)],
      ["Múltiplo do capital", vezes(ind.mult)],
      ["Lucro do investidor", m(ind.lucro)],
      ["Capital máximo exposto", m(ind.capMax)],
    ],
    estresse: hotel.estresse(S),
    nota: `Cenário do estudo: ${hotel.NOMES_CENARIO[S.sel.cen]}${S.exp.on ? (S.sel.exp ? ", com a expansão" : ", sem a expansão") : ""}${
      S.div.pct > 0 ? (S.sel.div ? ", com dívida" : ", sem dívida") : ""
    }.`,
  };
}

const vazia = (): Tabela => ({ colunas: [], linhas: [] });

/** Números do estudo ligado ao business plan. Se o motor falhar, devolve "bloqueado". */
export function numerosDoEstudo(tipo: TipoEstudo, dados: unknown): NumerosBP {
  try {
    if (tipo === "loteamento") return deLoteamento(dados);
    if (tipo === "hotel") return deHotel(dados);
    return deEdificio(dados);
  } catch {
    return {
      tipo,
      bloqueado: true,
      veredito: { c: "warn", h: "Sem resultado", t: "Não conseguimos calcular este estudo." },
      destaques: [],
      quadro: [],
      estresse: vazia(),
      nota: "",
    };
  }
}
