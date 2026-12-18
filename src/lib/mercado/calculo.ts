/**
 * Cálculos do estudo de mercado. Funções puras e testadas: os números dos concorrentes saem daqui, a partir
 * do que a pessoa pesquisou. Onde a pesquisa não basta, o roteiro mostra a resposta da análise da IA,
 * marcada como tal (pesquisa ou estimativa).
 */
import { BASES, VEREDITOS, type Analise } from "./analise";
import {
  TIPOLOGIAS_MERCADO,
  type Concorrente,
  type EstudoMercado,
  type Pagamento,
  type ProdutoPensado,
  type TipologiaMercado,
} from "./estudo";

export type Estatistica = { n: number; media: number; mediana: number; min: number; max: number };

export function estatistica(valores: number[]): Estatistica | null {
  const v = valores.filter((x) => isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const meio = Math.floor(v.length / 2);
  return {
    n: v.length,
    media: v.reduce((s, x) => s + x, 0) / v.length,
    mediana: v.length % 2 ? v[meio] : (v[meio - 1] + v[meio]) / 2,
    min: v[0],
    max: v[v.length - 1],
  };
}

const positivo = (x: number | null): x is number => x !== null && x > 0;

/** Concorrentes que entram nas contas: os pesquisados pela pessoa e os trazidos pela IA já conferidos. */
export const considerados = (concorrentes: Concorrente[]) => concorrentes.filter((c) => !c.sugeridoPorIA || c.conferido);

/** Preço por m² privativo da unidade pesquisada. */
export function precoM2(c: Pick<Concorrente, "preco" | "area">): number | null {
  return positivo(c.preco) && positivo(c.area) ? c.preco / c.area : null;
}

/** Fração já vendida (0 a 1). */
export function vendido(c: Pick<Concorrente, "unidades" | "vendidas">): number | null {
  if (!positivo(c.unidades) || c.vendidas === null) return null;
  return Math.min(1, c.vendidas / c.unidades);
}

/** Meses entre o lançamento (AAAA-MM) e a data da pesquisa (ou a de referência). Mínimo 1. */
export function mesesDeVenda(lancamento: string, referencia: string): number | null {
  const a = /^(\d{4})-(\d{2})/.exec(lancamento);
  const b = /^(\d{4})-(\d{2})/.exec(referencia);
  if (!a || !b) return null;
  const meses = (+b[1] - +a[1]) * 12 + (+b[2] - +a[2]);
  if (meses < 0) return null;
  return Math.max(1, meses);
}

/** Unidades vendidas por mês desde o lançamento. */
export function vendasPorMes(c: Concorrente, hoje: string): number | null {
  if (c.vendidas === null) return null;
  const m = mesesDeVenda(c.lancamento, c.pesquisadoEm || hoje);
  return m ? c.vendidas / m : null;
}

/** Velocidade de vendas: fração do total vendida por mês desde o lançamento (0,05 = 5% ao mês). */
export function velocidadeMensal(c: Concorrente, hoje: string): number | null {
  const v = vendasPorMes(c, hoje);
  return v !== null && positivo(c.unidades) ? v / c.unidades : null;
}

export type ResumoTipologia = {
  tipologia: TipologiaMercado | "";
  rotulo: string;
  n: number;
  area: Estatistica | null;
  preco: Estatistica | null;
  precoM2: Estatistica | null;
  vendasMes: Estatistica | null;
  velocidade: Estatistica | null;
};

function resumir(lista: Concorrente[], hoje: string, tipologia: TipologiaMercado | ""): ResumoTipologia {
  const nums = (f: (c: Concorrente) => number | null) => lista.map(f).filter((x): x is number => x !== null);
  return {
    tipologia,
    rotulo: tipologia ? TIPOLOGIAS_MERCADO[tipologia] : "Todas",
    n: lista.length,
    area: estatistica(nums((c) => (positivo(c.area) ? c.area : null))),
    preco: estatistica(nums((c) => (positivo(c.preco) ? c.preco : null))),
    precoM2: estatistica(nums(precoM2)),
    vendasMes: estatistica(nums((c) => vendasPorMes(c, hoje))),
    velocidade: estatistica(nums((c) => velocidadeMensal(c, hoje))),
  };
}

/** Resumo por tipologia (na ordem da lista de tipologias) e o geral. */
export function resumoDaOferta(
  concorrentes: Concorrente[],
  hoje: string,
): { porTipologia: ResumoTipologia[]; geral: ResumoTipologia } {
  concorrentes = considerados(concorrentes);
  const porTipologia = (Object.keys(TIPOLOGIAS_MERCADO) as TipologiaMercado[])
    .map((t) =>
      resumir(
        concorrentes.filter((c) => c.tipologia === t),
        hoje,
        t,
      ),
    )
    .filter((r) => r.n > 0);
  return { porTipologia, geral: resumir(concorrentes, hoje, "") };
}

/** Estoque: unidades à venda e fração vendida no conjunto pesquisado (só quem informou total e vendidas). */
export function estoque(
  concorrentes: Concorrente[],
): { unidades: number; vendidas: number; disponiveis: number; vendido: number } | null {
  const com = considerados(concorrentes).filter((c) => positivo(c.unidades) && c.vendidas !== null);
  if (!com.length) return null;
  const unidades = com.reduce((s, c) => s + c.unidades!, 0);
  const vendidas = com.reduce((s, c) => s + Math.min(c.vendidas!, c.unidades!), 0);
  return { unidades, vendidas, disponiveis: unidades - vendidas, vendido: vendidas / unidades };
}

const CAMPOS_PAGAMENTO = ["entrada", "mensais", "reforcos", "chaves"] as const;

/** Forma de pagamento típica: média de cada parte entre quem informou. */
export function pagamentoTipico(concorrentes: Concorrente[]): {
  entrada: Estatistica | null;
  mensais: Estatistica | null;
  reforcos: Estatistica | null;
  chaves: Estatistica | null;
  nMensais: Estatistica | null;
} {
  concorrentes = considerados(concorrentes);
  const col = (k: keyof Pagamento) => estatistica(concorrentes.map((c) => c.pagamento[k]).filter((x): x is number => x !== null));
  return {
    entrada: col("entrada"),
    mensais: col("mensais"),
    reforcos: col("reforcos"),
    chaves: col("chaves"),
    nMensais: col("nMensais"),
  };
}

/** Soma das partes da forma de pagamento (deve fechar 100%). */
export function somaPagamento(p: Partial<Record<(typeof CAMPOS_PAGAMENTO)[number] | "pos", number | null>>): number {
  return [...CAMPOS_PAGAMENTO, "pos" as const].reduce((s, k) => s + (p[k] ?? 0), 0);
}

export const fechaCem = (soma: number) => Math.abs(soma - 1) < 0.005;

/** Preço recomendado em relação à mediana pesquisada da mesma tipologia (0,05 = 5% acima). */
export function diferencaParaMediana(precoM2Recomendado: number | null, resumo: ResumoTipologia | undefined): number | null {
  const med = resumo?.precoM2?.mediana;
  return positivo(precoM2Recomendado) && med ? precoM2Recomendado / med - 1 : null;
}

// ---------- demanda e as perguntas que o estudo responde ----------

export type DemandaTipologia = {
  tipologia: TipologiaMercado;
  rotulo: string;
  /** Empreendimentos pesquisados com essa tipologia. */
  n: number;
  /** Unidades vendidas por mês, somando os concorrentes (absorção do mercado). */
  absorcao: number | null;
  /** Unidades à venda hoje (só quem informou total e vendidas). */
  disponiveis: number | null;
  /** Meses para o mercado vender o estoque atual no ritmo de hoje. Menos meses = mais demanda. */
  mesesDeEstoque: number | null;
  /** Vendas sobre oferta no mês (aproximada): absorção ÷ (estoque + absorção). */
  vso: number | null;
};

/**
 * Qual produto tem mais demanda, pela oferta pesquisada: compara as tipologias pelo tempo que o mercado leva para
 * vender o estoque atual (meses de estoque). Sem estoque e vendas informados, a tipologia fica no fim.
 */
export function demandaPorTipologia(concorrentes: Concorrente[], hoje: string): DemandaTipologia[] {
  concorrentes = considerados(concorrentes);
  const lista = (Object.keys(TIPOLOGIAS_MERCADO) as TipologiaMercado[]).flatMap((t) => {
    const cs = concorrentes.filter((c) => c.tipologia === t);
    if (!cs.length) return [];
    const ritmos = cs.map((c) => vendasPorMes(c, hoje)).filter((x): x is number => x !== null);
    const absorcao = ritmos.length ? ritmos.reduce((a, b) => a + b, 0) : null;
    const est = estoque(cs);
    const disponiveis = est ? est.disponiveis : null;
    const mesesDeEstoque = absorcao && disponiveis !== null ? disponiveis / absorcao : null;
    const vso =
      absorcao !== null && disponiveis !== null && absorcao + disponiveis > 0 ? absorcao / (absorcao + disponiveis) : null;
    return [{ tipologia: t, rotulo: TIPOLOGIAS_MERCADO[t], n: cs.length, absorcao, disponiveis, mesesDeEstoque, vso }];
  });
  const chave = (d: DemandaTipologia) => (d.mesesDeEstoque === null ? Infinity : d.mesesDeEstoque);
  return lista.sort((a, b) => chave(a) - chave(b) || (b.absorcao ?? 0) - (a.absorcao ?? 0));
}

export type Validacao = {
  produto: ProdutoPensado;
  resumo: ResumoTipologia | undefined;
  /** Área do produto em relação à faixa pesquisada da mesma tipologia. */
  area: "abaixo" | "dentro" | "acima" | null;
  /** Preço por m² usado na conta: o pretendido ou, se vazio, a mediana do mercado. */
  precoM2: number | null;
  /** Pretendido em relação à mediana (0,05 = 5% acima). */
  diferenca: number | null;
  /** Valor da unidade: área × preço por m². */
  ticket: number | null;
  ticketNaFaixa: boolean | null;
};

/** Caminho "validar": o produto pensado diante do que o mercado pratica na mesma tipologia. */
export function validarProduto(p: ProdutoPensado, porTipologia: ResumoTipologia[]): Validacao {
  const resumo = porTipologia.find((r) => r.tipologia === p.tipologia);
  const faixaArea = resumo?.area;
  const area =
    positivo(p.area) && faixaArea ? (p.area < faixaArea.min ? "abaixo" : p.area > faixaArea.max ? "acima" : "dentro") : null;
  const precoM2 = positivo(p.precoM2) ? p.precoM2 : (resumo?.precoM2?.mediana ?? null);
  const ticket = positivo(p.area) && precoM2 ? p.area * precoM2 : null;
  const faixaTicket = resumo?.preco;
  return {
    produto: p,
    resumo,
    area,
    precoM2,
    diferenca: positivo(p.precoM2) ? diferencaParaMediana(p.precoM2, resumo) : null,
    ticket,
    ticketNaFaixa: ticket !== null && faixaTicket ? ticket >= faixaTicket.min && ticket <= faixaTicket.max : null,
  };
}

/** Telas do estudo, na ordem do editor (pendências e perguntas apontam para elas). */
export const SECAO = {
  partida: 0,
  analise: 1,
  regiao: 2,
  concorrentes: 3,
  preco: 4,
  pagamento: 5,
  demanda: 6,
  respostas: 7,
  conclusao: 8,
  enviar: 9,
} as const;

export type Pergunta = {
  id: string;
  pergunta: string;
  resposta: string | null;
  falta: string;
  secao: number;
  /** A resposta veio da análise da IA (não do cálculo dos concorrentes pesquisados). */
  daIA: boolean;
};

const reais = (v: number) => "R$ " + Math.round(v).toLocaleString("pt-BR");
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const um = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

const faixaR = (min: number | null, max: number | null) =>
  min !== null && max !== null && Math.round(min) !== Math.round(max)
    ? `${reais(min)} a ${reais(max)}`
    : min !== null
      ? reais(min)
      : max !== null
        ? reais(max)
        : "";
const faixaM2 = (min: number | null, max: number | null) =>
  min !== null && max !== null && Math.round(min) !== Math.round(max)
    ? `${um(min)} a ${um(max)} m²`
    : min !== null
      ? `${um(min)} m²`
      : max !== null
        ? `${um(max)} m²`
        : "";
const marca = (base: keyof typeof BASES) => (base === "estimativa" ? " (estimativa)" : "");

/** Respostas da análise da IA para o roteiro, quando a pesquisa ainda não responde. */
function respostasDaIA(a: Analise | null): Partial<Record<string, string>> {
  if (!a) return {};
  const r: Partial<Record<string, string>> = {};
  const t = (x: Analise["mercado"][number]) => TIPOLOGIAS_MERCADO[x.tipologia];
  const lista = (f: (x: Analise["mercado"][number]) => string) =>
    a.mercado
      .map((x) => [x, f(x)] as const)
      .filter(([, v]) => v)
      .map(([x, v]) => `${t(x)}: ${v}${marca(x.base)}`)
      .join("; ");
  const ordem = { alta: 0, media: 1, baixa: 2, "": 3 } as const;
  const demanda = [...a.mercado]
    .filter((x) => x.demanda)
    .sort((x, y) => ordem[x.demanda] - ordem[y.demanda])
    .map(
      (x) =>
        `${t(x)}: procura ${x.demanda === "media" ? "média" : x.demanda}, oferta ${x.oferta === "media" ? "média" : x.oferta || "sem leitura"}`,
    );
  if (demanda.length || a.demanda) r.demanda = [demanda.join("; "), a.demanda].filter(Boolean).join(". ");
  const preco = lista((x) => {
    const f = faixaR(x.precoM2Min, x.precoM2Max);
    return f ? `${f}/m²${x.precoM2Provavel ? `, mais provável ${reais(x.precoM2Provavel)}/m²` : ""}` : "";
  });
  if (preco) r.preco = preco;
  const tamanho = lista((x) => faixaM2(x.areaMin, x.areaMax));
  if (tamanho) r.tamanho = tamanho;
  const ticket = lista((x) => faixaR(x.ticketMin, x.ticketMax));
  const pg = a.recomendacao?.pagamento;
  const partes = pg
    ? (
        [
          ["entrada", pg.entrada],
          ["mensais", pg.mensais],
          ["reforços", pg.reforcos],
          ["chaves", pg.chaves],
          ["pós-chaves", pg.pos],
        ] as const
      ).filter(([, v]) => v)
    : [];
  if (ticket || partes.length)
    r.ticket = [ticket, partes.length ? `Pagamento típico: ${partes.map(([k, v]) => `${pct(v!)} ${k}`).join(", ")}` : ""]
      .filter(Boolean)
      .join(". ");
  const vel = lista((x) => (x.vendasMes ? `${um(x.vendasMes)} un./mês por empreendimento` : ""));
  if (vel) r.velocidade = vel;
  if (a.publico) r.comprador = a.publico;
  if (a.seuProduto.length)
    r.validar = a.seuProduto
      .map(
        (c) =>
          `${c.produto}: ${VEREDITOS[c.veredito].toLowerCase()}` +
          (c.faixaMin !== null || c.faixaMax !== null ? ` (a região paga ${faixaR(c.faixaMin, c.faixaMax)}/m²)` : "") +
          (c.comentario ? `. ${c.comentario}` : ""),
      )
      .join(" ");
  return r;
}

/**
 * O roteiro do estudo: as perguntas que ele precisa responder. Primeiro a resposta calculada a partir dos
 * concorrentes pesquisados; se ainda não dá, a resposta da análise da IA, marcada. Sem nenhuma das duas,
 * aparece o que falta (e a IA pode responder).
 */
export function perguntas(e: EstudoMercado, hoje: string): Pergunta[] {
  const { porTipologia, geral } = resumoDaOferta(e.concorrentes, hoje);
  const comPreco = porTipologia.filter((r) => r.precoM2);
  const demanda = demandaPorTipologia(e.concorrentes, hoje).filter((d) => d.mesesDeEstoque !== null);
  const pag = pagamentoTipico(e.concorrentes);
  const l: Pergunta[] = [];

  const externos = e.externos.filter((x) => x.conferido && (x.produtoIndicado.trim() || x.demanda.trim()));
  const doCalculo = demanda.length
    ? demanda
        .slice(0, 3)
        .map((d, i) => `${i + 1}º ${d.rotulo}: estoque vende em ${um(d.mesesDeEstoque!)} meses (${um(d.absorcao!)} un./mês)`)
        .join("; ") + "."
    : "";
  const doContratado = externos
    .map(
      (x) =>
        `Estudo contratado${x.fonte ? ` (${x.fonte})` : ""}: ${(x.produtoIndicado.trim() || x.demanda.trim()).slice(0, 300)}`,
    )
    .join(" ");
  l.push({
    id: "demanda",
    pergunta: "Qual produto tem mais demanda?",
    resposta: [doCalculo, doContratado].filter(Boolean).join(" ") || null,
    falta: "Anote, para cada concorrente, total de unidades, vendidas e mês de lançamento.",
    secao: SECAO.concorrentes,
    daIA: false,
  });
  l.push({
    id: "preco",
    pergunta: "Qual o preço por m² de cada produto na região?",
    resposta: comPreco.length
      ? comPreco
          .map((r) => `${r.rotulo}: ${reais(r.precoM2!.mediana)}/m² (de ${reais(r.precoM2!.min)} a ${reais(r.precoM2!.max)})`)
          .join("; ") + "."
      : null,
    falta: "Cadastre concorrentes com tipologia, área e preço.",
    secao: SECAO.concorrentes,
    daIA: false,
  });
  const comArea = porTipologia.filter((r) => r.area);
  l.push({
    id: "tamanho",
    pergunta: "Que tamanho o mercado oferece em cada produto?",
    resposta: comArea.length
      ? comArea.map((r) => `${r.rotulo}: ${um(r.area!.mediana)} m² (de ${um(r.area!.min)} a ${um(r.area!.max)})`).join("; ") + "."
      : null,
    falta: "Cadastre a área privativa dos concorrentes.",
    secao: SECAO.concorrentes,
    daIA: false,
  });
  const comTicket = porTipologia.filter((r) => r.preco);
  const partes = (
    [
      ["entrada", pag.entrada],
      ["mensais", pag.mensais],
      ["reforços", pag.reforcos],
      ["chaves", pag.chaves],
    ] as const
  ).filter(([, v]) => v);
  l.push({
    id: "ticket",
    pergunta: "Quanto o comprador paga e como paga?",
    resposta: comTicket.length
      ? comTicket.map((r) => `${r.rotulo}: ${reais(r.preco!.mediana)}`).join("; ") +
        "." +
        (partes.length ? ` Pagamento típico: ${partes.map(([k, v]) => `${pct(v!.media)} ${k}`).join(", ")}.` : "")
      : null,
    falta: "Cadastre o preço e a forma de pagamento dos concorrentes.",
    secao: SECAO.concorrentes,
    daIA: false,
  });
  l.push({
    id: "velocidade",
    pergunta: "Quanto vende por mês?",
    resposta: geral.vendasMes
      ? `Cada concorrente vende em média ${um(geral.vendasMes.media)} un./mês` +
        (geral.velocidade ? ` (${pct(geral.velocidade.media)} do total ao mês).` : ".")
      : null,
    falta: "Anote vendidas e mês de lançamento dos concorrentes.",
    secao: SECAO.concorrentes,
    daIA: false,
  });
  const publico = [e.publico.perfil.trim(), e.publico.renda.trim()].filter(Boolean);
  l.push({
    id: "comprador",
    pergunta: "Quem é o comprador?",
    resposta: e.publico.perfil.trim() ? publico.join(" · Renda: ") : null,
    falta: "Descreva o público-alvo e a renda.",
    secao: SECAO.regiao,
    daIA: false,
  });
  if (e.partida.modo === "validar") {
    const validos = e.partida.produtos.filter((p) => p.tipologia && positivo(p.area));
    const vs = validos.map((p) => validarProduto(p, porTipologia)).filter((v) => v.resumo?.precoM2);
    l.push({
      id: "validar",
      pergunta: "O produto que você pensou se sustenta?",
      resposta: vs.length
        ? vs
            .map((v) => {
              const t = TIPOLOGIAS_MERCADO[v.produto.tipologia as TipologiaMercado];
              const a = v.area === "dentro" ? "área dentro da faixa" : v.area ? `área ${v.area} da faixa pesquisada` : "";
              const d =
                v.diferenca !== null
                  ? `preço ${pct(Math.abs(v.diferenca))} ${v.diferenca >= 0 ? "acima" : "abaixo"} da mediana`
                  : "";
              return `${t} de ${um(v.produto.area!)} m²: ${[a, d].filter(Boolean).join(", ")}${v.ticket ? `; unidade a ${reais(v.ticket)}` : ""}`;
            })
            .join(". ") + "."
        : null,
      falta: validos.length
        ? "Pesquise concorrentes da mesma tipologia do produto pensado."
        : "Descreva o produto no ponto de partida.",
      secao: validos.length ? SECAO.concorrentes : SECAO.partida,
      daIA: false,
    });
  }
  const ia = respostasDaIA(e.analise);
  return l.map((q) => (q.resposta === null && ia[q.id] ? { ...q, resposta: ia[q.id]!, daIA: true } : q));
}

export type Pendencia = { texto: string; secao: number; grave: boolean };

/** Mínimo para concluir o estudo: sem pendência grave. Avisos não impedem. */
export const MINIMO_CONCORRENTES = 3;

export function pendencias(e: EstudoMercado): Pendencia[] {
  const l: Pendencia[] = [];
  const temAnalise = e.analise !== null;
  // O que é preciso para a IA trabalhar: só a cidade. O resto ajuda, mas não trava.
  if (!e.regiao.cidade.trim()) l.push({ texto: "Informe a cidade.", secao: SECAO.partida, grave: true });
  if (!temAnalise)
    l.push({
      texto: "Peça a análise da IA: ela pesquisa a região e responde o que a sua pesquisa ainda não respondeu.",
      secao: SECAO.analise,
      grave: false,
    });
  const semResposta = e.afinacao.filter((q) => !q.naoSei && !q.resposta.trim()).length;
  if (semResposta)
    l.push({
      texto: `${semResposta} pergunta(s) da IA sem resposta. Responda o que souber (ou "não sei") e peça a análise de novo.`,
      secao: SECAO.analise,
      grave: false,
    });
  if (!e.partida.modo)
    l.push({ texto: "Diga se quer validar um produto ou descobrir qual fazer.", secao: SECAO.partida, grave: false });
  if (e.partida.modo === "validar" && !e.partida.produtos.some((p) => p.tipologia && positivo(p.area)))
    l.push({ texto: "Descreva o produto que quer validar (tipologia e área).", secao: SECAO.partida, grave: false });
  if (!e.partida.padrao) l.push({ texto: "Informe o padrão visado.", secao: SECAO.partida, grave: false });
  if (!e.regiao.socioeconomico.trim() && !temAnalise)
    l.push({ texto: "Dados de população e renda da região (com fonte e data).", secao: SECAO.regiao, grave: false });
  if (!e.publico.perfil.trim() && !e.analise?.publico)
    l.push({ texto: "Descreva o público-alvo (ou peça a análise da IA).", secao: SECAO.regiao, grave: true });

  const aConferir = e.concorrentes.filter((c) => c.sugeridoPorIA && !c.conferido).length;
  if (aConferir)
    l.push({
      texto: `${aConferir} concorrente(s) trazidos pela IA a conferir: só entram nas contas depois de conferidos.`,
      secao: SECAO.concorrentes,
      grave: false,
    });
  const externosAConferir = e.externos.filter((x) => x.lidoPorIA && !x.conferido).length;
  if (externosAConferir) l.push({ texto: "Confira o que a IA leu do estudo contratado.", secao: SECAO.regiao, grave: false });
  const comPreco = considerados(e.concorrentes).filter((c) => precoM2(c) !== null);
  if (comPreco.length < MINIMO_CONCORRENTES)
    l.push({
      texto: temAnalise
        ? `A conclusão se apoia na análise da IA. Conferir ${MINIMO_CONCORRENTES} concorrentes com área e preço deixa o estudo mais firme (hoje: ${comPreco.length}).`
        : `Pesquise ao menos ${MINIMO_CONCORRENTES} concorrentes com área e preço (hoje: ${comPreco.length}), ou peça a análise da IA.`,
      secao: temAnalise ? SECAO.concorrentes : SECAO.analise,
      grave: !temAnalise,
    });
  const semFonte = e.concorrentes.filter((c) => !c.fonte.trim() || !c.pesquisadoEm).length;
  if (semFonte)
    l.push({ texto: `${semFonte} concorrente(s) sem fonte ou data da pesquisa.`, secao: SECAO.concorrentes, grave: false });
  const semTipo = e.concorrentes.filter((c) => !c.tipologia).length;
  if (semTipo) l.push({ texto: `${semTipo} concorrente(s) sem tipologia.`, secao: SECAO.concorrentes, grave: false });
  const semVendas = e.concorrentes.filter((c) => c.vendidas === null || !c.lancamento).length;
  if (semVendas)
    l.push({
      texto: `${semVendas} concorrente(s) sem vendidas ou mês de lançamento (sem velocidade).`,
      secao: SECAO.concorrentes,
      grave: false,
    });
  if (!temAnalise && !e.concorrentes.some((c) => CAMPOS_PAGAMENTO.some((k) => c.pagamento[k] !== null)))
    l.push({ texto: "Anote a forma de pagamento de algum concorrente.", secao: SECAO.pagamento, grave: false });

  if (!e.demanda.texto.trim())
    l.push({ texto: "Registre o que corretores e plantões dizem da procura.", secao: SECAO.demanda, grave: false });

  const produtos = e.conclusao.produtos.filter((p) => p.tipologia && positivo(p.area) && positivo(p.precoM2));
  if (!produtos.length)
    l.push({ texto: "Recomende ao menos um produto (tipologia, área e preço por m²).", secao: SECAO.conclusao, grave: true });
  const pg = e.conclusao.pagamento;
  if (!fechaCem(somaPagamento(pg)))
    l.push({ texto: "A forma de pagamento recomendada precisa somar 100%.", secao: SECAO.conclusao, grave: true });
  if (!positivo(e.conclusao.velocidade))
    l.push({ texto: "Informe a velocidade de vendas esperada (unidades por mês).", secao: SECAO.conclusao, grave: false });
  if (!e.conclusao.texto.trim()) l.push({ texto: "Escreva a conclusão.", secao: SECAO.conclusao, grave: true });
  return l;
}

export const podeEnviar = (e: EstudoMercado) => !pendencias(e).some((p) => p.grave);
