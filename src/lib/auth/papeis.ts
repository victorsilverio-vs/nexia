/**
 * Regras de acesso por papel, puras e testáveis.
 * O banco (RLS) é a proteção definitiva; estas regras decidem o que o app mostra
 * e para onde redireciona.
 */

export const PAPEIS = ["admin", "equipe", "membro", "parceiro"] as const;
export type Papel = (typeof PAPEIS)[number];

export const PLANOS_ASSINATURA = ["nexia", "advisor", "advisor_private"] as const;
export type PlanoAssinatura = (typeof PLANOS_ASSINATURA)[number];

export const ROTULO_PAPEL: Record<Papel, string> = {
  admin: "Admin",
  equipe: "Equipe",
  membro: "Membro",
  parceiro: "Parceiro",
};

export const ROTULO_PLANO: Record<PlanoAssinatura, string> = {
  nexia: "NEXIA",
  advisor: "Advisor",
  advisor_private: "Advisor Private",
};

export function ehPapel(valor: unknown): valor is Papel {
  return typeof valor === "string" && (PAPEIS as readonly string[]).includes(valor);
}

/** Rotas abertas, sem login. */
const ROTAS_PUBLICAS = ["/entrar", "/auth", "/privacidade", "/assinar", "/indicacao", "/api/asaas/webhook", "/api/cron"];

/** Áreas restritas, do prefixo mais específico ao mais geral. */
const AREAS_RESTRITAS: { prefixo: string; papeis: readonly Papel[] }[] = [
  { prefixo: "/mesa", papeis: ["admin"] },
  { prefixo: "/equipe", papeis: ["admin", "equipe"] },
  // Áreas de membro: o parceiro não usa dossiê, plano, empreendimentos nem Conselho.
  { prefixo: "/dossie", papeis: ["admin", "equipe", "membro"] },
  { prefixo: "/planejamento", papeis: ["admin", "equipe", "membro"] },
  // O parceiro entra só nos empreendimentos para os quais foi convidado (o RLS filtra).
  { prefixo: "/empreendimentos", papeis: ["admin", "equipe", "membro", "parceiro"] },
  { prefixo: "/conselho", papeis: ["admin", "equipe", "membro"] },
  // Encontros: próxima Live e Board, e candidatar caso para a Live.
  { prefixo: "/encontros", papeis: ["membro"] },
  // Biblioteca de modelos: membros (por etapa), equipe e admin.
  { prefixo: "/biblioteca", papeis: ["admin", "equipe", "membro"] },
  // Conhecimento: vídeos de conteúdo por etapa, para membros, equipe e admin.
  { prefixo: "/conhecimento", papeis: ["admin", "equipe", "membro"] },
  // Boas-vindas depois do aceite do termo (equipe e admin veem como prévia).
  { prefixo: "/bem-vindo", papeis: ["admin", "equipe", "membro"] },
  // Perfil do Hub de Parceiros: só o próprio parceiro edita.
  { prefixo: "/perfil", papeis: ["parceiro"] },
  // Acordos comerciais da própria pessoa (a equipe usa /equipe/acordos).
  { prefixo: "/acordos", papeis: ["membro", "parceiro"] },
  // Pedido de cancelamento da própria assinatura.
  { prefixo: "/cancelar", papeis: ["membro", "parceiro"] },
  // Link pessoal e desconto por indicação.
  { prefixo: "/indicar", papeis: ["membro", "parceiro"] },
];

function casaPrefixo(caminho: string, prefixo: string): boolean {
  return caminho === prefixo || caminho.startsWith(prefixo + "/");
}

export function rotaPublica(caminho: string): boolean {
  return ROTAS_PUBLICAS.some((p) => casaPrefixo(caminho, p));
}

/** Pode este papel abrir esta rota? Rotas não listadas valem para qualquer usuário logado. */
export function podeAcessarRota(papel: Papel, caminho: string): boolean {
  if (rotaPublica(caminho)) return true;
  const area = AREAS_RESTRITAS.find((a) => casaPrefixo(caminho, a.prefixo));
  return area ? area.papeis.includes(papel) : true;
}

export function podePublicarPlano(papel: Papel): boolean {
  return papel === "admin";
}

export function podeCadastrarMembros(papel: Papel): boolean {
  return papel === "admin" || papel === "equipe";
}

export function podeConfirmarItens(papel: Papel): boolean {
  return papel === "admin" || papel === "equipe";
}

export function podeAlterarPapel(papel: Papel): boolean {
  return papel === "admin";
}

export type ItemMenu = { href: string; rotulo: string; novos?: number };

const MENU: (ItemMenu & {
  soPara?: readonly Papel[];
  soCupula?: boolean;
  soComAcordo?: boolean;
  /** Para o parceiro, só aparece quando ele participa de algum empreendimento. */
  soComEmpreendimento?: boolean;
})[] = [
  { href: "/", rotulo: "Início" },
  { href: "/dossie", rotulo: "Dossiê", soPara: ["membro"] },
  { href: "/planejamento", rotulo: "Planejamento", soPara: ["membro"] },
  { href: "/empreendimentos", rotulo: "Empreendimentos", soComEmpreendimento: true },
  { href: "/encontros", rotulo: "Encontros", soPara: ["membro"] },
  { href: "/biblioteca", rotulo: "Biblioteca" },
  { href: "/conhecimento", rotulo: "Conhecimento" },
  { href: "/perfil", rotulo: "Meu perfil", soPara: ["parceiro"] },
  { href: "/conselho", rotulo: "Conselho", soCupula: true },
  { href: "/parceiros", rotulo: "Parceiros", soPara: ["membro", "parceiro"] },
  { href: "/oportunidades", rotulo: "Oportunidades" },
  { href: "/acordos", rotulo: "Acordos", soComAcordo: true },
  { href: "/negocios", rotulo: "Negócios" },
  { href: "/indicar", rotulo: "Indique e ganhe", soPara: ["membro", "parceiro"] },
  { href: "/equipe/pendencias", rotulo: "Pendências", soPara: ["equipe"] },
  { href: "/equipe", rotulo: "Membros" },
  { href: "/equipe/parceiros", rotulo: "Parceiros" },
  { href: "/equipe/acordos", rotulo: "Acordos" },
  { href: "/equipe/assinaturas", rotulo: "Assinaturas" },
  { href: "/equipe/execucao", rotulo: "Confirmar itens" },
  { href: "/mesa/planejamentos", rotulo: "Planejamentos" },
  { href: "/mesa/board", rotulo: "Board" },
  { href: "/mesa/casos", rotulo: "Casos da Live" },
  { href: "/mesa/encontros", rotulo: "Encontros" },
  // Por último, a pedido do Victor.
  { href: "/mesa", rotulo: "Mesa do Victor" },
];

/**
 * Itens de menu que o papel enxerga. O Conselho aparece para membros da Cúpula, equipe e admin;
 * "Acordos" só para quem (membro ou parceiro) já recebeu algum acordo comercial.
 */
export function menuPara(
  papel: Papel,
  opcoes: { cupula?: boolean; acordos?: boolean; empreendimentos?: boolean } = {},
): ItemMenu[] {
  return MENU.filter(
    (item) =>
      podeAcessarRota(papel, item.href) &&
      (!item.soPara || item.soPara.includes(papel)) &&
      (!item.soCupula || papel !== "membro" || opcoes.cupula) &&
      (!item.soComAcordo || opcoes.acordos) &&
      (!item.soComEmpreendimento || papel !== "parceiro" || opcoes.empreendimentos),
  ).map(({ href, rotulo }) => ({ href, rotulo }));
}

/**
 * Destino seguro depois do login: só caminhos internos, nunca URL externa
 * (evita redirecionamento aberto via ?proximo=https://...).
 */
export function destinoSeguro(proximo: string | null | undefined): string {
  if (!proximo || !proximo.startsWith("/") || proximo.startsWith("//") || proximo.startsWith("/\\")) {
    return "/";
  }
  return proximo;
}
