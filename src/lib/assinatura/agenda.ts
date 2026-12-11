/**
 * Para onde o endereço fixo de assinatura (/assinar) manda a pessoa, conforme o momento.
 * Horários em Brasília (UTC-3; o Brasil não tem horário de verão desde 2019).
 *
 * Para mudar um link ou um horário, edite só esta lista. Cada faixa vale do seu `inicio`
 * até o `inicio` da próxima; a última vale para sempre.
 */

export type CicloAssinatura = "lancamento_3m" | "mensal";

export type Faixa = {
  inicio: string;
  destino: string;
  rotulo: string;
  /** Só faixas de pagamento (links do Asaas) têm ciclo e valores. */
  ciclo?: CicloAssinatura;
  valorTotal?: number;
  parcelas?: number;
  /**
   * Quem paga por esta faixa vira membro (padrão) ou parceiro do Hub. "conforme_cadastro":
   * quem já tem conta mantém o papel (parceiro continua parceiro); conta nova entra como membro
   * e o admin muda para parceiro na ficha, se for o caso (turma fundadora).
   */
  perfil?: "membro" | "parceiro" | "conforme_cadastro";
};

const GRUPO_WHATSAPP = "https://chat.whatsapp.com/H298uWOEuJZ1dox3rUaKmJ";

export const AGENDA: Faixa[] = [
  { inicio: "2000-01-01T00:00:00-03:00", destino: GRUPO_WHATSAPP, rotulo: "Antes da abertura: grupo da live" },
  {
    inicio: "2026-12-09T20:30:00-03:00",
    destino: "https://www.asaas.com/c/78l36cbtjrquuc7l",
    rotulo: "Lançamento 50%",
    ciclo: "lancamento_3m",
    valorTotal: 745.5,
    parcelas: 3,
  },
  {
    // 50% estendido até quinta 10/12 às 23h59 (queda de energia em SP durante a live); a escada anda um dia.
    inicio: "2026-12-11T00:00:00-03:00",
    destino: "https://www.asaas.com/c/qp5drpqryp8ccnd8",
    rotulo: "Lançamento 40%",
    ciclo: "lancamento_3m",
    valorTotal: 894.6,
    parcelas: 3,
  },
  {
    inicio: "2026-12-12T00:00:00-03:00",
    destino: "https://www.asaas.com/c/b0ycmo4shgsbcj8h",
    rotulo: "Lançamento 30%",
    ciclo: "lancamento_3m",
    valorTotal: 1043.7,
    parcelas: 3,
  },
  {
    inicio: "2026-12-13T00:00:00-03:00",
    destino: "https://www.asaas.com/c/dgril81tu2fwupb8",
    rotulo: "Lançamento 20%",
    ciclo: "lancamento_3m",
    valorTotal: 1192.8,
    parcelas: 3,
  },
  {
    inicio: "2026-12-14T00:00:00-03:00",
    destino: "https://www.asaas.com/c/a29sevxpmglinqwy",
    rotulo: "Assinatura mensal R$ 497",
    ciclo: "mensal",
    valorTotal: 497,
    parcelas: 1,
  },
];

export function faixaVigente(agora: Date, agenda: Faixa[] = AGENDA): Faixa {
  let vigente = agenda[0];
  for (const faixa of agenda) {
    if (agora.getTime() >= new Date(faixa.inicio).getTime()) vigente = faixa;
  }
  return vigente;
}

/** Identificador do link do Asaas: o trecho depois de /c/ no endereço (é o mesmo id que o Asaas manda no aviso). */
export function idLinkAsaas(url: string): string | null {
  // Aceita https://www.asaas.com/c/<id> e variações como https://www.asaas.com/000/c/<id>
  const m = url.match(/asaas\.com\/(?:[^/?#]+\/)?c\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

/** Faixa de pagamento correspondente a um link do Asaas, ou null se o link não é da NEXIA. */
export function faixaPorLinkAsaas(linkId: string | null | undefined, agenda: Faixa[] = AGENDA): Faixa | null {
  if (!linkId) return null;
  return agenda.find((f) => f.ciclo && idLinkAsaas(f.destino) === linkId) ?? null;
}

export type Oferta = {
  faixa: Faixa;
  /** Valor de cada parcela (lançamento) ou da mensalidade. */
  parcela: number;
  /** Quando esta condição deixa de valer (início da próxima faixa), ou null se não acaba. */
  terminaEm: Date | null;
  /** A próxima condição, se for pior (preço maior) que a atual. */
  proxima: { rotulo: string; parcela: number } | null;
};

/** Oferta do momento, para a página de assinatura. Null antes da abertura (vai para o grupo). */
export function ofertaVigente(agora: Date, agenda: Faixa[] = AGENDA): Oferta | null {
  const faixa = faixaVigente(agora, agenda);
  if (!faixa.ciclo || !faixa.valorTotal) return null;
  const parcela = Math.round((faixa.valorTotal / (faixa.parcelas ?? 1)) * 100) / 100;
  const i = agenda.indexOf(faixa);
  const seguinte = agenda[i + 1];
  return {
    faixa,
    parcela,
    terminaEm: seguinte ? new Date(seguinte.inicio) : null,
    proxima: seguinte?.valorTotal
      ? { rotulo: seguinte.rotulo, parcela: Math.round((seguinte.valorTotal / (seguinte.parcelas ?? 1)) * 100) / 100 }
      : null,
  };
}

/** Código do link de pagamento do Asaas (https://www.asaas.com/c/<código>), ou null se o destino não é um link do Asaas. */
export function codigoLinkAsaas(destino: string): string | null {
  const m = /^https:\/\/www\.asaas\.com\/c\/([A-Za-z0-9]{4,40})$/.exec(destino);
  return m ? m[1] : null;
}

export type LinkParaConferir = { codigo: string; rotulo: string; inicio: Date; fim: Date | null };

/** Quanto antes de uma faixa começar o link dela já é conferido (dá tempo de reativar). */
export const ANTECEDENCIA_CONFERENCIA_MS = 48 * 3_600_000;

/**
 * Links do Asaas que precisam estar ativos: o da faixa vigente e os das faixas que começam nas próximas 48 h.
 * O alarme confere cada um de hora em hora.
 */
export function linksParaConferir(agora: Date, agenda: Faixa[] = AGENDA): LinkParaConferir[] {
  const lista: LinkParaConferir[] = [];
  agenda.forEach((faixa, i) => {
    const codigo = codigoLinkAsaas(faixa.destino);
    if (!codigo) return;
    const inicio = new Date(faixa.inicio);
    const fim = agenda[i + 1] ? new Date(agenda[i + 1].inicio) : null;
    const vigente = inicio <= agora && (!fim || agora < fim);
    const embreve = inicio > agora && inicio.getTime() - agora.getTime() <= ANTECEDENCIA_CONFERENCIA_MS;
    if (vigente || embreve) lista.push({ codigo, rotulo: faixa.rotulo, inicio, fim });
  });
  return lista;
}

export type SituacaoLinkAsaas = { ativo: boolean; apagado: boolean; encerraEm: string | null };

/**
 * O que está errado com o link, em português, ou null se está tudo certo. Problema: desativado, apagado ou
 * com data de encerramento antes do último dia da faixa (o Asaas desliga o link sozinho nessa data).
 */
export function problemaDoLink(link: LinkParaConferir, s: SituacaoLinkAsaas | null): string | null {
  if (!s) return "não consegui conferir no Asaas (o link não foi encontrado)";
  if (s.apagado) return "o link foi apagado no Asaas";
  if (!s.ativo) return "o link está desativado no Asaas";
  if (s.encerraEm && link.fim) {
    const ultimoDia = new Date(link.fim.getTime() - 60_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    if (s.encerraEm < ultimoDia)
      return `o link tem data de encerramento em ${s.encerraEm.split("-").reverse().join("/")}, antes do fim da faixa`;
  }
  return null;
}
