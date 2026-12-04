import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { FalhaIA, MODELO_IA, iaConfigurada, traduzirErro } from "@/lib/planejamento/ia";
import { BLOCOS, LEITORES, LIMITE_TEXTO, type BusinessPlan, type ChaveTexto } from "./conteudo";
import type { NumerosBP } from "./numeros";

export { FalhaIA, iaConfigurada };

const DIRETRIZES = `Você ajuda um incorporador imobiliário iniciante a escrever um bloco do business plan do empreendimento dele.
O business plan é do próprio incorporador: escreva em nome dele (primeira pessoa do plural, "nós"), nunca em nome de consultoria.

Regras:
- Português do Brasil, frases curtas, tom de sócio experiente, direto e sem economês. Termo técnico inevitável (TIR, VPL, exposição de caixa) ganha meia frase de explicação.
- NÚMEROS: use só os números que aparecem nos dados fornecidos, exatamente como estão. Nunca calcule, estime ou invente valor, preço, prazo, percentual ou dado de mercado. Onde faltar uma informação importante, escreva "A CONFIRMAR: <o que falta>".
- Dado de mercado sem fonte informada vira "A CONFIRMAR: fonte e data".
- Nada de promessa de rentabilidade: retorno é "esperado" ou "projetado".
- O que depende de um marco futuro (registro da incorporação, alvará, patrimônio de afetação) vai no futuro, com o marco.
- Adapte ao leitor indicado: fale do que ele precisa para decidir.
- Não cite o Ecossistema VS, a NEXIA nem nenhuma consultoria.
- Responda só com o texto do bloco, em parágrafos curtos ou tópicos com "- ". Sem título, sem markdown de negrito, sem comentários para o autor. No máximo 250 palavras.`;

export type EntradaSugestao = {
  chave: ChaveTexto;
  bp: BusinessPlan;
  empreendimento: string;
  numeros: NumerosBP | null;
};

/** Monta o pedido (separado para testar sem chamar a API). */
export function montarPedidoSugestao(e: EntradaSugestao) {
  const bloco = BLOCOS.find((b) => "texto" in b && b.texto === e.chave);
  const leitor = LEITORES[e.bp.leitor];
  const outros = Object.entries(e.bp.textos)
    .filter(([k, v]) => k !== e.chave && v.trim())
    .map(([k, v]) => `<${k}>\n${v.trim().slice(0, 1500)}\n</${k}>`)
    .join("\n");
  const numeros =
    e.numeros && !e.numeros.bloqueado
      ? [...e.numeros.quadro.map(([a, b]) => `${a}: ${b}`), e.numeros.nota].join("\n")
      : "Sem estudo de viabilidade concluído. Não cite números de resultado.";
  const p = e.bp.proposta;
  const proposta = [
    p.valor && `Valor: ${p.valor}`,
    p.instrumento && `Instrumento: ${p.instrumento}`,
    p.prazo && `Prazo: ${p.prazo}`,
    p.retorno && `Retorno: ${p.retorno}`,
  ]
    .filter(Boolean)
    .join("\n");
  const equipe = e.bp.equipe
    .filter((x) => x.nome.trim())
    .map((x) => `${x.nome}${x.papel ? ` (${x.papel})` : ""}: ${x.trajetoria}`)
    .join("\n");
  const usuario =
    `Escreva o bloco "${bloco?.titulo ?? e.chave}". O que ele deve cobrir: ${bloco?.ajuda ?? ""}\n\n` +
    `Leitor: ${leitor.rotulo}. Ele quer saber de: ${leitor.foco}.\n\n` +
    `<empreendimento>\n${e.empreendimento}\n</empreendimento>\n\n` +
    `<numeros_do_estudo>\n${numeros}\n</numeros_do_estudo>\n\n` +
    (proposta ? `<proposta>\n${proposta}\n</proposta>\n\n` : "") +
    (equipe ? `<equipe>\n${equipe}\n</equipe>\n\n` : "") +
    (outros ? `<outros_blocos_ja_escritos>\n${outros}\n</outros_blocos_ja_escritos>\n\n` : "") +
    (e.bp.textos[e.chave].trim()
      ? `<rascunho_atual_deste_bloco>\n${e.bp.textos[e.chave].trim()}\n</rascunho_atual_deste_bloco>\nMelhore o rascunho mantendo os fatos dele.`
      : "Ainda não há rascunho deste bloco.");
  return { sistema: DIRETRIZES, usuario };
}

/** Sugestão de texto para um bloco. Lança FalhaIA com mensagem curta (sem dados pessoais). */
export async function sugerirTextoIA(e: EntradaSugestao): Promise<string> {
  if (!iaConfigurada()) throw new FalhaIA("A sugestão automática não está disponível agora. Escreva à mão; nada trava.");
  const cliente = new Anthropic({ timeout: 90_000, maxRetries: 1 });
  const { sistema, usuario } = montarPedidoSugestao(e);
  let resposta;
  try {
    resposta = await cliente.beta.messages.create({
      model: MODELO_IA,
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: sistema, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: usuario }],
    });
  } catch (erro) {
    throw new FalhaIA(traduzirErro(erro));
  }
  if (resposta.stop_reason === "refusal") throw new FalhaIA("A IA não quis sugerir este texto. Escreva à mão.");
  const texto = resposta.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .replace(/\*\*/g, "")
    .trim();
  if (!texto) throw new FalhaIA("A IA não devolveu texto. Tente de novo ou escreva à mão.");
  return texto.slice(0, LIMITE_TEXTO);
}
