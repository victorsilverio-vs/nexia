/** Estudos de viabilidade guardados por empreendimento: tipos e resumo calculado pelo motor (nunca pela IA). */
import { indiceCenario, matriz27 } from "./edificio/motor";
import {
  exemplo,
  normalizar,
  pendencias,
  premissas,
  totais,
  vazio,
  veredito,
  type Estudo,
  type Veredito,
} from "./edificio/premissas";

export const TIPOS_ESTUDO = {
  edificio: { rotulo: "Edifício (incorporação vertical)", disponivel: true },
  loteamento: { rotulo: "Loteamento", disponivel: false },
  hotel: { rotulo: "Hotel, resort ou pousada", disponivel: false },
} as const;
export type TipoEstudo = keyof typeof TIPOS_ESTUDO;

export type LinhaEstudo = {
  id: string;
  empreendimento_id: string;
  tipo: TipoEstudo;
  nome: string;
  dados: unknown;
  travado: boolean;
  travado_em: string | null;
  atualizado_em: string;
};

export const COLUNAS_ESTUDO = "id, empreendimento_id, tipo, nome, dados, travado, travado_em, atualizado_em";

export function estudoInicial(modelo: "branco" | "exemplo", nome: string): Estudo {
  const e = modelo === "exemplo" ? exemplo() : vazio();
  if (modelo === "branco") e.nome = nome;
  return e;
}

export type ResumoEstudo = {
  veredito: Veredito;
  bloqueado: boolean;
  vgvLiq: number;
  lucro: number | null;
  margem: number | null;
  tirA: number | null;
  vpl: number | null;
};

/** Resultado do cenário escolhido no estudo, para a lista do empreendimento. */
export function resumir(dados: unknown): ResumoEstudo {
  const e = normalizar(dados);
  const pend = pendencias(e);
  const bloqueado = pend.some((x) => x.sev === "imp");
  const t = totais(e);
  const p = premissas(e);
  let r = null;
  if (t.areaVenda > 0 && t.preco > 0 && p.custoObraBase > 0) r = matriz27(p)[indiceCenario(e.sel)];
  const ok = bloqueado ? null : r;
  return {
    veredito: veredito(e, r, bloqueado),
    bloqueado,
    vgvLiq: t.vgvLiq,
    lucro: ok?.lucro ?? null,
    margem: ok?.margem ?? null,
    tirA: ok?.tirA ?? null,
    vpl: ok?.vpl ?? null,
  };
}
