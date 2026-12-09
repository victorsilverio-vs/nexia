/**
 * Registro de negócios e indicações: rótulos, validação dos formulários e contas de exibição.
 * Funções puras (testadas). A taxa que vale é a que o banco grava ao fechar (trigger negocios_proteger).
 */

export const STATUS_NEGOCIO = [
  "novo",
  "em_contato",
  "reuniao_marcada",
  "proposta_enviada",
  "em_negociacao",
  "fechado",
  "perdido",
] as const;
export type StatusNegocio = (typeof STATUS_NEGOCIO)[number];

export const ROTULO_STATUS_NEGOCIO: Record<StatusNegocio, string> = {
  novo: "Novo",
  em_contato: "Em contato",
  reuniao_marcada: "Reunião marcada",
  proposta_enviada: "Proposta enviada",
  em_negociacao: "Em negociação",
  fechado: "Negócio fechado",
  perdido: "Perdido",
};

export const STATUS_ABERTOS: readonly StatusNegocio[] = [
  "novo",
  "em_contato",
  "reuniao_marcada",
  "proposta_enviada",
  "em_negociacao",
];

/** Passos oferecidos no andamento. "Em negociação" só aparece para quem já está nele (registros antigos). */
export function passosOferecidos(atual: StatusNegocio): StatusNegocio[] {
  return STATUS_NEGOCIO.filter((s) => s !== "em_negociacao" || atual === "em_negociacao");
}

/** Prazo do contrato para atualizar o andamento (Termo de Parceria 5.5; Termo de Adesão 6.3). */
export const DIAS_PARA_ATUALIZAR = 15;
/** Percentual quando não há Matriz Comercial vigente ou linha para o serviço (cláusula 6.1). */
export const PERCENTUAL_PADRAO = 5;

export function ehStatus(v: unknown): v is StatusNegocio {
  return typeof v === "string" && (STATUS_NEGOCIO as readonly string[]).includes(v);
}

/** Negócio aberto sem atualização há mais de 15 dias. */
export function parado(status: StatusNegocio, statusEm: Date | string, agora = new Date()): boolean {
  if (!STATUS_ABERTOS.includes(status)) return false;
  const dias = (agora.getTime() - new Date(statusEm).getTime()) / 86_400_000;
  return dias > DIAS_PARA_ATUALIZAR;
}

/** "R$ 12.345,67", "12345,67", "12.345" ou "12345.67" → 12345.67. Null se inválido ou não positivo. */
export function lerValor(texto: string): number | null {
  let v = (texto ?? "").replace(/R\$|\s/g, "");
  if (!v) return null;
  if (v.includes(",")) v = v.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const n = Number(v);
  return n > 0 && n < 1e12 ? n : null;
}

export const moeda = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 }).replace(/ /g, " ");

export const centavos = (v: number) => Math.round(v * 100) / 100;

export type Divisao = { taxa: number; parteIndicador: number; parteVS: number };

/** Taxa de Negócio e divisão com quem indicou, para exibir. */
export function dividirTaxa(valor: number, percentual: number, parteIndicadorPct: number): Divisao {
  const taxa = centavos((valor * percentual) / 100);
  const parteIndicador = centavos((taxa * parteIndicadorPct) / 100);
  return { taxa, parteIndicador, parteVS: centavos(taxa - parteIndicador) };
}

const texto = (fd: FormData, campo: string, max: number) =>
  String(fd.get(campo) ?? "")
    .trim()
    .slice(0, max);

export type NovoNegocio = {
  prestadorId: string | null;
  clienteNome: string;
  clienteContato: string;
  servico: string;
  descricao: string;
  /** Cliente que é membro da NEXIA (null = cliente de fora). */
  clienteMembroId: string | null;
};

export type Leitura<T> = { ok: true; dados: T } | { ok: false; erro: string; erros: Record<string, string> };

/**
 * Formulário de registro. Quem registra é sempre quem indica (ou a equipe): o cliente pode ser alguém de fora
 * ou um membro da NEXIA. Membro: o nome vem do cadastro e o contato só vai depois do aceite dele.
 */
export function lerNovoNegocio(fd: FormData): Leitura<NovoNegocio> {
  const membro = fd.get("cliente_tipo") === "membro";
  const idMembro = texto(fd, "cliente_membro", 60);
  const dados: NovoNegocio = {
    prestadorId: texto(fd, "prestador", 60) || null,
    clienteNome: membro ? "Membro da NEXIA" : texto(fd, "cliente_nome", 200),
    clienteContato: membro ? "" : texto(fd, "cliente_contato", 200),
    servico: texto(fd, "servico", 200),
    descricao: texto(fd, "descricao", 2000),
    clienteMembroId: membro && /^[0-9a-f-]{36}$/i.test(idMembro) ? idMembro : null,
  };
  const erros: Record<string, string> = {};
  if (!dados.prestadorId) erros.prestador = "Escolha para quem é a indicação.";
  if (membro && !dados.clienteMembroId) erros.cliente_membro = "Escolha o membro.";
  if (!membro && dados.clienteNome.length < 2) erros.cliente_nome = "Informe o nome do cliente ou da empresa.";
  if (dados.servico.length < 2) erros.servico = "Informe o serviço.";
  if (dados.clienteMembroId && dados.clienteMembroId === dados.prestadorId)
    erros.cliente_membro = "O cliente não pode ser quem vai atender.";
  if (Object.keys(erros).length) return { ok: false, erro: "Confira os campos destacados.", erros };
  return { ok: true, dados };
}

export type Andamento = {
  status: StatusNegocio;
  servico: string;
  motivoPerda: string | null;
  valorFechado: number | null;
  fechadoEm: string | null;
  descricao: string;
  reuniaoEm: string | null;
  previsaoRecebimento: string | null;
  recorrente: boolean;
  /** Negociação diferenciada: percentual proposto ao Victor (nulo = vale a tabela). */
  percentualProposto: number | null;
  motivoProposta: string | null;
};

/** "8", "8,5" ou "8%" → 8.5. Aceita 0 (comissão zerada precisa de motivo e aprovação). */
function lerPercentualProposto(texto: string): number | null {
  const v = texto.trim().replace("%", "").replace(/\s/g, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(v)) return null;
  const n = Number(v);
  return n >= 0 && n <= 100 ? n : null;
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Formulário de andamento do prestador. Fechado exige valor e data; perdido exige motivo. */
export function lerAndamento(fd: FormData, hoje: string): Leitura<Andamento> {
  const status = String(fd.get("status") ?? "");
  const erros: Record<string, string> = {};
  if (!ehStatus(status)) return { ok: false, erro: "Escolha a situação.", erros: { status: "Escolha a situação." } };
  const servico = texto(fd, "servico", 200);
  if (servico.length < 2) erros.servico = "Informe o serviço.";
  const descricao = texto(fd, "descricao", 2000);
  let valorFechado: number | null = null;
  let fechadoEm: string | null = null;
  let motivoPerda: string | null = null;
  let reuniaoEm: string | null = null;
  let previsaoRecebimento: string | null = null;
  let recorrente = false;
  let percentualProposto: number | null = null;
  let motivoProposta: string | null = null;
  if (status === "reuniao_marcada") {
    const r = texto(fd, "reuniao_em", 10);
    if (r && !DATA.test(r)) erros.reuniao_em = "Data da reunião inválida.";
    reuniaoEm = r || null;
  }
  if (status === "fechado") {
    valorFechado = lerValor(texto(fd, "valor_fechado", 30));
    fechadoEm = texto(fd, "fechado_em", 10);
    if (valorFechado === null) erros.valor_fechado = "Informe o valor fechado (ex.: 120.000,00).";
    if (!DATA.test(fechadoEm) || fechadoEm > hoje) erros.fechado_em = "Informe a data do fechamento (até hoje).";
    previsaoRecebimento = texto(fd, "previsao_recebimento", 10) || null;
    if (!previsaoRecebimento || !DATA.test(previsaoRecebimento))
      erros.previsao_recebimento = "Informe quando o cliente deve pagar (a entrada ou a primeira mensalidade).";
    recorrente = fd.get("recorrente") === "sim";
    if (fd.get("diferenciada") === "sim") {
      percentualProposto = lerPercentualProposto(texto(fd, "percentual_proposto", 10));
      motivoProposta = texto(fd, "motivo_proposta", 1000) || null;
      if (percentualProposto === null) erros.percentual_proposto = "Informe o percentual que você propõe (ex.: 8 ou 8,5).";
      if (!motivoProposta) erros.motivo_proposta = "Conte o motivo para o Victor analisar.";
    }
  }
  if (status === "perdido") {
    motivoPerda = texto(fd, "motivo_perda", 1000);
    if (!motivoPerda) erros.motivo_perda = "Conte por que não fechou.";
  }
  if (Object.keys(erros).length) return { ok: false, erro: "Confira os campos destacados.", erros };
  return {
    ok: true,
    dados: {
      status: status as StatusNegocio,
      servico,
      motivoPerda,
      valorFechado,
      fechadoEm: fechadoEm || null,
      descricao,
      reuniaoEm,
      previsaoRecebimento,
      recorrente,
      percentualProposto,
      motivoProposta,
    },
  };
}

/** Data de hoje em Brasília (AAAA-MM-DD). */
export function hojeEmBrasilia(agora = new Date()): string {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Data simples (AAAA-MM-DD) em formato brasileiro, sem passar por fuso. */
export function dataBR(d: string | null | undefined): string {
  if (!d) return "—";
  const [a, m, dia] = d.slice(0, 10).split("-");
  return `${dia}/${m}/${a}`;
}

/** Serviços da VS que membros e parceiros podem indicar (quem indica recebe 10% de cada pagamento). */
export const SERVICOS_VS = ["Estudo de mercado", "Estudo de viabilidade", "Projeto", "Business plan completo", "VS Advisor"];
