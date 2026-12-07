/**
 * Contratos que todo incorporador precisa, por etapa (lista aprovada pelo Victor).
 * O admin vê quais ainda não têm modelo na Biblioteca; o membro só vê os que já têm arquivo.
 */
export type TipoContrato = { chave: string; titulo: string; etapa: number };

export const TIPOS_CONTRATO: readonly TipoContrato[] = [
  { chave: "nda", titulo: "Termo de confidencialidade (NDA)", etapa: 1 },
  { chave: "proposta_terreno", titulo: "Proposta de compra de terreno", etapa: 1 },
  { chave: "opcao_compra", titulo: "Opção de compra (reserva do terreno)", etapa: 1 },
  { chave: "promessa_terreno", titulo: "Promessa de compra e venda de terreno", etapa: 1 },
  { chave: "permuta_fisica", titulo: "Permuta física (unidades)", etapa: 1 },
  { chave: "permuta_financeira", titulo: "Permuta financeira (% das vendas)", etapa: 1 },
  { chave: "corretor_terreno", titulo: "Contrato de intermediação com corretor de terrenos", etapa: 1 },
  { chave: "memorando_socios", titulo: "Memorando de entendimentos entre sócios", etapa: 3 },
  { chave: "contrato_social_spe", titulo: "Contrato social de SPE", etapa: 3 },
  { chave: "acordo_socios", titulo: "Acordo de sócios", etapa: 3 },
  { chave: "scp", titulo: "Constituição de SCP", etapa: 3 },
  { chave: "compromisso_investidor", titulo: "Termo de compromisso de investidor", etapa: 4 },
  { chave: "mutuo_conversivel", titulo: "Mútuo conversível", etapa: 4 },
  { chave: "projeto_arquitetura", titulo: "Contrato de projeto de arquitetura", etapa: 5 },
  { chave: "projetos_complementares", titulo: "Contrato de projetos complementares", etapa: 5 },
  { chave: "consultoria_aprovacao", titulo: "Contrato de consultoria de aprovação e legalização", etapa: 5 },
  { chave: "promessa_unidade", titulo: "Promessa de compra e venda de unidade", etapa: 6 },
  { chave: "quadro_resumo", titulo: "Quadro-resumo da promessa (Lei 13.786)", etapa: 6 },
  { chave: "intermediacao_vendas", titulo: "Contrato de intermediação de vendas (imobiliária)", etapa: 6 },
  { chave: "proposta_unidade", titulo: "Proposta de compra de unidade", etapa: 6 },
  { chave: "empreitada_global", titulo: "Empreitada global", etapa: 7 },
  { chave: "administracao_obra", titulo: "Administração de obra (preço de custo)", etapa: 7 },
  { chave: "gerenciamento_obra", titulo: "Contrato de gerenciamento de obra", etapa: 7 },
  { chave: "entrega_chaves", titulo: "Termo de entrega de chaves", etapa: 7 },
];

export const tipoContrato = (chave: string | null | undefined) => TIPOS_CONTRATO.find((t) => t.chave === chave) ?? null;

/** Tipos da lista que ainda não têm modelo, na ordem das etapas. */
export function tiposSemModelo(modelos: { tipo?: string | null }[]): TipoContrato[] {
  const ocupados = new Set(modelos.map((m) => m.tipo).filter(Boolean));
  return TIPOS_CONTRATO.filter((t) => !ocupados.has(t.chave));
}
