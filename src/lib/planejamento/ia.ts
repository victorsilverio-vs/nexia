import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { normalizarConteudo, type Conteudo } from "./conteudo";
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
  orientacoes: string;
  exemplos: string[];
};

export class FalhaIA extends Error {}

/** Monta o pedido. Separado para ser testado sem chamar a API. */
export function montarPedido(e: EntradaIA) {
  const sistema =
    DIRETRIZES +
    (e.orientacoes.trim()
      ? `\n\nOrientações do Victor (prevalecem sobre o que estiver acima):\n${e.orientacoes.trim()}`
      : "") +
    (e.exemplos.length
      ? `\n\nPlanejamentos já aprovados pelo Victor, para referência de estilo e profundidade (são de outras pessoas: não copie fatos deles):\n${e.exemplos
          .map((x, i) => `<exemplo_${i + 1}>\n${x}\n</exemplo_${i + 1}>`)
          .join("\n")}`
      : "");
  const usuario =
    `Prepare o rascunho do planejamento estratégico de ${e.primeiroNome}.\n\n` +
    `<dossie>\n${e.dossie}\n</dossie>\n\n` +
    `<empreendimentos>\n${e.empreendimentos || "(nenhum cadastrado)"}\n</empreendimentos>\n\n` +
    `<trajetoria_calculada>\n${e.trajetoria}\n</trajetoria_calculada>`;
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
    if (erro instanceof Anthropic.AuthenticationError) throw new FalhaIA("Chave da Anthropic inválida.");
    if (erro instanceof Anthropic.RateLimitError) throw new FalhaIA("Limite de uso da IA atingido. Tente em alguns minutos.");
    if (erro instanceof Anthropic.APIConnectionTimeoutError) throw new FalhaIA("A IA demorou demais para responder.");
    if (erro instanceof Anthropic.APIError) throw new FalhaIA(`A IA respondeu com erro (${erro.status ?? "conexão"}).`);
    throw new FalhaIA("Falha ao chamar a IA.");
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
