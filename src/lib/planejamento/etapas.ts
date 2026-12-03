import { ETAPAS } from "@/lib/empreendimentos/do-dossie";

/**
 * As 7 etapas da metodologia NEXIA com as principais subetapas (texto do Victor, com complementos).
 * Aparecem no documento do planejamento e orientam a IA a desdobrar o plano de ação da etapa atual.
 */
export const SUBETAPAS: readonly (readonly string[])[] = [
  [
    "Planejamento estratégico",
    "Prospecção e originação de terrenos (corretores, terrenistas e parceiros)",
    "Leitura preliminar do zoneamento e da legislação urbanística",
    "Due diligence do terreno (matrícula, IPTU, certidões do proprietário: CPF/CNPJ)",
    "Aspectos ambientais",
    "Negociação e formalização do terreno (compra, permuta ou parceria)",
  ],
  [
    "Estudo de mercado (demanda, oferta, preço e forma de pagamento)",
    "Estudo de massa e potencial construtivo",
    "Definição do público-alvo",
    "Definição do produto (tipologia, metragens, padrão e diferenciais)",
  ],
  [
    "Viabilidade financeira",
    "Análise de cenários e sensibilidade",
    "Business plan",
    "Contratos de parceria (terrenista, sócios)",
    "Estruturação jurídica da SPE e da SCP",
    "Planejamento tributário (RET e patrimônio de afetação)",
  ],
  [
    "Estudo de funding (capital próprio, investidores, permuta, financiamento à produção)",
    "Manual dos investidores",
    "Captação de investidores",
    "Formalização dos aportes e governança com os investidores",
  ],
  [
    "Cronograma",
    "Estudo preliminar",
    "Licenciamento",
    "Projetos executivos",
    "Aprovação",
    "Compatibilização",
    "Memoriais",
    "Registro da incorporação",
  ],
  [
    "Revisão da viabilidade",
    "Tabelas de venda",
    "Branding",
    "Marketing",
    "Parcerias com imobiliárias e corretores",
    "Treinamento da equipe de vendas",
    "Gestão comercial",
    "Análise de propostas",
    "Contratos de venda e repasse",
  ],
  [
    "Orçamento final",
    "Contratação da construtora",
    "Planejamento de obra",
    "Acompanhamento físico-financeiro",
    "Revisão do orçamento",
    "Entrega, habite-se e instituição do condomínio",
  ],
];

/** "1. Oportunidades e terrenos: planejamento estratégico; prospecção..." (para a IA). */
export function etapasEmTexto(): string {
  return ETAPAS.map((e, i) => `   ${i + 1}. ${e}: ${SUBETAPAS[i].join("; ")}.`).join("\n");
}
