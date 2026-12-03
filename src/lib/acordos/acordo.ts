/**
 * Acordos comerciais (Matriz Comercial individual): validação das linhas e texto que a pessoa aceita.
 * Funções puras, testadas. O texto aceito fica em aceites_termo (termo = 'acordo_comercial').
 */
import { escaparMd, formatarDocumento } from "@/lib/termos/termo";

export const TERMO_ACORDO = "acordo_comercial";
export const FINALIDADE_ACORDO = "aceite_acordo";
export const MAX_LINHAS = 30;

export type LinhaAcordo = {
  /** Serviço ou tipo de negócio. Ex.: "Venda de unidades (corretagem)". */
  servico: string;
  /** Percentual, de 0 a 100. */
  percentual: number;
  /** Sobre o quê incide. Ex.: "comissão recebida pelo parceiro", "valor do crédito liberado". */
  base: string;
  observacao: string;
};

export type StatusAcordo = "rascunho" | "enviado" | "aceito" | "substituido" | "cancelado";

export const ROTULO_STATUS_ACORDO: Record<StatusAcordo, string> = {
  rascunho: "Rascunho (só a equipe vê)",
  enviado: "Esperando o aceite",
  aceito: "Aceito, em vigor",
  substituido: "Substituído por versão nova",
  cancelado: "Cancelado",
};

/** "1,5" ou "1.5" ou "2%" → 1.5. Null se não for número entre 0 e 100. */
export function lerPercentual(valor: string): number | null {
  const v = valor.trim().replace("%", "").replace(/\s/g, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(v)) return null;
  const n = Number(v);
  return n > 0 && n <= 100 ? n : null;
}

export function formatarPercentual(n: number): string {
  return `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

export type ResultadoAcordo =
  | { ok: true; linhas: LinhaAcordo[]; condicoes: string }
  | { ok: false; erro: string; erros: Record<string, string> };

/** Lê as linhas do formulário (campos repetidos servico/percentual/base/observacao). Linhas vazias são ignoradas. */
export function validarAcordo(fd: FormData): ResultadoAcordo {
  const lista = (c: string) => fd.getAll(c).map((v) => String(v ?? ""));
  const servicos = lista("servico");
  const percentuais = lista("percentual");
  const bases = lista("base");
  const observacoes = lista("observacao");
  const erros: Record<string, string> = {};
  const linhas: LinhaAcordo[] = [];

  servicos.forEach((s, i) => {
    const servico = s.trim().slice(0, 200);
    const pctTexto = (percentuais[i] ?? "").trim();
    const base = (bases[i] ?? "").trim().slice(0, 200);
    const observacao = (observacoes[i] ?? "").trim().slice(0, 500);
    if (!servico && !pctTexto && !base && !observacao) return;
    const percentual = lerPercentual(pctTexto);
    if (!servico) erros[`servico_${i}`] = "Informe o serviço.";
    if (percentual === null) erros[`percentual_${i}`] = "Percentual entre 0 e 100 (ex.: 1,5).";
    if (!base) erros[`base_${i}`] = "Sobre o quê incide?";
    if (servico && percentual !== null && base) linhas.push({ servico, percentual, base, observacao });
  });

  const condicoes = String(fd.get("condicoes") ?? "")
    .trim()
    .slice(0, 4000);
  if (!linhas.length && !Object.keys(erros).length && !condicoes) {
    return { ok: false, erro: "Preencha pelo menos uma linha ou as condições adicionais.", erros };
  }
  if (servicos.length > MAX_LINHAS) return { ok: false, erro: `No máximo ${MAX_LINHAS} linhas.`, erros };
  if (Object.keys(erros).length) return { ok: false, erro: "Confira as linhas destacadas.", erros };
  return { ok: true, linhas, condicoes };
}

/** Linhas gravadas no banco (jsonb) → tipo seguro. */
export function linhasDoBanco(valor: unknown): LinhaAcordo[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((l) => {
    if (typeof l !== "object" || l === null) return [];
    const o = l as Record<string, unknown>;
    const percentual = typeof o.percentual === "number" ? o.percentual : Number(o.percentual);
    if (typeof o.servico !== "string" || !Number.isFinite(percentual)) return [];
    return [{ servico: o.servico, percentual, base: String(o.base ?? ""), observacao: String(o.observacao ?? "") }];
  });
}

export type DadosTextoAcordo = {
  versao: number;
  papel: "membro" | "parceiro";
  nome: string;
  tipoPessoa: "pf" | "pj" | null;
  documento: string | null;
  email: string;
  linhas: LinhaAcordo[];
  condicoes: string;
};

const celula = (t: string) => escaparMd(t) || "—"; // escaparMd já escapa a barra vertical da tabela

/** Texto do acordo, em Markdown, exatamente como a pessoa aceita (o hash é calculado sobre ele). */
export function textoAcordo(d: DadosTextoAcordo): string {
  const parceiro = d.papel === "parceiro";
  const parte = parceiro ? "PARCEIRO" : "MEMBRO";
  const termo = parceiro ? "Termo de Parceria – Hub de Parceiros NEXIA" : "Termo de Adesão – Membro NEXIA";
  const doc = d.documento
    ? `, inscrito(a) no ${d.tipoPessoa === "pj" ? "CNPJ" : "CPF"} sob o nº ${formatarDocumento(d.documento)}`
    : "";
  const tabela = d.linhas.length
    ? [
        "| Serviço ou negócio | Percentual | Base de cálculo | Observação |",
        "|---|---|---|---|",
        ...d.linhas.map(
          (l) => `| ${celula(l.servico)} | ${formatarPercentual(l.percentual)} | ${celula(l.base)} | ${celula(l.observacao)} |`,
        ),
      ].join("\n")
    : "Sem percentuais específicos nesta versão.";

  return [
    `# Acordo Comercial – Matriz Comercial individual (versão ${d.versao})`,
    "## Das partes",
    "**VS DESENVOLVIMENTO IMOBILIÁRIO LTDA.**, inscrita no CNPJ sob o nº 54.867.919/0001-06, titular e operadora da plataforma **NEXIA**, doravante **VS**; e",
    `**${escaparMd(d.nome).toUpperCase()}**${doc}, e-mail ${escaparMd(d.email)}, doravante **${parte}**.`,
    "## 1. Do objeto",
    `1.1. Este Acordo registra as condições comerciais específicas combinadas entre a VS e o ${parte} e integra o ${termo} aceito pelo ${parte} na Plataforma, como Matriz Comercial individual.`,
    `1.2. No que for diferente, este Acordo prevalece sobre as condições padrão do ${termo} e da Matriz Comercial geral. No que não tratar, valem as condições padrão.`,
    "## 2. Das condições",
    tabela,
    d.condicoes.trim() ? `2.1. Condições adicionais: ${escaparMd(d.condicoes)}` : "",
    "## 3. Da vigência",
    `3.1. Esta versão vale a partir do aceite na Plataforma, para indicações e negócios posteriores, e substitui as versões anteriores deste Acordo. Negócios originados de indicações anteriores seguem a versão vigente na data da indicação.`,
    "3.2. O aceite eletrônico na Plataforma, com confirmação por código enviado ao e-mail, vale como assinatura deste Acordo (MP nº 2.200-2/2001 e Lei nº 14.063/2020).",
  ]
    .filter(Boolean)
    .join("\n\n")
    .concat("\n");
}
