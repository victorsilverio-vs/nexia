/**
 * Oportunidades: vitrine curada de negócios do desenvolvimento imobiliário (decisões do Victor).
 * Regras puras, testadas. Quem garante acesso e limites é o banco (RLS e gatilhos).
 */
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";

export const LIMITE_ATIVAS = 3;
export const DIAS_NA_VITRINE = 90;
/** Preferência da VS: depois de aprovada, só a equipe/admin vê por este tempo. */
export const HORAS_PREFERENCIA_VS = 72;

export type TipoOportunidade = "terreno" | "investidor" | "socio" | "venda_bloco";

export const TIPOS: Record<TipoOportunidade, { rotulo: string; ajuda: string }> = {
  terreno: { rotulo: "Terreno para parceria", ajuda: "Venda, permuta física, permuta financeira ou sociedade no terreno." },
  investidor: { rotulo: "Busca de investidor", ajuda: "Capital para um empreendimento: quanto, em que etapa e com que retorno." },
  socio: { rotulo: "Busca de sócio ou incorporador", ajuda: "Tem o terreno e procura quem incorpore, ou o contrário." },
  venda_bloco: {
    rotulo: "Unidades ou empreendimento em bloco",
    ajuda: "Várias unidades ou o empreendimento inteiro para investidor.",
  },
};

export const ehTipo = (v: unknown): v is TipoOportunidade => typeof v === "string" && v in TIPOS;

type Opcoes = Record<string, string>;
export type Campo =
  | { chave: string; rotulo: string; tipo: "texto"; obrigatorio: boolean; ajuda?: string; max?: number }
  | { chave: string; rotulo: string; tipo: "numero"; obrigatorio: boolean; ajuda?: string; unidade?: string }
  | { chave: string; rotulo: string; tipo: "opcao"; obrigatorio: boolean; opcoes: Opcoes; ajuda?: string }
  | { chave: string; rotulo: string; tipo: "multi"; obrigatorio: boolean; opcoes: Opcoes; ajuda?: string };

const SIM_NAO: Opcoes = { sim: "Sim", nao: "Não" };
const ETAPA_OPCOES: Opcoes = Object.fromEntries(ETAPAS.map((e, i) => [String(i + 1), `${i + 1}. ${e}`]));

export const CAMPOS: Record<TipoOportunidade, Campo[]> = {
  terreno: [
    {
      chave: "modalidades",
      rotulo: "O que o proprietário aceita",
      tipo: "multi",
      obrigatorio: true,
      opcoes: {
        venda: "Venda",
        permuta_fisica: "Permuta física (unidades)",
        permuta_financeira: "Permuta financeira (% das vendas)",
        sociedade: "Sociedade no empreendimento",
      },
    },
    { chave: "area_m2", rotulo: "Área do terreno", tipo: "numero", obrigatorio: true, unidade: "m²" },
    { chave: "frente_m", rotulo: "Frente", tipo: "numero", obrigatorio: false, unidade: "m" },
    { chave: "zoneamento", rotulo: "Zoneamento", tipo: "texto", obrigatorio: false, ajuda: "Se souber.", max: 200 },
    {
      chave: "relacao",
      rotulo: "Sua relação com o terreno",
      tipo: "opcao",
      obrigatorio: true,
      opcoes: {
        proprietario: "Sou o proprietário",
        opcao_compra: "Tenho opção de compra assinada",
        opcao_permuta: "Tenho opção de permuta assinada",
        autorizacao: "Tenho autorização de venda do proprietário",
        conheco: "Conheço o proprietário, sem documento assinado",
      },
    },
    {
      chave: "pedida",
      rotulo: "Qual a pedida",
      tipo: "texto",
      obrigatorio: true,
      ajuda: "Ex.: R$ 2,5 milhões à vista, ou 25% de permuta física.",
      max: 300,
    },
    {
      chave: "matricula",
      rotulo: "Matrícula",
      tipo: "opcao",
      obrigatorio: true,
      opcoes: {
        individualizada: "Matrícula única e individualizada",
        varias: "Mais de uma matrícula (precisa unificar)",
        posse: "Sem matrícula (posse)",
        nao_sei: "Não sei",
      },
    },
    {
      chave: "onus",
      rotulo: "Tem ônus na matrícula (hipoteca, penhora, usufruto)?",
      tipo: "opcao",
      obrigatorio: true,
      opcoes: { nao: "Não", sim: "Sim", nao_sei: "Não sei" },
    },
    {
      chave: "pendencias",
      rotulo: "Pendências em nome dos proprietários (certidões)",
      tipo: "opcao",
      obrigatorio: true,
      opcoes: { nao: "Verifiquei: sem pendências", sim: "Há pendências", nao_verificado: "Não verifiquei" },
    },
    { chave: "estudo", rotulo: "Tem estudo de viabilidade?", tipo: "opcao", obrigatorio: true, opcoes: SIM_NAO },
    { chave: "avaliacao", rotulo: "Tem avaliação profissional (laudo)?", tipo: "opcao", obrigatorio: true, opcoes: SIM_NAO },
  ],
  investidor: [
    { chave: "valor", rotulo: "Quanto precisa", tipo: "numero", obrigatorio: true, unidade: "R$" },
    { chave: "etapa", rotulo: "Em que etapa está o empreendimento", tipo: "opcao", obrigatorio: true, opcoes: ETAPA_OPCOES },
    {
      chave: "modalidades",
      rotulo: "Tipo de investimento",
      tipo: "multi",
      obrigatorio: true,
      opcoes: {
        sociedade_spe: "Sociedade na SPE",
        divida: "Dívida ou mútuo",
        permuta: "Permuta",
        compra_unidades: "Compra de unidades na planta",
      },
    },
    { chave: "vgv", rotulo: "VGV previsto", tipo: "numero", obrigatorio: false, unidade: "R$" },
    {
      chave: "retorno",
      rotulo: "Retorno esperado para o investidor",
      tipo: "texto",
      obrigatorio: true,
      ajuda: "Ex.: TIR de 22% ao ano, ou 1,8 vez o capital.",
      max: 300,
    },
    { chave: "prazo_meses", rotulo: "Prazo do investimento", tipo: "numero", obrigatorio: true, unidade: "meses" },
    { chave: "estudo", rotulo: "Tem estudo de viabilidade?", tipo: "opcao", obrigatorio: true, opcoes: SIM_NAO },
  ],
  socio: [
    {
      chave: "lado",
      rotulo: "O que você procura",
      tipo: "opcao",
      obrigatorio: true,
      opcoes: {
        tenho_terreno: "Tenho terreno e procuro incorporador",
        sou_incorporador: "Sou incorporador e procuro terreno",
        tenho_projeto: "Tenho projeto e procuro sócio",
      },
    },
    { chave: "perfil", rotulo: "Perfil que você procura", tipo: "texto", obrigatorio: true, max: 500 },
    { chave: "contrapartida", rotulo: "O que você oferece", tipo: "texto", obrigatorio: true, max: 500 },
  ],
  venda_bloco: [
    { chave: "unidades", rotulo: "Quantas unidades", tipo: "numero", obrigatorio: true },
    { chave: "tipologia", rotulo: "Tipologia", tipo: "texto", obrigatorio: true, ajuda: "Ex.: studios de 30 m².", max: 200 },
    { chave: "valor_total", rotulo: "Valor total pedido", tipo: "numero", obrigatorio: true, unidade: "R$" },
    {
      chave: "estagio",
      rotulo: "Estágio",
      tipo: "opcao",
      obrigatorio: true,
      opcoes: { lancamento: "Lançamento (na planta)", em_obra: "Em obra", pronto: "Pronto" },
    },
    { chave: "condicoes", rotulo: "Condições", tipo: "texto", obrigatorio: false, ajuda: "Forma de pagamento, prazo.", max: 500 },
  ],
};

export const STATUS_OPORTUNIDADE = {
  em_analise: "Em análise pelo Victor",
  pedido_ajuste: "Ajuste pedido",
  publicada: "Publicada",
  recusada: "Recusada",
  encerrada: "Encerrada",
} as const;
export type StatusOportunidade = keyof typeof STATUS_OPORTUNIDADE;

export type Oportunidade = {
  id: string;
  autor_id: string;
  tipo: TipoOportunidade;
  titulo: string;
  resumo: string;
  uf: string;
  cidade: string;
  bairro: string | null;
  dados: Record<string, unknown>;
  status: StatusOportunidade;
  nota_admin: string | null;
  preferencia_ate: string | null;
  expira_em: string | null;
  criada_em: string;
};

export type Anexo = { caminho: string; nome: string; tipo: "matricula" | "foto" | "outro" };

/** Situação de uma oportunidade publicada, pelo relógio. */
export function fase(o: Pick<Oportunidade, "status" | "preferencia_ate" | "expira_em">, agora = new Date()) {
  if (o.status !== "publicada") return o.status;
  if (o.expira_em && new Date(o.expira_em) <= agora) return "expirada" as const;
  if (o.preferencia_ate && new Date(o.preferencia_ate) > agora) return "preferencia_vs" as const;
  return "na_vitrine" as const;
}

export const ROTULO_FASE: Record<ReturnType<typeof fase>, string> = {
  ...STATUS_OPORTUNIDADE,
  preferencia_vs: "Aprovada, na preferência da VS",
  na_vitrine: "Na vitrine",
  expirada: "Expirou",
};

/** Conta para o limite de 3: em análise, com ajuste pedido, ou publicada e dentro do prazo. */
export function ativa(o: Pick<Oportunidade, "status" | "preferencia_ate" | "expira_em">, agora = new Date()): boolean {
  const f = fase(o, agora);
  return f === "em_analise" || f === "pedido_ajuste" || f === "preferencia_vs" || f === "na_vitrine";
}

const numero = (s: string) =>
  Number(
    s
      .replace(/\s|R\$|m²|m2/gi, "")
      .replace(/\.(?=\d{3}(\D|$))/g, "")
      .replace(",", "."),
  );

export type CamposOportunidade = {
  tipo: string;
  titulo: string;
  resumo: string;
  uf: string;
  cidade: string;
  bairro: string;
  endereco: string;
  link_mapa: string;
  dados: Record<string, string | string[]>;
};

export type OportunidadeLida =
  | {
      ok: true;
      tipo: TipoOportunidade;
      titulo: string;
      resumo: string;
      uf: string;
      cidade: string;
      bairro: string | null;
      dados: Record<string, string | number | string[]>;
      privado: { endereco: string | null; link_mapa: string | null };
    }
  | { ok: false; erro: string };

/** Lê e confere o formulário: só os 4 tipos, e todos os campos obrigatórios do tipo preenchidos. */
export function lerOportunidade(c: CamposOportunidade): OportunidadeLida {
  if (!ehTipo(c.tipo)) return { ok: false, erro: "Escolha o tipo de oportunidade." };
  const titulo = c.titulo.trim();
  if (titulo.length < 5 || titulo.length > 120) return { ok: false, erro: "Título entre 5 e 120 caracteres." };
  const resumo = c.resumo.trim();
  if (resumo.length < 20 || resumo.length > 2000) return { ok: false, erro: "Descreva a oportunidade (20 a 2.000 caracteres)." };
  const uf = c.uf.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(uf)) return { ok: false, erro: "Escolha o estado." };
  const cidade = c.cidade.trim();
  if (cidade.length < 2 || cidade.length > 80) return { ok: false, erro: "Informe a cidade." };
  const bairro = c.bairro.trim().slice(0, 80) || null;
  const endereco = c.endereco.trim().slice(0, 300) || null;
  const link = c.link_mapa.trim();
  if (link && (!/^https:\/\/\S+$/.test(link) || link.length > 500))
    return { ok: false, erro: "O link do mapa precisa começar com https://." };
  if (c.tipo === "terreno" && !endereco && !link)
    return { ok: false, erro: "Informe a localização do terreno (endereço ou link do mapa). Só aparece para quem você aceitar." };
  if (c.tipo === "terreno" && !bairro) return { ok: false, erro: "Informe o bairro do terreno." };

  const dados: Record<string, string | number | string[]> = {};
  for (const campo of CAMPOS[c.tipo]) {
    const bruto = c.dados[campo.chave];
    if (campo.tipo === "multi") {
      const lista = (Array.isArray(bruto) ? bruto : bruto ? [bruto] : []).filter((v) => v in campo.opcoes);
      if (!lista.length) {
        if (campo.obrigatorio) return { ok: false, erro: `Marque: ${campo.rotulo.toLowerCase()}.` };
        continue;
      }
      dados[campo.chave] = [...new Set(lista)];
      continue;
    }
    const v = (Array.isArray(bruto) ? bruto[0] : (bruto ?? "")).trim();
    if (!v) {
      if (campo.obrigatorio) return { ok: false, erro: `Preencha: ${campo.rotulo.toLowerCase()}.` };
      continue;
    }
    if (campo.tipo === "opcao") {
      if (!(v in campo.opcoes)) return { ok: false, erro: `Escolha uma opção em: ${campo.rotulo.toLowerCase()}.` };
      dados[campo.chave] = v;
    } else if (campo.tipo === "numero") {
      const n = numero(v);
      if (!Number.isFinite(n) || n <= 0 || n > 1e11)
        return { ok: false, erro: `Número inválido em: ${campo.rotulo.toLowerCase()}.` };
      dados[campo.chave] = Math.round(n * 100) / 100;
    } else {
      dados[campo.chave] = v.slice(0, campo.max ?? 500);
    }
  }
  return { ok: true, tipo: c.tipo, titulo, resumo, uf, cidade, bairro, dados, privado: { endereco, link_mapa: link || null } };
}

/**
 * Selo "informação completa" (terreno): relação documentada com o terreno, matrícula anexada, estudo de viabilidade,
 * e ônus e certidões verificados. Separa quem tem negócio de verdade de quem só repassa.
 */
export function temSelo(o: Pick<Oportunidade, "tipo" | "dados">): boolean {
  if (o.tipo !== "terreno") return false;
  const d = o.dados;
  return (
    ["proprietario", "opcao_compra", "opcao_permuta", "autorizacao"].includes(String(d.relacao)) &&
    d.matricula_anexada === true &&
    d.estudo === "sim" &&
    d.onus !== "nao_sei" &&
    d.pendencias !== "nao_verificado"
  );
}

const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;

/** Lista "rótulo: valor" dos dados preenchidos, na ordem dos campos do tipo. */
export function descreverDados(tipo: TipoOportunidade, dados: Record<string, unknown>): { rotulo: string; valor: string }[] {
  const linhas: { rotulo: string; valor: string }[] = [];
  for (const c of CAMPOS[tipo]) {
    const v = dados[c.chave];
    if (v === undefined || v === null || v === "") continue;
    let valor: string;
    if (c.tipo === "multi") valor = (Array.isArray(v) ? v : [v]).map((x) => c.opcoes[String(x)] ?? String(x)).join(", ");
    else if (c.tipo === "opcao") valor = c.opcoes[String(v)] ?? String(v);
    else if (c.tipo === "numero")
      valor = c.unidade === "R$" ? reais(Number(v)) : `${Number(v).toLocaleString("pt-BR")}${c.unidade ? ` ${c.unidade}` : ""}`;
    else valor = String(v);
    linhas.push({ rotulo: c.rotulo, valor });
  }
  return linhas;
}

export const BUCKET_OPORTUNIDADES = "oportunidades";
export const TIPOS_ANEXO: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const MAX_ANEXOS = 12;

export function problemaNoAnexo(a: { type: string; size: number }): string | null {
  if (!TIPOS_ANEXO[a.type]) return "Envie PDF ou foto (JPG, PNG ou WEBP).";
  if (a.size > 10 * 1024 * 1024) return "Cada arquivo pode ter até 10 MB.";
  if (!a.size) return "O arquivo está vazio.";
  return null;
}

export const caminhoAnexo = (oportunidadeId: string, tipo: string, id: string) =>
  `${oportunidadeId}/${id}.${TIPOS_ANEXO[tipo] ?? "bin"}`;

export const anexoValido = (oportunidadeId: string, caminho: string) =>
  new RegExp(`^${oportunidadeId}/[0-9a-f-]{36}\\.(pdf|jpg|png|webp)$`, "i").test(caminho);

/** Texto da regra de proteção de quem trouxe a oportunidade (cláusula 7.4 do termo). */
export const REGRA_PROTECAO =
  "Quem conhece uma oportunidade pela NEXIA não negocia por fora com o dono ou com terceiros, sem quem a trouxe e sem a VS " +
  "(cláusula 7.4 do termo). Se o negócio fechar, ele é registrado em Negócios, com a Taxa de Negócio normal.";

/** Rótulo do parecer da VS, como o autor lê. */
export const ROTULO_PARECER: Record<string, string> = {
  em_analise: "Em análise",
  pedido_ajuste: "Pedido de complemento",
  publicada: "Aprovada",
  recusada: "Não aprovada",
  encerrada: "Encerrada",
};

/** Coordenadas escritas no link do mapa (Google Maps e parecidos), quando houver. */
export function coordenadasDoLink(link: string | null | undefined): { lat: number; lng: number } | null {
  if (!link) return null;
  let texto = link;
  try {
    texto = decodeURIComponent(link);
  } catch {}
  const m = texto.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/**
 * Endereço do mapa embutido na página: o ponto exato, se o link trouxer coordenadas;
 * se não, a região (bairro, cidade e UF), sem revelar o endereço por extenso.
 */
export function mapaEmbutido(link: string | null | undefined, local: { bairro?: string | null; cidade: string; uf: string }) {
  const c = coordenadasDoLink(link);
  const q = c ? `${c.lat},${c.lng}` : [local.bairro, local.cidade, local.uf].filter(Boolean).join(", ");
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=${c ? 16 : 14}&output=embed`;
}
