/**
 * Conteúdo do business plan do membro: os blocos do método (capa, sumário, tese, terreno, mercado, produto,
 * viabilidade, estrutura, proposta, cronograma, riscos, equipe, próximos passos e aviso legal) e a
 * identidade visual dele. Os números de viabilidade não ficam aqui: vêm do estudo, pelo motor.
 */

/** Bucket privado da logomarca e da imagem de referência (pasta = id do business plan). */
export const BUCKET_BP = "business-plan";

export const LEITORES = {
  terrenista: {
    rotulo: "Dono do terreno (permuta ou venda)",
    foco: "segurança do negócio, o que ele recebe e quando, e quem é você",
  },
  investidor: { rotulo: "Investidor (SCP, cotas, sociedade)", foco: "aporte, retorno esperado, prazo, saída e governança" },
  fundo: { rotulo: "Fundo para obra (funding)", foco: "quem é o sponsor, garantias, cronograma e exposição máxima de caixa" },
  banco: {
    rotulo: "Banco (crédito para a obra)",
    foco: "capacidade de pagamento, garantias, vendas e cronograma físico-financeiro",
  },
  parceiro: {
    rotulo: "Parceiro (construtora, corretora, sócio)",
    foco: "o papel de cada um, a divisão do resultado e os prazos",
  },
  outro: { rotulo: "Outro leitor", foco: "a decisão que você precisa que ele tome" },
} as const;
export type Leitor = keyof typeof LEITORES;

export const FONTES = {
  moderna: { rotulo: "Moderna", familia: "'Inter Variable', 'Helvetica Neue', Arial, sans-serif" },
  classica: { rotulo: "Clássica", familia: "'Source Serif 4 Variable', Georgia, 'Times New Roman', serif" },
  elegante: { rotulo: "Elegante", familia: "'Lora Variable', Georgia, serif" },
} as const;
export type Fonte = keyof typeof FONTES;

/** Padrão dos membros: azul-petróleo e areia. De propósito, nada de preto com amarelo (que é da VS). */
export const CORES_PADRAO = { primaria: "#1F3B57", secundaria: "#5E7C8C", destaque: "#C9A27E" } as const;
export type Cores = { primaria: string; secundaria: string; destaque: string };

export type Risco = {
  risco: string;
  impacto: "baixo" | "medio" | "alto";
  probabilidade: "baixa" | "media" | "alta";
  mitigacao: string;
};
export type Marco = { marco: string; previsao: string };
export type Pessoa = { nome: string; papel: string; trajetoria: string };

export type BusinessPlan = {
  nome: string;
  leitor: Leitor;
  identidade: {
    empresa: string;
    logo: string | null;
    referencia: string | null;
    cores: Cores;
    fonte: Fonte;
  };
  capa: { subtitulo: string; data: string; confidencial: boolean };
  /** Textos livres, um por bloco. */
  textos: Record<ChaveTexto, string>;
  proposta: { valor: string; instrumento: string; prazo: string; retorno: string; saida: string; governanca: string };
  cronograma: Marco[];
  riscos: Risco[];
  equipe: Pessoa[];
  contato: { nome: string; email: string; telefone: string; site: string };
};

export const CHAVES_TEXTO = [
  "sumario",
  "tese",
  "terreno",
  "mercado",
  "produto",
  "viabilidade",
  "estrutura",
  "proximos",
  "avisoExtra",
] as const;
export type ChaveTexto = (typeof CHAVES_TEXTO)[number];

/** Blocos na ordem do documento e do editor. `texto` = qual campo livre o bloco tem. */
export const BLOCOS = [
  { id: "identidade", titulo: "Sua marca", ajuda: "Logomarca, cores e fonte do documento. Sem nada, usamos um padrão neutro." },
  { id: "capa", titulo: "Capa e leitor", ajuda: "Para quem é o material e o que você quer que ele decida." },
  {
    id: "sumario",
    titulo: "Sumário executivo",
    texto: "sumario",
    ajuda: "A oportunidade em uma frase, o que você pede ao leitor e o que ele recebe. Os números entram sozinhos.",
  },
  {
    id: "tese",
    titulo: "Por que este negócio",
    texto: "tese",
    ajuda: "Três ou quatro razões verificáveis: por que este terreno, nesta cidade, agora.",
  },
  {
    id: "terreno",
    titulo: "Terreno e situação jurídica",
    texto: "terreno",
    ajuda: "Localização, área (matrícula e topografia), zoneamento, forma de aquisição, ônus e licenças que faltam.",
  },
  {
    id: "mercado",
    titulo: "Mercado",
    texto: "mercado",
    ajuda: "Demanda, concorrentes com preço por m² e tipologia, velocidade de vendas e público. Sempre com fonte e data.",
  },
  { id: "produto", titulo: "Produto", texto: "produto", ajuda: "Programa, tipologias e metragens, diferenciais e áreas comuns." },
  {
    id: "viabilidade",
    titulo: "Viabilidade",
    texto: "viabilidade",
    ajuda: "Os números vêm do seu estudo de viabilidade. Aqui você só comenta o que eles mostram.",
  },
  {
    id: "estrutura",
    titulo: "Estrutura e recursos",
    texto: "estrutura",
    ajuda: "SPE ou SCP, patrimônio de afetação, regime tributário, papel de cada parte e de onde vem o dinheiro em cada fase.",
  },
  { id: "proposta", titulo: "Proposta", ajuda: "Valor, instrumento, prazo, retorno esperado, saída e prestação de contas." },
  {
    id: "cronograma",
    titulo: "Cronograma",
    ajuda: "Por marcos (aprovação, registro, lançamento, obra, habite-se), não por datas soltas.",
  },
  {
    id: "riscos",
    titulo: "Riscos e como você lida com eles",
    ajuda: "Jurídico, aprovação, custo de obra, vendas, juros e execução.",
  },
  {
    id: "equipe",
    titulo: "Quem está por trás",
    ajuda: "Você, sócios e parceiros. Sem obras no currículo? Conte a trajetória: gestão de equipes, vendas, negócios que tocou.",
  },
  {
    id: "proximos",
    titulo: "Próximos passos e contato",
    texto: "proximos",
    ajuda: "O que acontece depois do sim, e como falar com você.",
  },
] as const;
export type IdBloco = (typeof BLOCOS)[number]["id"];

export const AVISO_LEGAL =
  "Material informativo e preliminar. Não constitui oferta de valores mobiliários nem garantia de rentabilidade. " +
  "Os resultados são projeções feitas a partir das premissas descritas e podem mudar.";

export const LIMITE_TEXTO = 6000;
const LIMITE_CURTO = 300;
const LIMITE_LISTA = 30;

export function vazio(nome = "Business plan"): BusinessPlan {
  return {
    nome,
    leitor: "terrenista",
    identidade: { empresa: "", logo: null, referencia: null, cores: { ...CORES_PADRAO }, fonte: "moderna" },
    capa: { subtitulo: "", data: "", confidencial: true },
    textos: Object.fromEntries(CHAVES_TEXTO.map((k) => [k, ""])) as Record<ChaveTexto, string>,
    proposta: { valor: "", instrumento: "", prazo: "", retorno: "", saida: "", governanca: "" },
    cronograma: [],
    riscos: [],
    equipe: [],
    contato: { nome: "", email: "", telefone: "", site: "" },
  };
}

/* ---------- validação (tudo que vem do navegador passa por aqui) ---------- */

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\u0000/g, "").slice(0, max) : "");
const um = <T extends string>(v: unknown, opcoes: readonly T[], padrao: T): T =>
  typeof v === "string" && (opcoes as readonly string[]).includes(v) ? (v as T) : padrao;
const COR = /^#[0-9a-f]{6}$/i;
const cor = (v: unknown, padrao: string) => (typeof v === "string" && COR.test(v) ? v.toUpperCase() : padrao);
/** Caminho de arquivo no bucket: sempre dentro da pasta do próprio plano. */
const arquivo = (v: unknown, pasta: string | null) =>
  typeof v === "string" && pasta && v.startsWith(`${pasta}/`) && /^[\w./-]{1,200}$/.test(v) && !v.includes("..") ? v : null;
const lista = <T>(v: unknown, f: (o: Record<string, unknown>) => T): T[] =>
  Array.isArray(v) ? v.slice(0, LIMITE_LISTA).map((x) => f(obj(x))) : [];

/** Normaliza o que vier do navegador. `pasta` = id do plano (para aceitar só arquivos da pasta dele). */
export function normalizar(bruto: unknown, pasta: string | null = null): BusinessPlan {
  const o = obj(bruto);
  const v = vazio();
  const id = obj(o.identidade);
  const cs = obj(id.cores);
  const ca = obj(o.capa);
  const t = obj(o.textos);
  const p = obj(o.proposta);
  const c = obj(o.contato);
  return {
    nome: txt(o.nome, 200).trim() || v.nome,
    leitor: um(o.leitor, Object.keys(LEITORES) as Leitor[], v.leitor),
    identidade: {
      empresa: txt(id.empresa, LIMITE_CURTO),
      logo: arquivo(id.logo, pasta),
      referencia: arquivo(id.referencia, pasta),
      cores: {
        primaria: cor(cs.primaria, CORES_PADRAO.primaria),
        secundaria: cor(cs.secundaria, CORES_PADRAO.secundaria),
        destaque: cor(cs.destaque, CORES_PADRAO.destaque),
      },
      fonte: um(id.fonte, Object.keys(FONTES) as Fonte[], v.identidade.fonte),
    },
    capa: { subtitulo: txt(ca.subtitulo, LIMITE_CURTO), data: txt(ca.data, 60), confidencial: ca.confidencial !== false },
    textos: Object.fromEntries(CHAVES_TEXTO.map((k) => [k, txt(t[k], LIMITE_TEXTO)])) as Record<ChaveTexto, string>,
    proposta: {
      valor: txt(p.valor, LIMITE_CURTO),
      instrumento: txt(p.instrumento, LIMITE_CURTO),
      prazo: txt(p.prazo, LIMITE_CURTO),
      retorno: txt(p.retorno, LIMITE_CURTO),
      saida: txt(p.saida, 1000),
      governanca: txt(p.governanca, 1000),
    },
    cronograma: lista(o.cronograma, (x) => ({ marco: txt(x.marco, LIMITE_CURTO), previsao: txt(x.previsao, 100) })),
    riscos: lista(o.riscos, (x) => ({
      risco: txt(x.risco, LIMITE_CURTO),
      impacto: um(x.impacto, ["baixo", "medio", "alto"] as const, "medio"),
      probabilidade: um(x.probabilidade, ["baixa", "media", "alta"] as const, "media"),
      mitigacao: txt(x.mitigacao, 1000),
    })),
    equipe: lista(o.equipe, (x) => ({ nome: txt(x.nome, 120), papel: txt(x.papel, 120), trajetoria: txt(x.trajetoria, 2000) })),
    contato: { nome: txt(c.nome, 120), email: txt(c.email, 200), telefone: txt(c.telefone, 40), site: txt(c.site, 200) },
  };
}

/* ---------- o que falta (vira "A CONFIRMAR" no documento) ---------- */

export type Falta = { bloco: IdBloco; m: string };

/** Lista do que está em branco. O documento sai mesmo assim, com "A CONFIRMAR" no lugar. */
export function faltando(bp: BusinessPlan, temEstudo: boolean): Falta[] {
  const L: Falta[] = [];
  const vazioT = (k: ChaveTexto) => !bp.textos[k].trim();
  if (!bp.identidade.empresa.trim()) L.push({ bloco: "identidade", m: "Nome da sua empresa ou do seu nome profissional" });
  if (vazioT("sumario")) L.push({ bloco: "sumario", m: "Sumário executivo" });
  if (vazioT("tese")) L.push({ bloco: "tese", m: "Por que este negócio" });
  if (vazioT("terreno")) L.push({ bloco: "terreno", m: "Terreno e situação jurídica" });
  if (vazioT("mercado")) L.push({ bloco: "mercado", m: "Mercado (com fonte e data)" });
  if (vazioT("produto")) L.push({ bloco: "produto", m: "Produto" });
  if (!temEstudo) L.push({ bloco: "viabilidade", m: "Estudo de viabilidade ligado ao business plan" });
  if (vazioT("estrutura")) L.push({ bloco: "estrutura", m: "Estrutura e recursos" });
  if (!bp.proposta.valor.trim() || !bp.proposta.instrumento.trim())
    L.push({ bloco: "proposta", m: "Valor e instrumento da proposta" });
  if (!bp.cronograma.some((x) => x.marco.trim())) L.push({ bloco: "cronograma", m: "Cronograma por marcos" });
  if (!bp.riscos.some((x) => x.risco.trim())) L.push({ bloco: "riscos", m: "Riscos e mitigação" });
  if (!bp.equipe.some((x) => x.nome.trim() && x.trajetoria.trim()))
    L.push({ bloco: "equipe", m: "Quem está por trás e a trajetória" });
  if (!bp.contato.email.trim() && !bp.contato.telefone.trim()) L.push({ bloco: "proximos", m: "Contato" });
  return L;
}

/* ---------- cores ---------- */

const hexParaRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => {
  const [r, g, b] = hexParaRgb(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contraste(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** Texto legível sobre a cor (branco ou quase preto). */
export const textoSobre = (fundo: string) => (contraste(fundo, "#FFFFFF") >= contraste(fundo, "#1A1A1A") ? "#FFFFFF" : "#1A1A1A");

const paraHex = (r: number, g: number, b: number) =>
  "#" +
  [r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase();

/**
 * Tira três cores de uma imagem (pixels RGBA): agrupa tons parecidos e fica com os mais presentes, ignorando
 * branco, quase preto e cinza. A primária é a mais escura das escolhidas (vai em títulos e faixas, com texto
 * branco), o destaque é a mais viva.
 */
export function coresDaImagem(pixels: Uint8ClampedArray | number[]): Cores | null {
  const grupos = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const [r, g, b, a] = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
    if (a < 128) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max > 235 && min > 225) continue; // branco / fundo
    if (max < 25) continue; // quase preto
    if (max - min < 18) continue; // cinza
    const k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const gr = grupos.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    gr.n++;
    gr.r += r;
    gr.g += g;
    gr.b += b;
    grupos.set(k, gr);
  }
  const top = [...grupos.values()].sort((a, b) => b.n - a.n).map((x) => paraHex(x.r / x.n, x.g / x.n, x.b / x.n));
  // Fica com cores bem diferentes entre si.
  const escolhidas: string[] = [];
  for (const c of top) {
    if (escolhidas.every((e) => distancia(e, c) > 60)) escolhidas.push(c);
    if (escolhidas.length === 3) break;
  }
  if (!escolhidas.length) return null;
  // A cor mais escura vira a principal; com poucas cores, as outras saem dela (mais clara), sem inventar matiz.
  const porLuz = [...escolhidas].sort((a, b) => lum(a) - lum(b));
  const primaria = porLuz[0];
  const resto = escolhidas.filter((c) => c !== primaria).sort((a, b) => saturacao(b) - saturacao(a));
  const destaque = resto[0] ?? misturar(primaria, "#FFFFFF", 0.55);
  const secundaria = resto[1] ?? misturar(primaria, "#FFFFFF", 0.3);
  return { primaria, secundaria, destaque };
}

function distancia(a: string, b: string) {
  const [x, y] = [hexParaRgb(a), hexParaRgb(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
function saturacao(h: string) {
  const [r, g, b] = hexParaRgb(h);
  const max = Math.max(r, g, b);
  return max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
}
function misturar(a: string, b: string, t: number) {
  const [x, y] = [hexParaRgb(a), hexParaRgb(b)];
  return paraHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}
