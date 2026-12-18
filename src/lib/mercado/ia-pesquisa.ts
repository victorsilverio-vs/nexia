import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { FalhaIA, MODELO_IA, iaConfigurada, traduzirErro } from "@/lib/planejamento/ia";
import { MODOS, PADROES, PROJETO, TIPOLOGIAS_MERCADO, type EstudoMercado, type TipologiaMercado } from "./estudo";

export { FalhaIA, iaConfigurada };

/**
 * A IA lê o estudo contratado e pesquisa concorrentes na internet. Ela não calcula nada: só transcreve o que
 * está na fonte, com a fonte. Os números do estudo saem de calculo.ts, depois que o membro confere.
 */

const FALLBACK = { betas: ["server-side-fallback-2026-07-01"] as string[], fallbacks: "default" as const };

// ---------- leitura do estudo contratado ----------

export type LeituraEstudo = {
  fonte: string;
  data: string;
  sociodemografico: string;
  demanda: string;
  conclusao: string;
  produtoIndicado: string;
};

const DIRETRIZES_LEITURA = `Você ajuda uma assessoria de incorporação imobiliária a aproveitar um estudo de mercado contratado (de empresas como Prospecta e similares).
Leia o documento e extraia, em português do Brasil, o que ele traz. Transcreva fielmente: números, percentuais, anos e fontes exatamente como aparecem no documento. Nunca calcule, estime ou complete o que não está escrito. Se um campo não aparece, devolva texto vazio.

Campos:
- fonte: quem elaborou o estudo (empresa), como aparece no documento.
- data: mês e ano do estudo no formato AAAA-MM, se houver; senão vazio.
- sociodemografico: população, renda, crescimento, domicílios, faixas etárias e outros dados da região, com a fonte citada no estudo. Tópicos curtos separados por quebra de linha.
- demanda: o que o estudo diz sobre procura, perfil do comprador, déficit, velocidade de vendas e estoque.
- conclusao: a conclusão ou recomendação do próprio estudo, resumida em até 120 palavras.
- produtoIndicado: o produto que o estudo indica (padrão, tipologia, metragem, faixa de preço), numa frase. Vazio se o estudo não indicar.`;

const ESQUEMA_LEITURA = {
  type: "object",
  properties: {
    fonte: { type: "string" },
    data: { type: "string" },
    sociodemografico: { type: "string" },
    demanda: { type: "string" },
    conclusao: { type: "string" },
    produtoIndicado: { type: "string" },
  },
  required: ["fonte", "data", "sociodemografico", "demanda", "conclusao", "produtoIndicado"],
  additionalProperties: false,
} as const;

const textoDe = (r: Anthropic.Beta.BetaMessage) =>
  r.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .trim();

export async function lerEstudoContratadoIA(pdfBase64: string, mediaType: "application/pdf"): Promise<LeituraEstudo> {
  if (!iaConfigurada()) throw new FalhaIA("A leitura automática não está disponível agora. Preencha à mão; nada trava.");
  const cliente = new Anthropic({ timeout: 240_000, maxRetries: 1 });
  let resposta: Anthropic.Beta.BetaMessage;
  try {
    resposta = await cliente.beta.messages.create({
      model: MODELO_IA,
      max_tokens: 8000,
      ...FALLBACK,
      output_config: { effort: "medium", format: { type: "json_schema", schema: ESQUEMA_LEITURA } },
      system: DIRETRIZES_LEITURA,
      messages: [
        {
          role: "user",
          content: [
            { type: "document", source: { type: "base64", media_type: mediaType, data: pdfBase64 } },
            { type: "text", text: "Extraia os campos deste estudo de mercado." },
          ],
        },
      ],
    });
  } catch (erro) {
    throw new FalhaIA(traduzirErro(erro));
  }
  if (resposta.stop_reason === "refusal") throw new FalhaIA("A IA não quis ler este arquivo. Preencha à mão.");
  if (resposta.stop_reason === "max_tokens")
    throw new FalhaIA("O estudo é longo demais para a leitura automática. Preencha à mão.");
  let bruto: unknown;
  try {
    bruto = JSON.parse(textoDe(resposta));
  } catch {
    throw new FalhaIA("A IA devolveu uma leitura incompleta. Tente de novo ou preencha à mão.");
  }
  const o = (bruto ?? {}) as Record<string, unknown>;
  const t = (k: string, max: number) => (typeof o[k] === "string" ? (o[k] as string).trim().slice(0, max) : "");
  const data = t("data", 7);
  return {
    fonte: t("fonte", 200),
    data: /^\d{4}-(0[1-9]|1[0-2])$/.test(data) ? data : "",
    sociodemografico: t("sociodemografico", 6000),
    demanda: t("demanda", 6000),
    conclusao: t("conclusao", 6000),
    produtoIndicado: t("produtoIndicado", 300),
  };
}

// ---------- busca de concorrentes na internet ----------

export type ConcorrenteEncontrado = {
  nome: string;
  incorporadora: string;
  bairro: string;
  tipologia: TipologiaMercado | "";
  area: number | null;
  preco: number | null;
  unidades: number | null;
  vendidas: number | null;
  lancamento: string;
  estagio: "lancamento" | "obras" | "pronto" | "";
  fonte: string;
  obs: string;
};

export type BuscaConcorrentes = { concorrentes: ConcorrenteEncontrado[]; observacoes: string; buscas: number };

const DIRETRIZES_BUSCA = `Você ajuda um incorporador imobiliário a montar o estudo de mercado de um empreendimento. Pesquise na internet empreendimentos residenciais ou comerciais à venda que concorrem com o produto descrito: lançamentos, obras em andamento e prontos com unidades à venda, na cidade e região indicadas.

Onde procurar: sites de incorporadoras e construtoras, portais imobiliários (ZAP, VivaReal, OLX, Imovelweb, Chaves na Mão), notícias de lançamentos, materiais de corretores.

Regras:
- Um item por produto: se o mesmo prédio tem 2 e 3 quartos, registre um item para cada tipologia.
- Transcreva só o que a fonte diz. Nunca estime, calcule ou complete preço, área, unidades ou vendas. Sem o dado na fonte, deixe nulo.
- preco é o preço de tabela de uma unidade (R$), área é a privativa (m²). Se a fonte mostrar uma faixa, use o menor valor e anote a faixa em obs.
- lancamento no formato AAAA-MM quando a fonte informar o mês ou ano de lançamento; senão vazio.
- fonte é sempre o link (URL) da página de onde veio a informação.
- Prefira empreendimentos do mesmo padrão e público. No máximo 15 itens.
- Ao terminar, registre tudo chamando a ferramenta registrar_concorrentes uma única vez. Em observacoes, diga em 2 ou 3 frases como foi a busca e o que faltou encontrar.`;

export const TIPOS = Object.keys(TIPOLOGIAS_MERCADO) as TipologiaMercado[];

export const FERRAMENTA_REGISTRO = {
  name: "registrar_concorrentes",
  description: "Registra os concorrentes encontrados na pesquisa, com o link da fonte de cada um. Chame uma única vez, ao final.",
  strict: true as const,
  input_schema: {
    type: "object" as const,
    properties: {
      concorrentes: {
        type: "array",
        items: {
          type: "object",
          properties: {
            nome: { type: "string" },
            incorporadora: { type: "string" },
            bairro: { type: "string" },
            tipologia: { type: "string", enum: [...TIPOS, ""] },
            area: { type: ["number", "null"] },
            preco: { type: ["number", "null"] },
            unidades: { type: ["integer", "null"] },
            vendidas: { type: ["integer", "null"] },
            lancamento: { type: "string" },
            estagio: { type: "string", enum: ["lancamento", "obras", "pronto", ""] },
            fonte: { type: "string" },
            obs: { type: "string" },
          },
          required: [
            "nome",
            "incorporadora",
            "bairro",
            "tipologia",
            "area",
            "preco",
            "unidades",
            "vendidas",
            "lancamento",
            "estagio",
            "fonte",
            "obs",
          ],
          additionalProperties: false,
        },
      },
      observacoes: { type: "string" },
    },
    required: ["concorrentes", "observacoes"],
    additionalProperties: false,
  },
};

/** O pedido da busca: o que o estudo já diz sobre o produto e a região (sem dados pessoais). */
export function montarPedidoBusca(e: EstudoMercado, uf: string): string {
  const pa = e.partida;
  const pensados = pa.produtos
    .filter((p) => p.tipologia)
    .map((p) => `${TIPOLOGIAS_MERCADO[p.tipologia as TipologiaMercado]}${p.area ? ` de ${p.area} m²` : ""}`);
  const ja = e.concorrentes.map((c) => c.nome.trim()).filter(Boolean);
  const externos = e.externos
    .filter((x) => x.produtoIndicado.trim())
    .map((x) => `${x.fonte || "estudo contratado"}: ${x.produtoIndicado.trim()}`);
  return [
    `<regiao>\nCidade: ${e.regiao.cidade}${uf ? `/${uf}` : ""}; bairro ou região: ${e.regiao.bairro || "toda a cidade"}` +
      (e.regiao.raioKm ? `; raio de ${e.regiao.raioKm} km` : "") +
      `\n${e.regiao.localizacao}\n</regiao>`,
    `<produto>\nObjetivo: ${pa.modo ? MODOS[pa.modo] : "não informado"}\nPadrão: ${pa.padrao ? PADROES[pa.padrao] : "não definido"}\n` +
      `Projeto: ${pa.projeto ? PROJETO[pa.projeto] : "não informado"}\n` +
      (pensados.length
        ? `Produto pensado: ${pensados.join("; ")}\n`
        : "Produto ainda não definido: traga as tipologias que a região oferece.\n") +
      (pa.descricao.trim() ? `Descrição: ${pa.descricao.trim()}\n` : "") +
      (e.publico.perfil.trim() ? `Público: ${e.publico.perfil.trim()}\n` : "") +
      (externos.length ? `Indicação de estudo contratado: ${externos.join("; ")}\n` : "") +
      `</produto>`,
    ja.length ? `<ja_pesquisados>\n${ja.join("\n")}\n</ja_pesquisados>\nNão repita estes.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

const num = (x: unknown, max = 1e12) => (typeof x === "number" && isFinite(x) && x > 0 && x <= max ? x : null);
const str = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");

export function limparConcorrente(x: unknown): ConcorrenteEncontrado | null {
  const c = (x ?? {}) as Record<string, unknown>;
  const nome = str(c.nome, 120);
  const fonte = str(c.fonte, 500);
  // Sem nome ou sem link da fonte, não serve para conferir.
  if (!nome || !/^https?:\/\//i.test(fonte)) return null;
  const tipologia =
    typeof c.tipologia === "string" && (TIPOS as string[]).includes(c.tipologia) ? (c.tipologia as TipologiaMercado) : "";
  const estagio = c.estagio === "lancamento" || c.estagio === "obras" || c.estagio === "pronto" ? c.estagio : "";
  const lancamento = str(c.lancamento, 7);
  return {
    nome,
    incorporadora: str(c.incorporadora, 120),
    bairro: str(c.bairro, 120),
    tipologia,
    area: num(c.area, 100000),
    preco: num(c.preco),
    unidades: num(c.unidades, 100000),
    vendidas: c.vendidas === 0 ? 0 : num(c.vendidas, 100000),
    lancamento: /^\d{4}-(0[1-9]|1[0-2])$/.test(lancamento) ? lancamento : "",
    estagio,
    fonte,
    obs: str(c.obs, 1000),
  };
}

/** Lê a chamada da ferramenta de registro na resposta final. */
export function extrairRegistro(
  conteudo: Anthropic.Beta.BetaContentBlock[],
): { concorrentes: ConcorrenteEncontrado[]; observacoes: string } | null {
  const bloco = conteudo.find((b) => b.type === "tool_use" && b.name === FERRAMENTA_REGISTRO.name);
  if (!bloco || bloco.type !== "tool_use") return null;
  const entrada = (bloco.input ?? {}) as { concorrentes?: unknown; observacoes?: unknown };
  const lista = Array.isArray(entrada.concorrentes) ? entrada.concorrentes : [];
  return {
    concorrentes: lista
      .slice(0, 15)
      .map(limparConcorrente)
      .filter((c): c is ConcorrenteEncontrado => c !== null),
    observacoes: str(entrada.observacoes, 2000),
  };
}

export async function buscarConcorrentesIA(e: EstudoMercado, uf: string): Promise<BuscaConcorrentes> {
  if (!iaConfigurada()) throw new FalhaIA("A busca automática não está disponível agora. Pesquise à mão; nada trava.");
  if (!e.regiao.cidade.trim()) throw new FalhaIA("Informe a cidade antes de pedir a busca.");
  const { conteudo, buscas } = await pesquisarComFerramenta({
    sistema: DIRETRIZES_BUSCA,
    pedido: montarPedidoBusca(e, uf),
    ferramenta: FERRAMENTA_REGISTRO,
    maxBuscas: 12,
  });
  const registro = extrairRegistro(conteudo);
  if (!registro) throw new FalhaIA("A busca não terminou a tempo. Tente de novo ou pesquise à mão.");
  return { ...registro, buscas };
}

type FerramentaRegistro = { name: string; description: string; strict: true; input_schema: Anthropic.Beta.BetaTool.InputSchema };

/**
 * Conversa com busca na internet (roda no servidor da Anthropic) até a IA chamar a ferramenta de registro.
 * O servidor encerra a função em 300 s: tudo cabe em 260 s. Devolve o conteúdo da resposta que registrou.
 */
export async function pesquisarComFerramenta(o: {
  sistema: string;
  pedido: string;
  ferramenta: FerramentaRegistro;
  maxBuscas: number;
  esforco?: "low" | "medium" | "high";
}): Promise<{ conteudo: Anthropic.Beta.BetaContentBlock[]; buscas: number }> {
  const fim = Date.now() + 260_000;
  const cliente = new Anthropic({ maxRetries: 0 });
  const mensagens: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: o.pedido }];
  let buscas = 0;
  // Uma pausa longa volta como pause_turn e continua.
  for (let volta = 0; volta < 5; volta++) {
    const resta = fim - Date.now();
    if (resta < 20_000) break;
    let resposta: Anthropic.Beta.BetaMessage;
    try {
      resposta = await cliente.beta.messages
        .stream(
          {
            model: MODELO_IA,
            max_tokens: 32000,
            ...FALLBACK,
            output_config: { effort: o.esforco ?? "medium" },
            system: o.sistema,
            tools: [
              {
                type: "web_search_20260318",
                name: "web_search",
                max_uses: o.maxBuscas,
                user_location: { type: "approximate", country: "BR" },
              },
              o.ferramenta,
            ],
            tool_choice: { type: "auto" },
            messages: mensagens,
          },
          { timeout: resta },
        )
        .finalMessage();
    } catch (erro) {
      throw new FalhaIA(traduzirErro(erro));
    }
    buscas += resposta.usage.server_tool_use?.web_search_requests ?? 0;
    if (resposta.stop_reason === "refusal") throw new FalhaIA("A IA não quis fazer esta pesquisa. Faça à mão; nada trava.");
    if (resposta.content.some((b) => b.type === "tool_use" && b.name === o.ferramenta.name))
      return { conteudo: resposta.content, buscas };
    if (resposta.stop_reason === "pause_turn") {
      mensagens.push({ role: "assistant", content: resposta.content });
      continue;
    }
    // Terminou sem registrar: pede o registro uma vez.
    mensagens.push(
      { role: "assistant", content: resposta.content },
      { role: "user", content: `Registre agora o que encontrou, chamando ${o.ferramenta.name}.` },
    );
  }
  throw new FalhaIA("A pesquisa não terminou a tempo. Tente de novo; nada trava.");
}
