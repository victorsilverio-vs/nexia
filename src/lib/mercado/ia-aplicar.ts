/**
 * Leva o resultado da IA para o estudo, quando o membro pede. Tudo chega marcado "a conferir": concorrente
 * sugerido pela IA fica fora do cálculo e a leitura do estudo contratado fica fora da conclusão até conferir.
 */
import { MAX_CONCORRENTES, novoId, type EstudoMercado } from "./estudo";
import type { BuscaConcorrentes, LeituraEstudo } from "./ia-pesquisa";

/** Aplica a leitura da IA no estudo contratado: marca como lido pela IA e a conferir. */
export function trazerLeitura(s: EstudoMercado, alvo: string, l: LeituraEstudo): EstudoMercado {
  return {
    ...s,
    externos: s.externos.map((x) =>
      x.id === alvo
        ? {
            ...x,
            fonte: l.fonte || x.fonte,
            data: /^\d{4}-(0[1-9]|1[0-2])$/.test(l.data) ? l.data : x.data,
            sociodemografico: l.sociodemografico || x.sociodemografico,
            demanda: l.demanda || x.demanda,
            conclusao: l.conclusao || x.conclusao,
            produtoIndicado: l.produtoIndicado || x.produtoIndicado,
            lidoPorIA: true,
            conferido: false,
          }
        : x,
    ),
  };
}

/** Acrescenta os concorrentes achados pela IA, marcados "a conferir" (fora do cálculo até conferir). */
export function trazerConcorrentes(s: EstudoMercado, b: BuscaConcorrentes, hoje: string): EstudoMercado {
  const vazios = { entrada: null, mensais: null, reforcos: null, chaves: null, nMensais: null };
  const novos = b.concorrentes.slice(0, Math.max(0, MAX_CONCORRENTES - s.concorrentes.length)).map((c) => ({
    id: novoId(),
    nome: c.nome,
    incorporadora: c.incorporadora,
    bairro: c.bairro,
    distancia: null,
    tipologia: c.tipologia,
    area: c.area,
    preco: c.preco,
    unidades: c.unidades,
    vendidas: c.vendidas,
    lancamento: c.lancamento,
    estagio: c.estagio,
    pagamento: { ...vazios },
    fonte: c.fonte,
    pesquisadoEm: hoje,
    obs: c.obs,
    sugeridoPorIA: true,
    conferido: false,
  }));
  return { ...s, concorrentes: [...s.concorrentes, ...novos] };
}
