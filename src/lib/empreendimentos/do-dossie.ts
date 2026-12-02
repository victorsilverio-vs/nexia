/**
 * Empreendimentos que nascem do dossiê enviado. Função pura (testada).
 * Cada item da seção "Empreendimentos" vira um empreendimento; sem nenhum, nasce o "Primeiro de <nome>".
 */
import { SECOES, rotuloOpcao, type Pergunta, type SecaoLista } from "@/lib/dossie/perguntas";
import { itensSecao, type Respostas } from "@/lib/dossie/validacao";

export type NovoEmpreendimento = {
  origem_item_id: string;
  nome: string;
  cidade: string | null;
  uf: string | null;
  bairro: string | null;
  area_terreno: number | null;
  tipologias: string[];
  situacao_terreno: string | null;
};

const secao = SECOES.find((s) => s.id === "empreendimentos") as SecaoLista;
const pergunta = (id: string) => secao.perguntas.find((p) => p.id === id) as Pergunta;
const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null);

/** "Permuta com o proprietário · Sim, contrato de permuta" */
export function situacaoTerreno(item: Record<string, unknown>): string | null {
  const partes: string[] = [];
  if (typeof item.relacao_terreno === "string") partes.push(rotuloOpcao(pergunta("relacao_terreno"), item.relacao_terreno));
  if (typeof item.contrato === "string") partes.push(rotuloOpcao(pergunta("contrato"), item.contrato));
  return partes.length ? partes.join(" · ") : null;
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] || "membro";
}

export function empreendimentosDoDossie(respostas: Respostas, nomeMembro: string): NovoEmpreendimento[] {
  const itens = itensSecao(respostas, secao);
  if (!itens.length) {
    return [
      {
        origem_item_id: "primeiro",
        nome: `Primeiro de ${primeiroNome(nomeMembro)}`,
        cidade: null,
        uf: null,
        bairro: null,
        area_terreno: null,
        tipologias: [],
        situacao_terreno: null,
      },
    ];
  }
  return itens.map((item, i) => ({
    origem_item_id: item.id,
    nome: texto(item.nome) ?? `Empreendimento ${i + 1} de ${primeiroNome(nomeMembro)}`,
    cidade: texto(item.cidade),
    uf: texto(item.uf),
    bairro: texto(item.bairro),
    area_terreno: typeof item.area_terreno === "number" ? item.area_terreno : null,
    tipologias: Array.isArray(item.tipologias) ? (item.tipologias as string[]).filter((t) => typeof t === "string") : [],
    situacao_terreno: situacaoTerreno(item),
  }));
}

export const ETAPAS = [
  "Oportunidades e terrenos",
  "Mercado e produto",
  "Viabilidade e estruturação",
  "Capital e investimentos",
  "Projetos e aprovações",
  "Comercialização",
  "Construção e execução",
] as const;

export const ROTULO_PAPEL_PARTICIPACAO = {
  titular: "Titular",
  socio: "Sócio",
  parceiro_projeto: "Parceiro de projeto",
} as const;
