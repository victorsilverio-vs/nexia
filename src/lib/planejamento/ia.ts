import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { normalizarConteudo, type Conteudo } from "./conteudo";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { DIRETRIZES, ESQUEMA_RESPOSTA } from "./diretrizes";

export const MODELO_IA = "claude-opus-5-5";

export function iaConfigurada(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export type EntradaIA = {
  primeiroNome: string;
  dossie: string;
  empreendimentos: string;
  trajetoria: string;
  /** Etapa (1 a 7) do empreendimento principal, se a equipe já definiu. */
  etapaAtual: number | null;
  orientacoes: string;
  exemplos: string[];
  /** Dica do Victor sobre este membro (o que ele sabe da pessoa ou anotou na reunião). */
  dica?: string;
  /** Rascunho atual, em texto, para a IA partir dele quando houver dica. */
  rascunhoAtual?: string;
  /** Encontros da NEXIA com dia e horário, como o admin configurou ("Board NEXIA: Segundas, das 15h..."). */
  encontros?: string;
};

export class FalhaIA extends Error {}

/** Monta o pedido. Separado para ser testado sem chamar a API. */
export function montarPedido(e: EntradaIA) {
  const sistema =
    DIRETRIZES +
    (e.orientacoes.trim() ? `\n\nOrientações do Victor (prevalecem sobre o que estiver acima):\n${e.orientacoes.trim()}` : "") +
    (e.exemplos.length
      ? `\n\nPlanejamentos já aprovados pelo Victor, para referência de estilo e profundidade (são de outras pessoas: não copie fatos deles):\n${e.exemplos
          .map((x, i) => `<exemplo_${i + 1}>\n${x}\n</exemplo_${i + 1}>`)
          .join("\n")}`
      : "");
  const usuario =
    `Prepare o rascunho do planejamento estratégico de ${e.primeiroNome}.\n\n` +
    `<dossie>\n${e.dossie}\n</dossie>\n\n` +
    `<empreendimentos>\n${e.empreendimentos || "(nenhum cadastrado)"}\n</empreendimentos>\n\n` +
    `<trajetoria_calculada>\n${e.trajetoria}\n</trajetoria_calculada>\n\n` +
    (e.encontros?.trim() ? `<encontros>\n${e.encontros.trim()}\n</encontros>\n\n` : "") +
    `<etapa_atual>\n${
      e.etapaAtual && e.etapaAtual >= 1 && e.etapaAtual <= 7
        ? `${e.etapaAtual}. ${ETAPAS[e.etapaAtual - 1]}`
        : "Não definida pela equipe. Deduza do dossiê (quem ainda não tem terreno negociado está na etapa 1) e use essa etapa em todo o plano de ação."
    }\n</etapa_atual>` +
    (e.dica?.trim()
      ? `\n\n<ajuste_do_victor>\n${e.dica.trim()}\n</ajuste_do_victor>\n\n` +
        "O Victor conhece este membro ou conversou com ele. O ajuste acima prevalece sobre o dossiê e sobre o rascunho anterior sempre que divergirem: reescreva o que for preciso, mesmo que o plano mude bastante. Continue sem inventar números." +
        (e.rascunhoAtual?.trim()
          ? `\n\n<rascunho_anterior>\n${e.rascunhoAtual.trim()}\n</rascunho_anterior>\nAproveite do rascunho anterior só o que continuar valendo depois do ajuste.`
          : "")
      : "");
  return { sistema, usuario };
}

/** Gera o rascunho. Lança FalhaIA com mensagem curta (sem dados pessoais) em caso de problema. */
export async function gerarRascunhoIA(e: EntradaIA): Promise<{ conteudo: Conteudo; bruto: unknown; modelo: string }> {
  if (!iaConfigurada()) throw new FalhaIA("IA não configurada (falta ANTHROPIC_API_KEY).");
  const cliente = new Anthropic({ timeout: 240_000, maxRetries: 1 });
  const { sistema, usuario } = montarPedido(e);

  let resposta;
  try {
    resposta = await cliente.beta.messages.create({
      model: MODELO_IA,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "high", format: { type: "json_schema", schema: ESQUEMA_RESPOSTA } },
      system: [{ type: "text", text: sistema, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: usuario }],
    });
  } catch (erro) {
    throw new FalhaIA(traduzirErro(erro));
  }

  if (resposta.stop_reason === "refusal") throw new FalhaIA("A IA recusou o pedido.");
  if (resposta.stop_reason === "max_tokens") throw new FalhaIA("A resposta da IA ficou incompleta.");
  const texto = resposta.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new FalhaIA("A IA devolveu um formato inesperado.");
  }
  return { conteudo: normalizarConteudo(bruto), bruto, modelo: resposta.model };
}

/**
 * Traduz o erro da chamada em mensagem curta para o admin. Não usa só `instanceof` (o pacote pode ser
 * carregado duas vezes no servidor e a comparação falhar); olha o status e o nome. A mensagem da API
 * não contém dados do membro, então vai junto (cortada) para facilitar o diagnóstico.
 */
export function traduzirErro(erro: unknown): string {
  const e = (erro ?? {}) as { status?: unknown; name?: unknown; message?: unknown; cause?: unknown };
  const status = typeof e.status === "number" ? e.status : undefined;
  const nome = typeof e.name === "string" ? e.name : "";
  const bruta = typeof e.message === "string" ? e.message : String(erro);
  const causa =
    e.cause && typeof (e.cause as { message?: unknown }).message === "string"
      ? ` (${(e.cause as { message: string }).message})`
      : "";
  const detalhe = (bruta + causa)
    .replace(/sk-ant-[\w-]+/g, "[chave]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);

  if (status === 401 || nome === "AuthenticationError") return "Chave da Anthropic inválida.";
  if (status === 403 || nome === "PermissionDeniedError") return `A chave não tem permissão para usar a IA. ${detalhe}`;
  if (status === 402 || /credit|billing|spend/i.test(bruta)) return `Sem crédito na conta da Anthropic. ${detalhe}`;
  if (status === 429 || nome === "RateLimitError") return `Limite de uso da IA atingido. Tente em alguns minutos. ${detalhe}`;
  if (nome === "APIConnectionTimeoutError" || /timed? ?out/i.test(bruta)) return "A IA demorou demais para responder.";
  if (status !== undefined) return `A IA respondeu com erro (${status}): ${detalhe}`;
  return `Falha ao chamar a IA (${nome || "erro"}): ${detalhe}`;
}
