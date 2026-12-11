/** Estudo de loteamento: validação dos dados salvos, avisos e veredito. Os números vêm sempre do motor. */
import { brl, mi, pc } from "../formato";
import { GROUPS, OPCOES, vazio, type CampoOpcao, type EstudoLoteamento, type ResultadoLot } from "./motor";

const ehObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const numero = (x: unknown, padrao: number) => (typeof x === "number" && isFinite(x) ? x : padrao);
const texto = (x: unknown, padrao: string, max = 200) => (typeof x === "string" ? x.slice(0, max) : padrao);

/**
 * Valida e completa um estudo vindo do banco ou do navegador: cada campo do estudo em branco é lido do bruto
 * se tiver o tipo certo (número, opção válida); o resto fica com o valor de referência. Chaves desconhecidas são descartadas.
 */
export function normalizar(bruto: unknown): EstudoLoteamento {
  const e = vazio();
  if (!ehObj(bruto)) return e;
  const o = bruto;
  const alvo = e as unknown as Record<string, unknown>;
  for (const k of Object.keys(e) as (keyof EstudoLoteamento)[]) {
    const atual = alvo[k];
    if (typeof atual === "number") alvo[k] = numero(o[k], atual);
    else if (k in OPCOES) {
      const opcoes = OPCOES[k as CampoOpcao] as readonly string[];
      if (opcoes.includes(o[k] as string)) alvo[k] = o[k];
    }
  }
  // O modelo trabalha com 1 a 3 etapas.
  e.etapas = Math.min(3, Math.max(1, Math.round(e.etapas)));
  e.nome = texto(o.nome, "");
  e.local = texto(o.local, "");
  if (Array.isArray(o.lotes) && o.lotes.length) {
    e.lotes = o.lotes.slice(0, 50).map((r: unknown) => {
      const x = ehObj(r) ? r : {};
      return {
        nome: texto(x.nome, "Lote", 80),
        etapa: numero(x.etapa, 1),
        qtd: numero(x.qtd, 0),
        area: numero(x.area, 0),
        agio: numero(x.agio, 0),
      };
    });
  }
  if (Array.isArray(o.planos)) {
    // Sempre os 4 planos do modelo (à vista + A, B, C); só os números vêm do bruto.
    e.planos = e.planos.map((padrao, i) => {
      const x = ehObj(o.planos && (o.planos as unknown[])[i]) ? ((o.planos as unknown[])[i] as Record<string, unknown>) : {};
      const p = {
        nome: padrao.nome,
        pct: numero(x.pct, padrao.pct),
        entrada: numero(x.entrada, padrao.entrada),
        n: numero(x.n, padrao.n),
      };
      if (i === 0) return { ...p, desconto: numero(x.desconto, padrao.desconto ?? 0) };
      // Juros próprios do plano (v2): só quando informado; ausente = juros geral.
      return typeof x.juros === "number" && isFinite(x.juros) ? { ...p, juros: x.juros } : p;
    });
  }
  for (const campo of ["precoInf", "qtdInf"] as const) {
    const fonte = ehObj(o[campo]) ? (o[campo] as Record<string, unknown>) : {};
    const limpo: Record<string, number> = {};
    for (const [k, v] of Object.entries(fonte).slice(0, 100))
      if (/^[A-Z_]{2,8}$/.test(k) && typeof v === "number" && isFinite(v)) limpo[k] = v;
    e[campo] = limpo;
  }
  if (ehObj(o.curvaObra)) {
    for (const g of GROUPS) {
      const c = o.curvaObra[g];
      if (Array.isArray(c) && c.length === 2 && c.every((x) => typeof x === "number" && isFinite(x)))
        e.curvaObra[g] = [c[0], c[1]];
    }
  }
  return e;
}

/**
 * Exemplo fictício (números inventados, não é projeto real): loteamento aberto de 15 ha numa cidade do interior,
 * 345 lotes em uma etapa. Áreas fecham com o quadro (35% públicas) e não geram aviso.
 */
export function exemplo(): EstudoLoteamento {
  return {
    ...vazio(),
    nome: "Exemplo — Loteamento Jardim das Águas",
    local: "Cidade fictícia, interior",
    gleba: 150000,
    app: 12000,
    aprovMeses: 6,
    durObra: 18,
    precoLento: 370,
    precoBase: 390,
    precoRapido: 410,
    lotes: [
      { nome: "Lote padrão 250 m²", etapa: 1, qtd: 300, area: 250, agio: 0 },
      { nome: "Lote esquina 300 m²", etapa: 1, qtd: 30, area: 300, agio: 0.1 },
      { nome: "Lote frente praça 380 m²", etapa: 1, qtd: 15, area: 380, agio: 0.15 },
    ],
    planos: [
      { nome: "À vista", pct: 0.1, entrada: 1, n: 0, desconto: 0.1 },
      { nome: "Plano A", pct: 0.2, entrada: 0.1, n: 60 },
      { nome: "Plano B", pct: 0.5, entrada: 0.1, n: 120 },
      { nome: "Plano C", pct: 0.2, entrada: 0.1, n: 180 },
    ],
  };
}

/** Falta o mínimo para calcular? (mesma regra do protótipo: gleba, lotes na tabela e preço base). */
export function faltando(e: EstudoLoteamento, r: ResultadoLot): string[] {
  return [
    r.A.gleba > 0 ? "" : "a área da gleba",
    r.T.C21 > 0 ? "" : "a quantidade de lotes na tabela de venda",
    +e.precoBase > 0 ? "" : "o preço base por m²",
  ].filter(Boolean);
}

export function listaHumana(itens: string[]): string {
  return itens.join(", ").replace(/, ([^,]*)$/, " e $1");
}

const num0 = (v: number) => Math.round(v).toLocaleString("pt-BR");

export type Aviso = { sev: "imp" | "obs"; m: string };

/** Avisos que o protótipo mostra espalhados pelas abas, reunidos num lugar só. */
export function avisos(e: EstudoLoteamento, r: ResultadoLot): Aviso[] {
  const L: Aviso[] = [];
  const falta = faltando(e, r);
  if (falta.length) L.push({ sev: "imp", m: `Para calcular, preencha ${listaHumana(falta)}.` });
  const pls = e.planos.reduce((s, p) => s + p.pct, 0);
  if (Math.abs(pls - 1) >= 1e-4) L.push({ sev: "imp", m: `O mix de planos de pagamento soma ${pc(pls)}: ajuste para 100%.` });
  if (r.A.gleba > 0 && !r.A.pubOK)
    L.push({ sev: "obs", m: `Áreas públicas em ${pc(r.A.pctPub)} da área loteável, abaixo do mínimo da lei (${pc(e.minPub)}).` });
  if (!falta.length && r.active.scpResidual > 0.5)
    L.push({
      sev: "obs",
      m: `No cenário ativo a SCP não é quitada em 300 meses (saldo ${mi(r.active.scpResidual)}); revise preço, velocidade ou funding.`,
    });
  // A área vendida na tabela tem que bater com a do quadro de áreas (gleba − APP − áreas comuns − viário).
  if (r.T.I21 > 0 && r.A.lotes > 0 && Math.abs(r.T.I21 - r.A.lotes) / r.A.lotes > 0.01)
    L.push({
      sev: "obs",
      m: `A tabela de venda soma ${num0(r.T.I21)} m² de lotes, mas o quadro de áreas dá ${num0(r.A.lotes)} m². Confira o viário e as áreas comuns.`,
    });
  const infra = e.infraE1 + (e.etapas >= 2 ? e.infraE2 : 0) + (e.etapas >= 3 ? e.infraE3 : 0);
  if (Math.abs(infra - 1) > 1e-4)
    L.push({ sev: "obs", m: `A infraestrutura distribuída entre as etapas soma ${pc(infra)}; o normal é 100%.` });
  return L;
}

export type VereditoLot = { c: "good" | "warn" | "bad"; h: string; t: string };

/** Veredito do cenário ativo, no mesmo critério do estudo de edifício (lucro e VPL à TMA). */
export function vereditoLot(e: EstudoLoteamento, r: ResultadoLot, bloqueado: boolean): VereditoLot {
  if (bloqueado)
    return {
      c: "warn",
      h: "Ainda não dá para concluir",
      t: "Resolva os itens marcados como impeditivos e os números passam a valer.",
    };
  const a = r.active;
  const pos = r.all.filter((x) => x.vpl > 0).length;
  const quadro = pos === 27 ? "VPL positivo nos 27 cenários." : `VPL positivo em ${pos} de 27 cenários.`;
  if (a.lucro <= 0)
    return {
      c: "bad",
      h: "Não é viável nessas premissas",
      t: `O lucro fica em ${brl(a.lucro)}. ${quadro} Teste preço, velocidade de venda ou custo de obra.`,
    };
  if (a.vpl < 0)
    return {
      c: "warn",
      h: "Dá lucro, mas não remunera a sua TMA",
      t: `Lucro de ${brl(a.lucro)} (${pc(a.margem)} do VGV nominal), mas o VPL à TMA de ${pc(e.tma)} é ${mi(a.vpl)}. ${quadro}`,
    };
  return {
    c: "good",
    h: "Viável nessas premissas",
    t: `Lucro de ${brl(a.lucro)} (${pc(a.margem)} do VGV nominal) e VPL de ${mi(a.vpl)} à TMA de ${pc(e.tma)}. ${quadro} Exposição máxima de ${mi(a.expo)}.`,
  };
}
