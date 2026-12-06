/**
 * Termo de Adesão: preenchimento com os dados do membro, validações e prova do aceite.
 * Funções puras (testadas). O registro do aceite fica em aceites_termo.
 */
import { createHash, randomInt } from "node:crypto";
import { MODELO_ADESAO_MEMBRO } from "./modelo-adesao-membro";
import { MODELO_PARCERIA } from "./modelo-parceria";
import { formatarWhatsapp } from "@/lib/membros/validacao";

export type DefTermo = {
  termo: "adesao_membro" | "parceria_hub";
  versao: string;
  titulo: string;
  modelo: string;
  /** Finalidade do código de confirmação por e-mail. */
  finalidade: string;
};

export const TERMO_ADESAO = {
  termo: "adesao_membro",
  versao: "v3-2026-12-05",
  titulo: "Termo de Adesão – Membro NEXIA",
  modelo: MODELO_ADESAO_MEMBRO,
  finalidade: "aceite_adesao",
} as const satisfies DefTermo;

export const TERMO_PARCERIA = {
  termo: "parceria_hub",
  versao: "v3-2026-12-05",
  titulo: "Termo de Parceria – Hub de Parceiros NEXIA",
  modelo: MODELO_PARCERIA,
  finalidade: "aceite_parceria",
} as const satisfies DefTermo;

/** Termo que cada papel aceita na primeira entrada (equipe e admin não aceitam termo). */
export function termoDoPapel(papel: string): DefTermo | null {
  if (papel === "membro") return TERMO_ADESAO;
  if (papel === "parceiro") return TERMO_PARCERIA;
  return null;
}

export type TipoPessoa = "pf" | "pj";

export type DadosParte = {
  tipoPessoa: TipoPessoa;
  nome: string;
  documento: string; // só dígitos
  endereco: string;
  email: string;
  whatsapp: string;
  representanteNome?: string;
  representanteCpf?: string; // só dígitos
  representanteCargo?: string;
};

export type EscolhaMapa = "com_nome" | "anonimo" | "nao";
export type Escolhas = { conexoes: boolean; mapa: EscolhaMapa; gravacao: boolean };

export type RegistroAceite = { aceitoEm: Date; emailConfirmado: string; ip: string | null; hash: string; versao: string };

// --- documentos -------------------------------------------------------------

export const soDigitos = (v: string) => (v ?? "").replace(/\D/g, "");

export function cpfValido(valor: string): boolean {
  const c = soDigitos(valor);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  const dv = (base: string, pesoInicial: number) => {
    const soma = base.split("").reduce((s, d, i) => s + Number(d) * (pesoInicial - i), 0);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(c.slice(0, 9), 10) === Number(c[9]) && dv(c.slice(0, 10), 11) === Number(c[10]);
}

export function cnpjValido(valor: string): boolean {
  const c = soDigitos(valor);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = (base: string) => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = base.split("").reduce((s, d, i) => s + Number(d) * pesos[i], 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(c.slice(0, 12)) === Number(c[12]) && dv(c.slice(0, 13)) === Number(c[13]);
}

export function formatarDocumento(valor: string): string {
  const d = soDigitos(valor);
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  return d;
}

export function validarDadosParte(d: DadosParte): Record<string, string> {
  const erros: Record<string, string> = {};
  if (d.nome.trim().length < 3) erros.nome = d.tipoPessoa === "pj" ? "Informe a razão social." : "Informe o nome completo.";
  if (d.tipoPessoa === "pf" && !cpfValido(d.documento)) erros.documento = "CPF inválido.";
  if (d.tipoPessoa === "pj" && !cnpjValido(d.documento)) erros.documento = "CNPJ inválido.";
  if (d.endereco.trim().length < 10) erros.endereco = "Informe o endereço completo, com cidade e CEP.";
  if (d.tipoPessoa === "pj") {
    if ((d.representanteNome ?? "").trim().length < 3) erros.representanteNome = "Informe quem representa a empresa.";
    if (!cpfValido(d.representanteCpf ?? "")) erros.representanteCpf = "CPF do representante inválido.";
  }
  return erros;
}

// --- texto ------------------------------------------------------------------

/** Escapa caracteres que mudariam a formatação do Markdown ou injetariam HTML. */
export function escaparMd(texto: string): string {
  return (texto ?? "")
    .replace(/[\\`*_{}\[\]()#+!|>~<]/g, (c) => `\\${c}`)
    .replace(/\s+/g, " ")
    .trim();
}

const moeda = (v: number) =>
  v
    .toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .replace(/\u00a0/g, " ");

export type AssinaturaResumo = { ciclo: "lancamento_3m" | "mensal"; origem: string; valorTotal: number | null };

/**
 * Condição promocional do termo (cláusula 3.2 do membro, 6.7.1 do parceiro): a combinada pela equipe,
 * a do lançamento/turma fundadora (vinda da assinatura), ou nenhuma.
 */
export function textoCondicaoPromocional(
  assinatura: AssinaturaResumo | null,
  condicaoManual: string | null,
  termo: DefTermo["termo"] = "adesao_membro",
): string {
  if (condicaoManual?.trim()) return escaparMd(condicaoManual) + ".";
  if (termo === "parceria_hub" && assinatura?.origem === "Parceiro permuta") {
    return (
      "a Contribuição de Parceria da Cláusula 6.7 é substituída por permuta de serviços com a VS, nas condições do " +
      "Termo Complementar entre as Partes; enquanto a permuta vigorar, não há cobrança mensal."
    );
  }
  if (termo === "parceria_hub" && assinatura?.origem === "Parceiro isento") {
    return (
      "isenção da Contribuição de Parceria da Cláusula 6.7, nas condições do Acordo Comercial entre as Partes; " +
      "enquanto a isenção vigorar, não há cobrança mensal."
    );
  }
  if (assinatura?.ciclo === "lancamento_3m" && assinatura.valorTotal) {
    const referente = termo === "parceria_hub" ? "de Contribuição de Parceria" : "de assinatura";
    return (
      `condição de lançamento (${escaparMd(assinatura.origem)}): pagamento único de ${moeda(assinatura.valorTotal)} ` +
      `referente aos 3 (três) primeiros meses ${referente}, contados da adesão, parcelável conforme a plataforma de pagamentos.`
    );
  }
  return "não há.";
}

export function textoEscolhas(e: Escolhas): string {
  const sim = (v: boolean) => (v ? "autoriza" : "não autoriza");
  const mapa = {
    com_nome: "exibir com o nome do MEMBRO e do empreendimento",
    anonimo: "exibir sem identificação (apenas região e tipo de empreendimento)",
    nao: "não exibir",
  }[e.mapa];
  return `(i) uso do dossiê para sugerir conexões: ${sim(e.conexoes)}; (ii) NEXIA Maps: ${mapa}; (iii) gravação e transcrição de reuniões: ${sim(e.gravacao)}`;
}

export function textoArbitragem(
  tipo: TipoPessoa,
  aceitaArbitragem: boolean | null,
  termo: DefTermo["termo"] = "adesao_membro",
): string {
  if (termo === "parceria_hub") {
    return aceitaArbitragem
      ? "**O PARCEIRO concordou expressamente com a Cláusula 11 (arbitragem), em campo destacado e separado, no aceite deste Termo na Plataforma (art. 4º, § 2º, da Lei nº 9.307/1996).**"
      : "O PARCEIRO não concordou com a arbitragem da Cláusula 11.2; eventual controvérsia será resolvida no foro de Brasília/DF.";
  }
  if (tipo === "pf") return "Por se tratar de MEMBRO pessoa física, aplica-se a cláusula 12.3.";
  return aceitaArbitragem
    ? "**O MEMBRO concordou expressamente com a cláusula 12.2, em campo destacado e separado, no aceite deste Termo na Plataforma (art. 4º, § 2º, da Lei nº 9.307/1996).**"
    : "O MEMBRO não concordou com a cláusula 12.2; eventual controvérsia será resolvida no foro de Brasília/DF.";
}

export function textoRegistro(r: RegistroAceite | null): string {
  if (!r) return "";
  const quando = r.aceitoEm.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "long", timeStyle: "medium" });
  return [
    "## Registro do aceite eletrônico",
    `Aceito na Plataforma NEXIA em ${quando} (horário de Brasília), com confirmação por código enviado ao e-mail ${escaparMd(r.emailConfirmado)}` +
      `${r.ip ? `, a partir do endereço IP ${escaparMd(r.ip)}` : ""}. Versão do Termo: ${escaparMd(r.versao)}. ` +
      `Código de integridade (SHA-256 do texto aceito): ${r.hash}.`,
  ].join("\n\n");
}

export type DadosPreenchimento = {
  dados: DadosParte;
  condicaoPromocional: string;
  escolhas: Escolhas;
  aceitaArbitragem: boolean | null;
  /** Qual termo está sendo preenchido (muda só o texto da arbitragem). Padrão: adesão de membro. */
  termo?: DefTermo["termo"];
};

/** Texto do termo preenchido, sem o registro do aceite (é sobre ele que se calcula o hash). */
export function preencherTermo(modelo: string, p: DadosPreenchimento): string {
  const d = p.dados;
  const pj = d.tipoPessoa === "pj";
  const valores: Record<string, string> = {
    nome: escaparMd(d.nome).toUpperCase(),
    tipo_documento: pj ? "CNPJ" : "CPF",
    documento: formatarDocumento(d.documento),
    endereco: escaparMd(d.endereco),
    email: escaparMd(d.email),
    whatsapp: escaparMd(formatarWhatsapp(d.whatsapp) || "não informado"),
    representante: pj
      ? `, neste ato representada por ${escaparMd(d.representanteNome ?? "")}` +
        `${d.representanteCargo?.trim() ? `, ${escaparMd(d.representanteCargo)}` : ""}, CPF ${formatarDocumento(d.representanteCpf ?? "")}`
      : "",
    condicao_promocional: p.condicaoPromocional,
    escolhas_8_3: textoEscolhas(p.escolhas),
    aceite_arbitragem: textoArbitragem(d.tipoPessoa, p.aceitaArbitragem, p.termo),
    registro_aceite: "",
  };
  return modelo.replace(/\{\{(\w+)\}\}/g, (_, chave: string) => valores[chave] ?? "").trimEnd() + "\n";
}

export function hashTexto(texto: string): string {
  return createHash("sha256").update(texto, "utf8").digest("hex");
}

/** Texto final para guardar e enviar: o termo aceito + o registro do aceite. */
export function termoComRegistro(textoAceito: string, registro: RegistroAceite): string {
  return `${textoAceito.trimEnd()}\n\n${textoRegistro(registro)}\n`;
}

// --- código de confirmação por e-mail --------------------------------------

export const VALIDADE_CODIGO_MIN = 15;
export const TENTATIVAS_CODIGO = 5;

export function gerarCodigo(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashCodigo(perfilId: string, codigo: string): string {
  return createHash("sha256")
    .update(`${perfilId}:${soDigitos(codigo)}`)
    .digest("hex");
}
