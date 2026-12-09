/**
 * Perfil do parceiro no Hub de Parceiros: lista de serviços, validação e leitura. Funções puras, testadas.
 * Para incluir ou mudar um serviço, edite só SERVICOS_PARCEIRO (o `valor` não muda depois de usado).
 */
import { UFS } from "@/lib/dossie/perguntas";
import { normalizarWhatsapp } from "@/lib/membros/validacao";

export const SERVICOS_PARCEIRO = [
  { valor: "corretagem", rotulo: "Corretagem e imobiliária" },
  { valor: "credito", rotulo: "Crédito e financiamento" },
  { valor: "fundos", rotulo: "Fundos e investidores (funding)" },
  { valor: "incorporacao", rotulo: "Incorporação (parceria em empreendimentos)" },
  { valor: "estruturacao", rotulo: "Estruturação econômica de negócios" },
  { valor: "arquitetura", rotulo: "Projeto de arquitetura e urbanismo" },
  { valor: "engenharia", rotulo: "Engenharia e projetos complementares" },
  { valor: "construcao", rotulo: "Construção" },
  { valor: "topografia", rotulo: "Topografia e georreferenciamento" },
  { valor: "ambiental", rotulo: "Consultoria ambiental" },
  { valor: "juridico", rotulo: "Jurídico" },
  { valor: "contabil", rotulo: "Contabilidade e tributário" },
  { valor: "marketing", rotulo: "Marketing e vendas" },
  { valor: "pesquisa", rotulo: "Pesquisa de mercado" },
  { valor: "avaliacao", rotulo: "Avaliação e perícia" },
  { valor: "seguros", rotulo: "Seguros e garantias" },
  { valor: "tecnologia", rotulo: "Tecnologia e software" },
  { valor: "outro", rotulo: "Outro" },
] as const;

export type ServicoParceiro = (typeof SERVICOS_PARCEIRO)[number]["valor"];

export function rotuloServico(valor: string): string {
  return SERVICOS_PARCEIRO.find((s) => s.valor === valor)?.rotulo ?? valor;
}

export type PerfilParceiro = {
  nomePublico: string;
  servicos: ServicoParceiro[];
  servicosOutro: string;
  atuacaoNacional: boolean;
  ufs: string[];
  regioesDetalhe: string;
  descricao: string;
  condicaoMembros: string;
  cases: string;
  site: string;
  instagram: string;
  contatoNome: string;
  contatoWhatsapp: string; // só dígitos, com 55
  contatoEmail: string;
};

export type LinhaParceiro = {
  perfil_id: string;
  nome_publico: string;
  servicos: string[];
  servicos_outro: string | null;
  atuacao_nacional: boolean;
  ufs: string[];
  regioes_detalhe: string | null;
  descricao: string | null;
  condicao_membros: string | null;
  cases: string | null;
  site: string | null;
  instagram: string | null;
  contato_nome: string | null;
  contato_whatsapp: string | null;
  contato_email: string | null;
  visivel: boolean;
  atualizado_em: string;
  /** Caminho da logomarca no bucket "parceiros-logo". */
  logo?: string | null;
};

export const PERFIL_VAZIO: PerfilParceiro = {
  nomePublico: "",
  servicos: [],
  servicosOutro: "",
  atuacaoNacional: false,
  ufs: [],
  regioesDetalhe: "",
  descricao: "",
  condicaoMembros: "",
  cases: "",
  site: "",
  instagram: "",
  contatoNome: "",
  contatoWhatsapp: "",
  contatoEmail: "",
};

export function deLinha(l: LinhaParceiro | null): PerfilParceiro {
  if (!l) return PERFIL_VAZIO;
  return {
    nomePublico: l.nome_publico ?? "",
    servicos: (l.servicos ?? []).filter(ehServico),
    servicosOutro: l.servicos_outro ?? "",
    atuacaoNacional: l.atuacao_nacional,
    ufs: l.ufs ?? [],
    regioesDetalhe: l.regioes_detalhe ?? "",
    descricao: l.descricao ?? "",
    condicaoMembros: l.condicao_membros ?? "",
    cases: l.cases ?? "",
    site: l.site ?? "",
    instagram: l.instagram ?? "",
    contatoNome: l.contato_nome ?? "",
    contatoWhatsapp: l.contato_whatsapp ?? "",
    contatoEmail: l.contato_email ?? "",
  };
}

export function paraLinha(p: PerfilParceiro) {
  return {
    nome_publico: p.nomePublico,
    servicos: p.servicos,
    servicos_outro: p.servicos.includes("outro") ? p.servicosOutro || null : null,
    atuacao_nacional: p.atuacaoNacional,
    ufs: p.atuacaoNacional ? [] : p.ufs,
    regioes_detalhe: p.regioesDetalhe || null,
    descricao: p.descricao || null,
    condicao_membros: p.condicaoMembros || null,
    cases: p.cases || null,
    site: p.site || null,
    instagram: p.instagram || null,
    contato_nome: p.contatoNome || null,
    contato_whatsapp: p.contatoWhatsapp || null,
    contato_email: p.contatoEmail || null,
  };
}

function ehServico(v: unknown): v is ServicoParceiro {
  return typeof v === "string" && SERVICOS_PARCEIRO.some((s) => s.valor === v);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Endereço do site sempre com https:// (aceita "meusite.com.br"); vazio se não for um endereço. */
export function limparSite(valor: string): string | "invalido" {
  const v = valor.trim();
  if (!v) return "";
  const comEsquema = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(comEsquema);
    if (!u.hostname.includes(".") || /\s/.test(v)) return "invalido";
    return u.protocol === "http:" ? comEsquema.replace(/^http:/i, "https:") : comEsquema;
  } catch {
    return "invalido";
  }
}

/** Instagram como @usuario (aceita o endereço do perfil). */
export function limparInstagram(valor: string): string | "invalido" {
  let v = valor.trim();
  if (!v) return "";
  v = v
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? `@${v}` : "invalido";
}

export type ResultadoValidacao = { ok: true; perfil: PerfilParceiro } | { ok: false; erros: Record<string, string> };

/** Lê e valida o formulário do perfil. */
export function validarPerfilParceiro(fd: FormData): ResultadoValidacao {
  const txt = (c: string, max: number) =>
    String(fd.get(c) ?? "")
      .trim()
      .slice(0, max);
  const erros: Record<string, string> = {};

  const servicos = fd.getAll("servicos").filter(ehServico);
  const ufs = fd.getAll("ufs").filter((u): u is string => typeof u === "string" && (UFS as readonly string[]).includes(u));
  const atuacaoNacional = fd.get("atuacao_nacional") === "on";
  const site = limparSite(txt("site", 300));
  const instagram = limparInstagram(txt("instagram", 100));
  const whatsapp = normalizarWhatsapp(txt("contato_whatsapp", 30));
  const email = txt("contato_email", 200).toLowerCase();

  const perfil: PerfilParceiro = {
    nomePublico: txt("nome_publico", 120),
    servicos,
    servicosOutro: txt("servicos_outro", 200),
    atuacaoNacional,
    ufs: atuacaoNacional ? [] : ufs,
    regioesDetalhe: txt("regioes_detalhe", 500),
    descricao: txt("descricao", 2000),
    condicaoMembros: txt("condicao_membros", 1000),
    cases: txt("cases", 3000),
    site: site === "invalido" ? "" : site,
    instagram: instagram === "invalido" ? "" : instagram,
    contatoNome: txt("contato_nome", 120),
    contatoWhatsapp: whatsapp === "invalido" || whatsapp === null ? "" : whatsapp,
    contatoEmail: email,
  };

  if (perfil.nomePublico.length < 2) erros.nome_publico = "Informe o nome que os membros vão ver.";
  if (!servicos.length) erros.servicos = "Escolha pelo menos um serviço.";
  if (servicos.includes("outro") && perfil.servicosOutro.length < 2) erros.servicos_outro = "Qual outro serviço?";
  if (!atuacaoNacional && !ufs.length) erros.ufs = "Escolha os estados onde atende, ou marque que atende o Brasil todo.";
  if (perfil.descricao.length < 20) erros.descricao = "Conte em algumas linhas o que você faz (mínimo 20 caracteres).";
  if (perfil.condicaoMembros.length < 5) erros.condicao_membros = "Informe a condição especial para membros NEXIA.";
  if (site === "invalido") erros.site = "Confira o endereço do site.";
  if (instagram === "invalido") erros.instagram = "Confira o @ do Instagram.";
  if (whatsapp === "invalido") erros.contato_whatsapp = "WhatsApp com DDD, ex.: (62) 99999-0000.";
  if (email && !EMAIL.test(email)) erros.contato_email = "Confira o e-mail.";
  if (!perfil.contatoWhatsapp && !perfil.contatoEmail)
    erros.contato_whatsapp = "Informe pelo menos um contato: WhatsApp ou e-mail.";

  return Object.keys(erros).length ? { ok: false, erros } : { ok: true, perfil };
}

/** O perfil tem o mínimo para aparecer no Hub? (A equipe só publica perfis completos.) */
export function perfilCompleto(l: LinhaParceiro | null): boolean {
  if (!l) return false;
  return (
    l.nome_publico.trim().length >= 2 &&
    l.servicos.length > 0 &&
    (l.atuacao_nacional || l.ufs.length > 0) &&
    (l.descricao ?? "").length >= 20 &&
    Boolean(l.contato_whatsapp || l.contato_email)
  );
}

export function textoRegioes(l: Pick<LinhaParceiro, "atuacao_nacional" | "ufs">): string {
  if (l.atuacao_nacional) return "Brasil todo";
  return l.ufs.length ? [...l.ufs].sort().join(", ") : "Não informado";
}

/** Filtra a vitrine por serviço e estado (quem atende o Brasil todo entra em qualquer estado). */
export function filtrarVitrine<T extends Pick<LinhaParceiro, "servicos" | "ufs" | "atuacao_nacional">>(
  lista: T[],
  filtro: { servico?: string; uf?: string },
): T[] {
  return lista.filter(
    (p) =>
      (!filtro.servico || p.servicos.includes(filtro.servico)) && (!filtro.uf || p.atuacao_nacional || p.ufs.includes(filtro.uf)),
  );
}

/** Bucket privado das logomarcas dos parceiros (pasta = perfil do parceiro). */
export const BUCKET_LOGO = "parceiros-logo";
export const TIPOS_LOGO = ["image/png", "image/jpeg", "image/webp"];
export const TAMANHO_MAX_LOGO = 2 * 1024 * 1024;

/** Confere o arquivo da logo antes de enviar. Devolve a mensagem de erro, ou null se está certo. */
export function problemaNaLogo(arquivo: { type: string; size: number }): string | null {
  if (!TIPOS_LOGO.includes(arquivo.type)) return "Envie a logo em PNG, JPG ou WEBP.";
  if (arquivo.size > TAMANHO_MAX_LOGO) return "A logo pode ter até 2 MB.";
  return null;
}

/** Caminho novo para a logo: sempre na pasta do parceiro, com nome único (troca não reaproveita cache). */
export function caminhoLogo(perfilId: string, tipo: string, id: string): string {
  const ext = tipo === "image/png" ? "png" : tipo === "image/webp" ? "webp" : "jpg";
  return `${perfilId}/logo-${id}.${ext}`;
}
