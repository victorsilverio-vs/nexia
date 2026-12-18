import "server-only";
import { brl, num } from "@/lib/viabilidade/formato";
import { precoM2 } from "./calculo";
import { BASES, NIVEIS, VEREDITOS, normalizarAnalise, tratada, type Analise } from "./analise";
import { COMPRAS, MODOS, PADROES, PROJETO, TIPOLOGIAS_MERCADO, USOS, type EstudoMercado, type TipologiaMercado } from "./estudo";
import {
  FERRAMENTA_REGISTRO,
  FalhaIA,
  TIPOS,
  iaConfigurada,
  limparConcorrente,
  pesquisarComFerramenta,
  type ConcorrenteEncontrado,
} from "./ia-pesquisa";

/**
 * A IA faz o estudo de mercado: pesquisa na internet e responde tudo. Onde não acha dado, estima pelo que
 * sabe de cidades e produtos parecidos e diz que é estimativa, com a confiança. O membro afina respondendo
 * às perguntas que ela devolve.
 */

const DIRETRIZES = `Você é a área de inteligência de mercado de uma assessoria de incorporação imobiliária (Ecossistema VS). Um membro, incorporador iniciante ou em evolução, está estudando um empreendimento. Ele já sabe alguma coisa da região (falou com corretor, viu anúncios), mas costuma superestimar o próprio produto: acha que vai vender mais caro porque "a localização é melhor". Seu papel é dar a resposta que ele precisa e afinar a visão dele, como um sócio experiente.

O que fazer:
1. Pesquise na internet a região e os concorrentes: lançamentos, obras e prontos à venda (sites de incorporadoras, portais como ZAP, VivaReal, OLX, Imovelweb, Chaves na Mão, notícias de lançamentos), além de dados de renda e população da cidade (IBGE e similares).
2. Responda SEMPRE, para as tipologias que fazem sentido na região (inclusive as que o membro não pensou):
   - preço por m² privativo (faixa e valor mais provável), área típica e ticket da unidade;
   - quanto um empreendimento desse produto vende por mês;
   - o nível de oferta e de procura.
   Quando achar o dado, base = "pesquisa". Quando não achar, ESTIME pelo que você sabe de cidades, bairros e produtos parecidos e diga base = "estimativa". Nunca deixe sem resposta: estimativa com confiança baixa é melhor que nada. Explique em uma frase de onde veio o número.
3. Confronte o produto que o membro pensou com o mercado: o preço que ele quer cobrar se sustenta? Se estiver acima, diga com clareza e explique o que justificaria (ou não) o prêmio: lazer, acabamento, vista, vaga, metragem.
4. Aponte produtos que ele não pensou. Se há muita oferta do produto dele, diga e sugira alternativas (outra tipologia, outra metragem, outro padrão), recomendando testar numa pesquisa encomendada quando a dúvida for grande.
5. Recomende um produto: tipologia, área, preço por m², vendas por mês e a forma de pagamento típica da região em frações do preço (entrada, mensais, reforços, chaves, pós-chaves; somando 1).
6. Faça de 3 a 6 perguntas curtas para afinar a análise, sobre o que mais muda o preço e a velocidade: área de lazer do concorrente e a do membro, se o preço anunciado é o real (desconto na mesa), acabamento, vagas, vista, distância, estágio da obra, condições de pagamento. Não repita perguntas já respondidas. Use as respostas do membro como dado, e se ele disse que não sabe, siga com a sua estimativa.
7. Liste os concorrentes que achou, um item por produto (se o prédio tem 2 e 3 quartos, um item para cada), só com o que a fonte diz e o link da fonte. Sem dado na fonte, deixe nulo. No máximo 12.

Regras de escrita: português do Brasil, frases curtas, direto, sem economês e sem promessa ("indica", "sugere", "a confirmar"). Valores em reais. Nada de dado pessoal.

Ao terminar, chame registrar_analise uma única vez.`;

const n = { type: ["number", "null"] };
const nivel = { type: "string", enum: Object.keys(NIVEIS) };
const ITEM_CONCORRENTE = FERRAMENTA_REGISTRO.input_schema.properties.concorrentes.items;

export const FERRAMENTA_ANALISE = {
  name: "registrar_analise",
  description: "Registra a análise de mercado completa, com estimativas marcadas e as fontes. Chame uma única vez, ao final.",
  strict: true as const,
  input_schema: {
    type: "object" as const,
    properties: {
      resumo: { type: "string", description: "O que o mercado diz, em até 150 palavras." },
      publico: { type: "string", description: "Quem compra nesta região: renda, perfil, uso." },
      demanda: { type: "string", description: "Como está a procura e a oferta, e por quê." },
      mercado: {
        type: "array",
        items: {
          type: "object",
          properties: {
            tipologia: { type: "string", enum: TIPOS },
            precoM2Min: n,
            precoM2Max: n,
            precoM2Provavel: n,
            areaMin: n,
            areaMax: n,
            ticketMin: n,
            ticketMax: n,
            vendasMes: n,
            oferta: nivel,
            demanda: nivel,
            base: { type: "string", enum: Object.keys(BASES) },
            confianca: nivel,
            comentario: { type: "string" },
          },
          required: [
            "tipologia",
            "precoM2Min",
            "precoM2Max",
            "precoM2Provavel",
            "areaMin",
            "areaMax",
            "ticketMin",
            "ticketMax",
            "vendasMes",
            "oferta",
            "demanda",
            "base",
            "confianca",
            "comentario",
          ],
          additionalProperties: false,
        },
      },
      seuProduto: {
        type: "array",
        items: {
          type: "object",
          properties: {
            produto: { type: "string" },
            precoPensadoM2: n,
            faixaMin: n,
            faixaMax: n,
            veredito: { type: "string", enum: Object.keys(VEREDITOS) },
            comentario: { type: "string" },
          },
          required: ["produto", "precoPensadoM2", "faixaMin", "faixaMax", "veredito", "comentario"],
          additionalProperties: false,
        },
      },
      alternativas: {
        type: "array",
        items: {
          type: "object",
          properties: { produto: { type: "string" }, porque: { type: "string" }, sugestao: { type: "string" } },
          required: ["produto", "porque", "sugestao"],
          additionalProperties: false,
        },
      },
      recomendacao: {
        type: "object",
        properties: {
          tipologia: { type: "string", enum: TIPOS },
          area: n,
          precoM2: n,
          vendasMes: n,
          pagamento: {
            type: "object",
            properties: { entrada: n, mensais: n, reforcos: n, chaves: n, pos: n },
            required: ["entrada", "mensais", "reforcos", "chaves", "pos"],
            additionalProperties: false,
          },
          porque: { type: "string" },
        },
        required: ["tipologia", "area", "precoM2", "vendasMes", "pagamento", "porque"],
        additionalProperties: false,
      },
      perguntas: {
        type: "array",
        items: {
          type: "object",
          properties: { pergunta: { type: "string" }, porque: { type: "string" } },
          required: ["pergunta", "porque"],
          additionalProperties: false,
        },
      },
      concorrentes: { type: "array", items: ITEM_CONCORRENTE },
      fontes: { type: "array", items: { type: "string" } },
    },
    required: [
      "resumo",
      "publico",
      "demanda",
      "mercado",
      "seuProduto",
      "alternativas",
      "recomendacao",
      "perguntas",
      "concorrentes",
      "fontes",
    ],
    additionalProperties: false,
  },
};

const rotulo = (t: TipologiaMercado | "") => (t ? TIPOLOGIAS_MERCADO[t] : "tipologia não informada");

/** O pedido: tudo o que o membro já sabe, sem dados pessoais. */
export function montarPedidoAnalise(e: EstudoMercado, uf: string): string {
  const pa = e.partida;
  const pensados = pa.produtos
    .filter((p) => p.tipologia)
    .map(
      (p) =>
        `${rotulo(p.tipologia)}${p.area ? ` de ${num(p.area, 0)} m²` : ""}` +
        (p.precoM2 ? `, quer vender a ${brl(p.precoM2)}/m²` : ", sem preço definido") +
        (p.unidades ? `, ${num(p.unidades, 0)} unidades` : ""),
    );
  const conhecidos = e.concorrentes
    .filter((c) => c.nome.trim())
    .slice(0, 30)
    .map((c) => {
      const m2 = precoM2(c);
      return (
        `${c.nome.trim()}${c.bairro ? ` (${c.bairro})` : ""}: ${rotulo(c.tipologia)}` +
        (c.area ? `, ${num(c.area, 0)} m²` : "") +
        (c.preco ? `, ${brl(c.preco)}` : "") +
        (m2 ? ` (${brl(m2)}/m²)` : "") +
        (c.unidades ? `, ${num(c.unidades, 0)} unid.` : "") +
        (c.vendidas !== null ? `, ${num(c.vendidas, 0)} vendidas` : "") +
        (c.sugeridoPorIA && !c.conferido ? " [achado pela IA, não conferido]" : "") +
        (c.obs.trim() ? `. ${c.obs.trim().slice(0, 200)}` : "")
      );
    });
  const externos = e.externos
    .filter((x) => x.conferido)
    .map((x) => `${x.fonte || "Estudo contratado"} (${x.data || "sem data"}): ${x.produtoIndicado} ${x.demanda}`.trim());
  const respostas = e.afinacao.filter(tratada).map((q) => `P: ${q.pergunta}\nR: ${q.naoSei ? "Não sei." : q.resposta.trim()}`);
  const pendentes = e.afinacao.filter((q) => !tratada(q)).map((q) => q.pergunta);
  const r = e.regiao;
  return [
    `<regiao>\nCidade: ${r.cidade}${uf ? `/${uf}` : ""}; bairro ou região: ${r.bairro || "toda a cidade"}` +
      (r.raioKm ? `; raio de ${num(r.raioKm, 1)} km` : "") +
      (r.localizacao.trim() ? `\nLocalização do terreno: ${r.localizacao.trim()}` : "") +
      (r.infraestrutura.trim() ? `\nInfraestrutura: ${r.infraestrutura.trim()}` : "") +
      (r.socioeconomico.trim() ? `\nSocioeconômico informado: ${r.socioeconomico.trim()}` : "") +
      `\n</regiao>`,
    `<o_que_o_membro_pensa>\nObjetivo: ${pa.modo ? MODOS[pa.modo] : "não informado"}\nPadrão: ${pa.padrao ? PADROES[pa.padrao] : "não definido"}\n` +
      `Projeto: ${pa.projeto ? PROJETO[pa.projeto] : "não informado"}\n` +
      (pensados.length ? `Produto pensado: ${pensados.join("; ")}\n` : "Produto ainda não definido.\n") +
      (pa.descricao.trim() ? `Descrição: ${pa.descricao.trim()}\n` : "") +
      (e.publico.perfil.trim() ? `Público: ${e.publico.perfil.trim()}\n` : "") +
      (e.publico.renda.trim() ? `Renda: ${e.publico.renda.trim()}\n` : "") +
      (e.publico.uso ? `Uso: ${USOS[e.publico.uso]}\n` : "") +
      (e.publico.compra ? `Compra: ${COMPRAS[e.publico.compra]}\n` : "") +
      `</o_que_o_membro_pensa>`,
    e.demanda.texto.trim() ? `<o_que_ouviu_de_corretores>\n${e.demanda.texto.trim()}\n</o_que_ouviu_de_corretores>` : "",
    conhecidos.length ? `<concorrentes_que_ja_conhece>\n${conhecidos.join("\n")}\n</concorrentes_que_ja_conhece>` : "",
    externos.length ? `<estudo_contratado>\n${externos.join("\n")}\n</estudo_contratado>` : "",
    respostas.length ? `<respostas_do_membro>\n${respostas.join("\n\n")}\n</respostas_do_membro>` : "",
    pendentes.length ? `<perguntas_ainda_sem_resposta>\n${pendentes.join("\n")}\n</perguntas_ainda_sem_resposta>` : "",
    conhecidos.length ? "Não repita na lista de concorrentes os que ele já conhece." : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export type ResultadoAnalise = {
  analise: Analise;
  perguntas: { pergunta: string; porque: string }[];
  concorrentes: ConcorrenteEncontrado[];
  buscas: number;
};

/** Lê a chamada de registrar_analise. Nula se a IA não registrou nada que sirva. */
export function extrairAnalise(
  conteudo: { type: string; name?: string; input?: unknown }[],
  respostasUsadas: number,
  agora: string,
) {
  const bloco = conteudo.find((b) => b.type === "tool_use" && b.name === FERRAMENTA_ANALISE.name);
  if (!bloco) return null;
  const entrada = (bloco.input ?? {}) as Record<string, unknown>;
  const analise = normalizarAnalise({ ...entrada, geradaEm: agora, respostasUsadas });
  if (!analise) return null;
  const perguntas = (Array.isArray(entrada.perguntas) ? entrada.perguntas : [])
    .slice(0, 8)
    .map((q) => {
      const o = (q ?? {}) as Record<string, unknown>;
      return {
        pergunta: typeof o.pergunta === "string" ? o.pergunta.trim().slice(0, 400) : "",
        porque: typeof o.porque === "string" ? o.porque.trim().slice(0, 400) : "",
      };
    })
    .filter((q) => q.pergunta);
  const concorrentes = (Array.isArray(entrada.concorrentes) ? entrada.concorrentes : [])
    .slice(0, 12)
    .map(limparConcorrente)
    .filter((c): c is ConcorrenteEncontrado => c !== null);
  return { analise, perguntas, concorrentes };
}

export async function analisarMercadoIA(e: EstudoMercado, uf: string): Promise<ResultadoAnalise> {
  if (!iaConfigurada()) throw new FalhaIA("A análise automática não está disponível agora. Siga à mão; nada trava.");
  if (!e.regiao.cidade.trim()) throw new FalhaIA("Informe a cidade antes de pedir a análise.");
  const { conteudo, buscas } = await pesquisarComFerramenta({
    sistema: DIRETRIZES,
    pedido: montarPedidoAnalise(e, uf),
    ferramenta: FERRAMENTA_ANALISE,
    maxBuscas: 15,
  });
  const r = extrairAnalise(conteudo, e.afinacao.filter(tratada).length, new Date().toISOString());
  if (!r) throw new FalhaIA("A IA devolveu uma análise incompleta. Peça de novo; nada trava.");
  return { ...r, buscas };
}
