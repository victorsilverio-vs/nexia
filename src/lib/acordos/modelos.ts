/**
 * Modelos prontos para cadastrar parceiros sem reescrever texto: a condição da Contribuição de Parceria
 * (cláusula 6.7.1 do Termo de Parceria) e o Acordo Comercial padrão por tipo de parceiro.
 * A equipe escolhe o modelo e ajusta o que for diferente naquele parceiro antes de enviar.
 */
import type { LinhaAcordo } from "./acordo";

export type ModeloCondicao = { id: string; nome: string; texto: string };

export const MODELOS_CONDICAO_PARCEIRO: ModeloCondicao[] = [
  {
    id: "isento",
    nome: "Parceiro isento (R$ 5 por mês)",
    texto:
      "Parceiro isento. Enquanto vigorar o Acordo Comercial (Matriz Comercial individual) do PARCEIRO, a Contribuição de Parceria da Cláusula 6.7 fica substituída por valor simbólico de R$ 5,00 (cinco reais) por mês, sem reajuste, cobrado pela mesma plataforma de pagamentos. Esta condição não tem prazo de encerramento e não passa para o valor da Cláusula 6.7 ao fim de nenhum período. A VS só poderá alterá-la com aviso de 30 (trinta) dias, e nesse caso o PARCEIRO poderá rescindir este Termo sem multa.",
  },
  {
    id: "fundador",
    nome: "Parceiro fundador (70% nos 3 primeiros meses)",
    texto:
      "Parceiro fundador: 70% (setenta por cento) de desconto nas 3 (três) primeiras mensalidades da Contribuição de Parceria, pagas de uma vez, no valor de R$ 447,30 (quatrocentos e quarenta e sete reais e trinta centavos), em até 3 (três) parcelas. A partir do 4º (quarto) mês, aplica-se o valor da Cláusula 6.7.",
  },
];

export type ModeloAcordo = { id: string; nome: string; linhas: LinhaAcordo[]; condicoes: string };

export const MODELOS_ACORDO: ModeloAcordo[] = [
  {
    id: "corretor",
    nome: "Corretor e estruturador de negócios",
    linhas: [
      {
        servico: "Intermediação de compra e venda de imóveis e terrenos (corretagem)",
        percentual: 50,
        base: "comissão total do negócio",
        observacao:
          "Havendo outros corretores ou parceiros no negócio, a parte da VS é proporcional e combinada por escrito antes do fechamento.",
      },
      {
        servico: "Estruturação de negócios imobiliários (captação, assessoria, sociedades)",
        percentual: 10,
        base: "honorários efetivamente recebidos pelo parceiro",
        observacao: "Quando a remuneração não for comissão sobre a venda.",
      },
    ],
    condicoes:
      "Havendo outros corretores ou parceiros no negócio, o PARCEIRO registra na Plataforma, antes do fechamento, a divisão da comissão combinada entre as partes, com a parte de cada um. Sem esse registro, vale o percentual da tabela sobre a comissão total do negócio.",
  },
  {
    id: "credito",
    nome: "Crédito",
    linhas: [
      {
        servico: "Intermediação de crédito e funding para incorporação",
        percentual: 50,
        base: "comissão efetivamente recebida pelo parceiro",
        observacao: "Ex.: comissão de 4% do crédito liberado → 2% para a VS.",
      },
    ],
    condicoes:
      "O PARCEIRO informa na Plataforma o valor do crédito liberado e a comissão recebida, com o documento que a comprove (contrato com a instituição financeira, recibo ou nota fiscal).",
  },
];
