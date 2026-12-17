/**
 * Estudo de mercado: o que a pessoa pesquisa e conclui. Os números derivados dos concorrentes (R$/m², médias,
 * velocidade) saem de `calculo.ts`. A análise da IA (`analise.ts`) traz pesquisa e estimativas marcadas como tal.
 */
import { normalizarAfinacao, normalizarAnalise, type Afinacao, type Analise } from "./analise";

export const TIPOLOGIAS_MERCADO = {
  studio: "Studio / kitnet",
  q1: "1 quarto",
  q2: "2 quartos",
  q3: "3 quartos",
  q4: "4 quartos ou mais",
  cobertura: "Cobertura",
  casa: "Casa / sobrado",
  lote: "Lote",
  sala: "Sala comercial",
  loja: "Loja",
  hotel: "Unidade hoteleira",
  outra: "Outra",
} as const;
export type TipologiaMercado = keyof typeof TIPOLOGIAS_MERCADO;

export const ESTAGIOS = { lancamento: "Lançamento", obras: "Em obras", pronto: "Pronto" } as const;
export type Estagio = keyof typeof ESTAGIOS;

/** Padrão do produto visado (linguagem dos estudos de mercado: econômico, standard, médio-alto, alto, luxo). */
export const PADROES = {
  economico: "Econômico / MCMV",
  standard: "Standard",
  medio_alto: "Médio-alto",
  alto: "Alto padrão",
  luxo: "Luxo",
} as const;

/** Por onde o estudo começa: validar um produto já decidido ou descobrir qual produto fazer. */
export const MODOS = {
  validar: "Já sei o produto: quero validar",
  descobrir: "Ainda não sei o produto: quero descobrir",
} as const;

export const SITUACAO_TERRENO = {
  tem: "Já tenho terreno",
  procurando: "Ainda procurando",
} as const;

/** Mesmas opções do dossiê. */
export const PROJETO = {
  nenhum: "Ainda não tem projeto",
  estudo_massa: "Estudo de massa",
  anteprojeto: "Anteprojeto",
  legal: "Projeto legal",
  executivo: "Projeto executivo",
} as const;

export const USOS = { moradia: "Moradia", investimento: "Investimento / renda", veraneio: "Veraneio", misto: "Misto" } as const;
export const COMPRAS = {
  direto: "Direto com a incorporadora (parcelado)",
  financiamento: "Financiamento bancário",
  mcmv: "Minha Casa, Minha Vida",
  avista: "À vista",
  misto: "Misto",
} as const;

/** Forma de pagamento em frações do preço (0,1 = 10%). Nulo = não informado. */
export type Pagamento = {
  entrada: number | null;
  mensais: number | null;
  reforcos: number | null;
  chaves: number | null;
  /** Número de parcelas mensais. */
  nMensais: number | null;
};

export type Concorrente = {
  id: string;
  nome: string;
  incorporadora: string;
  bairro: string;
  /** Distância do terreno, em km. */
  distancia: number | null;
  tipologia: TipologiaMercado | "";
  /** Área privativa, m². */
  area: number | null;
  /** Preço de tabela da unidade, R$. */
  preco: number | null;
  unidades: number | null;
  vendidas: number | null;
  /** Mês de lançamento, AAAA-MM. */
  lancamento: string;
  estagio: Estagio | "";
  pagamento: Pagamento;
  fonte: string;
  /** Data da pesquisa, AAAA-MM-DD. */
  pesquisadoEm: string;
  obs: string;
  /** Trazido pela busca da IA na internet: só entra no cálculo depois de conferido. */
  sugeridoPorIA: boolean;
  conferido: boolean;
};

/** Arquivo anexado ao estudo (no armazenamento "mercado", pasta do estudo). */
export type Anexo = { id: string; caminho: string; nome: string; tipo: "pdf" | "imagem" };

/** Estudo de mercado contratado (Prospecta e similares): o que ele traz, com a fonte. */
export type EstudoExterno = {
  id: string;
  anexo: Anexo | null;
  /** Quem fez (empresa) e quando (AAAA-MM). */
  fonte: string;
  data: string;
  sociodemografico: string;
  demanda: string;
  /** A conclusão do próprio estudo contratado. */
  conclusao: string;
  /** Produto que o estudo indica (ex.: "Standard de 2 quartos"). */
  produtoIndicado: string;
  lidoPorIA: boolean;
  conferido: boolean;
};

export const MAX_EXTERNOS = 5;
export const MAX_ANEXOS = 10;

export type Recomendacao = {
  id: string;
  tipologia: TipologiaMercado | "";
  area: number | null;
  /** Preço recomendado por m² privativo. */
  precoM2: number | null;
  /** Quantas unidades dessa tipologia o produto teria (opcional). */
  unidades: number | null;
};

/** Produto que a pessoa já tem em mente (caminho "validar"). Preço pretendido é opcional. */
export type ProdutoPensado = {
  id: string;
  tipologia: TipologiaMercado | "";
  area: number | null;
  /** Preço por m² que pretende cobrar (opcional: se vazio, o estudo diz qual seria). */
  precoM2: number | null;
  unidades: number | null;
};

export type EstudoMercado = {
  nome: string;
  partida: {
    modo: keyof typeof MODOS | "";
    terreno: keyof typeof SITUACAO_TERRENO | "";
    padrao: keyof typeof PADROES | "";
    projeto: keyof typeof PROJETO | "";
    /** O que a pessoa imagina: público, diferenciais, referências. */
    descricao: string;
    produtos: ProdutoPensado[];
    /** Imagens, projeto ou descrição em PDF: a IA usa para afinar a pesquisa. */
    anexos: Anexo[];
  };
  externos: EstudoExterno[];
  regiao: {
    cidade: string;
    bairro: string;
    raioKm: number | null;
    localizacao: string;
    infraestrutura: string;
    /** População, renda, crescimento, com fonte e data. */
    socioeconomico: string;
  };
  publico: {
    perfil: string;
    renda: string;
    uso: keyof typeof USOS | "";
    compra: keyof typeof COMPRAS | "";
  };
  concorrentes: Concorrente[];
  demanda: {
    /** O que corretores, imobiliárias e plantões dizem: procura, estoque, objeções. */
    texto: string;
  };
  conclusao: {
    produtos: Recomendacao[];
    pagamento: Pagamento & { pos: number | null };
    /** Unidades vendidas por mês esperadas para o empreendimento. */
    velocidade: number | null;
    texto: string;
    riscos: string;
  };
  /** Última análise da IA (pesquisa + estimativas). Nula até a primeira. */
  analise: Analise | null;
  /** Perguntas da IA para afinar a análise e as respostas do membro. */
  afinacao: Afinacao[];
};

/** O estudo é do membro: a VS não valida (decisão do Victor). Aparece no estudo e no que ele alimenta. */
export const RESSALVA_MERCADO =
  "Estudo elaborado pelo membro com apoio da IA da plataforma NEXIA. Não é validado pela VS Desenvolvimento Imobiliário: confira os números antes de decidir.";

export const MAX_CONCORRENTES = 60;
export const MAX_PRODUTOS = 12;

export function novoId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

const pagamentoVazio = (): Pagamento => ({ entrada: null, mensais: null, reforcos: null, chaves: null, nMensais: null });

export function concorrenteVazio(): Concorrente {
  return {
    id: novoId(),
    nome: "",
    incorporadora: "",
    bairro: "",
    distancia: null,
    tipologia: "",
    area: null,
    preco: null,
    unidades: null,
    vendidas: null,
    lancamento: "",
    estagio: "",
    pagamento: pagamentoVazio(),
    fonte: "",
    pesquisadoEm: "",
    obs: "",
    sugeridoPorIA: false,
    conferido: false,
  };
}

export function externoVazio(anexo: Anexo | null = null): EstudoExterno {
  return {
    id: novoId(),
    anexo,
    fonte: "",
    data: "",
    sociodemografico: "",
    demanda: "",
    conclusao: "",
    produtoIndicado: "",
    lidoPorIA: false,
    conferido: false,
  };
}

export function produtoPensadoVazio(): ProdutoPensado {
  return { id: novoId(), tipologia: "", area: null, precoM2: null, unidades: null };
}

export function recomendacaoVazia(): Recomendacao {
  return { id: novoId(), tipologia: "", area: null, precoM2: null, unidades: null };
}

export function vazio(nome = ""): EstudoMercado {
  return {
    nome,
    partida: { modo: "", terreno: "", padrao: "", projeto: "", descricao: "", produtos: [], anexos: [] },
    externos: [],
    regiao: { cidade: "", bairro: "", raioKm: null, localizacao: "", infraestrutura: "", socioeconomico: "" },
    publico: { perfil: "", renda: "", uso: "", compra: "" },
    concorrentes: [],
    demanda: { texto: "" },
    conclusao: {
      produtos: [],
      pagamento: { ...pagamentoVazio(), pos: null },
      velocidade: null,
      texto: "",
      riscos: "",
    },
    analise: null,
    afinacao: [],
  };
}

// ---------- validação do que vem do navegador ou do banco ----------

const ehObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const texto = (x: unknown, max = 200) => (typeof x === "string" ? x.slice(0, max) : "");
/** Número finito e não negativo, ou nulo. */
const num = (x: unknown, max = 1e12): number | null => (typeof x === "number" && isFinite(x) && x >= 0 && x <= max ? x : null);
const fracao = (x: unknown) => num(x, 1);
const opcao = <T extends string>(x: unknown, opcoes: Record<T, string>): T | "" =>
  typeof x === "string" && x in opcoes ? (x as T) : "";
const mes = (x: unknown) => (typeof x === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(x) ? x : "");
const dia = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : "");
const caminhoValido = (x: unknown) => (typeof x === "string" && /^[0-9a-f-]{36}\/[\w.-]{1,160}$/i.test(x) ? x : "");

function anexo(x: unknown): Anexo | null {
  const a = ehObj(x) ? x : null;
  const caminho = a ? caminhoValido(a.caminho) : "";
  if (!a || !caminho) return null;
  return { id: idValido(a.id), caminho, nome: texto(a.nome, 160), tipo: a.tipo === "imagem" ? "imagem" : "pdf" };
}

const idValido = (x: unknown) => (typeof x === "string" && /^[\w-]{1,40}$/.test(x) ? x : novoId());

function pagamento(x: unknown): Pagamento {
  const o = ehObj(x) ? x : {};
  return {
    entrada: fracao(o.entrada),
    mensais: fracao(o.mensais),
    reforcos: fracao(o.reforcos),
    chaves: fracao(o.chaves),
    nMensais: num(o.nMensais, 600),
  };
}

export function normalizar(bruto: unknown): EstudoMercado {
  const e = vazio();
  if (!ehObj(bruto)) return e;
  const o = bruto;
  e.nome = texto(o.nome);
  const pa = ehObj(o.partida) ? o.partida : {};
  e.partida = {
    modo: opcao(pa.modo, MODOS),
    terreno: opcao(pa.terreno, SITUACAO_TERRENO),
    padrao: opcao(pa.padrao, PADROES),
    projeto: opcao(pa.projeto, PROJETO),
    descricao: texto(pa.descricao, 4000),
    produtos: Array.isArray(pa.produtos)
      ? pa.produtos.slice(0, MAX_PRODUTOS).map((x) => {
          const r = ehObj(x) ? x : {};
          return {
            id: idValido(r.id),
            tipologia: opcao(r.tipologia, TIPOLOGIAS_MERCADO),
            area: num(r.area, 100000),
            precoM2: num(r.precoM2, 1e7),
            unidades: num(r.unidades, 100000),
          };
        })
      : [],
    anexos: Array.isArray(pa.anexos)
      ? pa.anexos
          .slice(0, MAX_ANEXOS)
          .map(anexo)
          .filter((a): a is Anexo => a !== null)
      : [],
  };
  e.externos = Array.isArray(o.externos)
    ? o.externos.slice(0, MAX_EXTERNOS).map((x) => {
        const r = ehObj(x) ? x : {};
        return {
          id: idValido(r.id),
          anexo: anexo(r.anexo),
          fonte: texto(r.fonte, 200),
          data: mes(r.data),
          sociodemografico: texto(r.sociodemografico, 6000),
          demanda: texto(r.demanda, 6000),
          conclusao: texto(r.conclusao, 6000),
          produtoIndicado: texto(r.produtoIndicado, 300),
          lidoPorIA: r.lidoPorIA === true,
          conferido: r.conferido === true,
        };
      })
    : [];
  const r = ehObj(o.regiao) ? o.regiao : {};
  e.regiao = {
    cidade: texto(r.cidade, 120),
    bairro: texto(r.bairro, 120),
    raioKm: num(r.raioKm, 1000),
    localizacao: texto(r.localizacao, 4000),
    infraestrutura: texto(r.infraestrutura, 4000),
    socioeconomico: texto(r.socioeconomico, 4000),
  };
  const p = ehObj(o.publico) ? o.publico : {};
  e.publico = {
    perfil: texto(p.perfil, 4000),
    renda: texto(p.renda, 200),
    uso: opcao(p.uso, USOS),
    compra: opcao(p.compra, COMPRAS),
  };
  if (Array.isArray(o.concorrentes)) {
    e.concorrentes = o.concorrentes.slice(0, MAX_CONCORRENTES).map((x) => {
      const c = ehObj(x) ? x : {};
      return {
        id: idValido(c.id),
        nome: texto(c.nome, 120),
        incorporadora: texto(c.incorporadora, 120),
        bairro: texto(c.bairro, 120),
        distancia: num(c.distancia, 1000),
        tipologia: opcao(c.tipologia, TIPOLOGIAS_MERCADO),
        area: num(c.area, 100000),
        preco: num(c.preco),
        unidades: num(c.unidades, 100000),
        vendidas: num(c.vendidas, 100000),
        lancamento: mes(c.lancamento),
        estagio: opcao(c.estagio, ESTAGIOS),
        pagamento: pagamento(c.pagamento),
        fonte: texto(c.fonte, 500),
        pesquisadoEm: dia(c.pesquisadoEm),
        obs: texto(c.obs, 1000),
        sugeridoPorIA: c.sugeridoPorIA === true,
        conferido: c.conferido === true,
      };
    });
  }
  const d = ehObj(o.demanda) ? o.demanda : {};
  e.demanda = { texto: texto(d.texto, 6000) };
  const c = ehObj(o.conclusao) ? o.conclusao : {};
  e.conclusao = {
    produtos: Array.isArray(c.produtos)
      ? c.produtos.slice(0, MAX_PRODUTOS).map((x) => {
          const r = ehObj(x) ? x : {};
          return {
            id: idValido(r.id),
            tipologia: opcao(r.tipologia, TIPOLOGIAS_MERCADO),
            area: num(r.area, 100000),
            precoM2: num(r.precoM2, 1e7),
            unidades: num(r.unidades, 100000),
          };
        })
      : [],
    pagamento: { ...pagamento(c.pagamento), pos: fracao(ehObj(c.pagamento) ? c.pagamento.pos : null) },
    velocidade: num(c.velocidade, 10000),
    texto: texto(c.texto, 6000),
    riscos: texto(c.riscos, 4000),
  };
  e.analise = normalizarAnalise(o.analise);
  e.afinacao = normalizarAfinacao(o.afinacao);
  return e;
}
