import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { FalhaIA, MODELO_IA, iaConfigurada, traduzirErro } from "@/lib/planejamento/ia";
import { brl, num, pc } from "@/lib/viabilidade/formato";
import { estoque, pagamentoTipico, perguntas, resumoDaOferta } from "./calculo";
import { COMPRAS, MODOS, PADROES, PROJETO, TIPOLOGIAS_MERCADO, USOS, type EstudoMercado } from "./estudo";
import { rotuloProduto } from "./integracao";

export { FalhaIA, iaConfigurada };

const DIRETRIZES = `Você ajuda um incorporador, membro de uma assessoria de incorporação imobiliária, a escrever a conclusão do próprio estudo de mercado.
Escreva a CONCLUSÃO do estudo: o que a pesquisa mostra e que produto faz sentido lançar.

Regras:
- Português do Brasil, frases curtas, tom de sócio experiente, direto e sem economês.
- NÚMEROS: use só os números que aparecem nos dados, exatamente como estão. Não invente número novo.
- A análise da IA traz pesquisa e estimativas. Ao usar uma estimativa, diga que é estimativa. Prefira os números dos concorrentes conferidos quando existirem.
- Onde a pesquisa for fraca (poucas amostras, sem fonte, sem velocidade), diga isso com clareza e o que vale confirmar.
- Compare o produto recomendado pelo membro com a mediana pesquisada e diga se o preço está justificado.
- Se o membro quis VALIDAR um produto, diga se ele se sustenta. Se quis DESCOBRIR, diga que produto a pesquisa indica e por quê.
- Responda às perguntas do roteiro que os dados permitem; aponte as que ficaram sem resposta.
- Se houver estudo contratado, cite a fonte e diga onde a pesquisa da plataforma confirma ou diverge dele.
- Nada de promessa: fale em "indica", "sugere", "a confirmar".
- Responda só com o texto da conclusão, em parágrafos curtos ou tópicos com "- ". Sem título, sem negrito. No máximo 220 palavras.`;

/** Dados que vão para a IA: só o estudo e os números já calculados pela plataforma (sem dados pessoais). */
export function montarPedidoConclusao(e: EstudoMercado, empreendimento: string, hoje: string) {
  const { porTipologia, geral } = resumoDaOferta(e.concorrentes, hoje);
  const est = estoque(e.concorrentes);
  const pg = pagamentoTipico(e.concorrentes);
  const linhas = porTipologia.map(
    (r) =>
      `${r.rotulo}: ${r.n} amostra(s); R$/m² mediana ${brl(r.precoM2?.mediana)} (${brl(r.precoM2?.min)} a ${brl(r.precoM2?.max)}); ` +
      `área média ${num(r.area?.media, 0)} m²; ticket médio ${brl(r.preco?.media)}; ` +
      `velocidade média ${r.velocidade ? pc(r.velocidade.media) + " do estoque ao mês" : "não informada"}`,
  );
  const recomendacao = e.conclusao.produtos
    .filter((p) => p.tipologia)
    .map((p) => `${rotuloProduto(p)} a ${brl(p.precoM2)}/m²${p.unidades ? `, ${num(p.unidades)} unidades` : ""}`);
  const cp = e.conclusao.pagamento;
  const pa = e.partida;
  const pensados = pa.produtos
    .filter((p) => p.tipologia)
    .map(
      (p) =>
        `${TIPOLOGIAS_MERCADO[p.tipologia as keyof typeof TIPOLOGIAS_MERCADO]} de ${num(p.area, 1)} m²${p.precoM2 ? ` a ${brl(p.precoM2)}/m²` : ""}`,
    );
  const roteiro = perguntas(e, hoje).map((q) => `${q.pergunta} ${q.resposta ?? "(sem resposta: " + q.falta + ")"}`);
  const usuario =
    `<empreendimento>\n${empreendimento}\n</empreendimento>\n\n` +
    `<ponto_de_partida>\nObjetivo: ${pa.modo ? MODOS[pa.modo] : "não informado"}; padrão: ${pa.padrao ? PADROES[pa.padrao] : "não informado"}; ` +
    `projeto: ${pa.projeto ? PROJETO[pa.projeto] : "não informado"}\n` +
    (pensados.length ? `Produto a validar: ${pensados.join("; ")}\n` : "") +
    `O que imagina: ${pa.descricao}\n</ponto_de_partida>\n\n` +
    externosTexto(e) +
    `<roteiro_calculado>\n${roteiro.join("\n")}\n</roteiro_calculado>\n\n` +
    `<regiao>\nCidade: ${e.regiao.cidade}; bairro: ${e.regiao.bairro}; raio: ${num(e.regiao.raioKm, 1)} km\n` +
    `Localização: ${e.regiao.localizacao}\nInfraestrutura: ${e.regiao.infraestrutura}\nSocioeconômico: ${e.regiao.socioeconomico}\n</regiao>\n\n` +
    `<publico>\n${e.publico.perfil}\nRenda: ${e.publico.renda}; uso: ${e.publico.uso ? USOS[e.publico.uso] : "—"}; ` +
    `compra: ${e.publico.compra ? COMPRAS[e.publico.compra] : "—"}\n</publico>\n\n` +
    `<oferta_calculada>\n${geral.n} concorrente(s) pesquisado(s).\n${linhas.join("\n")}\n` +
    (est ? `Estoque: ${num(est.disponiveis)} unidades à venda, ${pc(est.vendido, 0)} vendido.\n` : "") +
    `Pagamento típico (média): entrada ${pc(pg.entrada?.media, 0)}, mensais ${pc(pg.mensais?.media, 0)}, ` +
    `reforços ${pc(pg.reforcos?.media, 0)}, chaves ${pc(pg.chaves?.media, 0)}\n</oferta_calculada>\n\n` +
    `<demanda_relatada>\n${e.demanda.texto}\n</demanda_relatada>\n\n` +
    analiseTexto(e) +
    `<recomendacao_do_membro>\n${recomendacao.join("\n") || "nenhum produto recomendado"}\n` +
    `Pagamento: entrada ${pc(cp.entrada, 0)}, mensais ${pc(cp.mensais, 0)}, reforços ${pc(cp.reforcos, 0)}, ` +
    `chaves ${pc(cp.chaves, 0)}, pós-chaves ${pc(cp.pos, 0)}\n` +
    `Velocidade esperada: ${e.conclusao.velocidade ? num(e.conclusao.velocidade, 1) + " unidades/mês" : "não informada"}\n` +
    `Riscos apontados: ${e.conclusao.riscos}\n</recomendacao_do_membro>\n\n` +
    (e.conclusao.texto.trim()
      ? `<conclusao_atual>\n${e.conclusao.texto.trim()}\n</conclusao_atual>\nMelhore a conclusão mantendo os fatos dela.`
      : "Ainda não há conclusão escrita.");
  return { sistema: DIRETRIZES, usuario };
}

/** A análise da IA (pesquisa e estimativas), com as respostas do membro às perguntas de afinação. */
function analiseTexto(e: EstudoMercado): string {
  const a = e.analise;
  if (!a) return "";
  const linhas = a.mercado.map(
    (x) =>
      `${TIPOLOGIAS_MERCADO[x.tipologia]} (${x.base === "estimativa" ? "estimativa" : "pesquisa"}, confiança ${x.confianca}): ` +
      `R$/m² ${brl(x.precoM2Min)} a ${brl(x.precoM2Max)}, provável ${brl(x.precoM2Provavel)}; ` +
      `vende ${x.vendasMes ? num(x.vendasMes, 1) + " un./mês" : "sem leitura"}; procura ${x.demanda || "—"}, oferta ${x.oferta || "—"}`,
  );
  const respostas = e.afinacao
    .filter((q) => q.naoSei || q.resposta.trim())
    .map((q) => `${q.pergunta} ${q.naoSei ? "Não sabe." : q.resposta.trim()}`);
  return (
    `<analise_da_ia>\n${a.resumo}\n${linhas.join("\n")}\n` +
    (a.seuProduto.length
      ? `Produto do membro: ${a.seuProduto.map((c) => `${c.produto}: ${c.veredito}. ${c.comentario}`).join(" ")}\n`
      : "") +
    (a.alternativas.length ? `Alternativas: ${a.alternativas.map((x) => `${x.produto} (${x.porque})`).join("; ")}\n` : "") +
    (respostas.length ? `Respostas do membro: ${respostas.join(" | ")}\n` : "") +
    `</analise_da_ia>\n\n`
  );
}

/** Estudos contratados conferidos pelo membro (os não conferidos não entram). */
function externosTexto(e: EstudoMercado): string {
  const xs = e.externos.filter((x) => x.conferido);
  if (!xs.length) return "";
  const t = xs
    .map(
      (x) =>
        `Fonte: ${x.fonte || "não informada"} (${x.data || "data não informada"})\nProduto indicado: ${x.produtoIndicado}\n` +
        `Perfil da região: ${x.sociodemografico}\nDemanda: ${x.demanda}\nConclusão do estudo: ${x.conclusao}`,
    )
    .join("\n\n");
  return `<estudo_contratado>\n${t}\n</estudo_contratado>\n\n`;
}

export async function sugerirConclusaoIA(e: EstudoMercado, empreendimento: string, hoje: string): Promise<string> {
  if (!iaConfigurada()) throw new FalhaIA("A sugestão automática não está disponível agora. Escreva à mão; nada trava.");
  const cliente = new Anthropic({ timeout: 90_000, maxRetries: 1 });
  const { sistema, usuario } = montarPedidoConclusao(e, empreendimento, hoje);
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
  return texto.slice(0, 6000);
}
