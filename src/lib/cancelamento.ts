/**
 * Pedido de cancelamento da assinatura. O membro não cancela sozinho: o pedido fica registrado
 * com data na Mesa (vale como pedido "pela Plataforma", cláusula 4.3 do Termo) e segue pelo
 * WhatsApp para a equipe conversar com ele. Funções puras (testadas).
 */

export const MOTIVOS = [
  { valor: "preco", rotulo: "O preço pesou no orçamento" },
  { valor: "tempo", rotulo: "Não tenho tempo para acompanhar agora" },
  { valor: "servico", rotulo: "Não gostei do serviço ou do atendimento" },
  { valor: "resultado", rotulo: "Não vi resultado no meu empreendimento" },
  { valor: "momento", rotulo: "O conteúdo não é para o meu momento" },
  { valor: "projeto_parado", rotulo: "Meu empreendimento parou ou foi cancelado" },
  { valor: "plataforma", rotulo: "Tive dificuldade com a plataforma" },
  { valor: "outra_assessoria", rotulo: "Vou seguir com outra assessoria ou sozinho" },
  { valor: "outro", rotulo: "Outro motivo" },
] as const;

export const VOLTARIA = { sim: "Sim", talvez: "Talvez", nao: "Não" } as const;
export const HORARIOS = { manha: "De manhã", tarde: "À tarde", noite: "À noite" } as const;

export type PedidoCancelamento = {
  motivos: string[]; // rótulos, na ordem da lista
  detalhes: string;
  ficaria: string;
  voltaria: keyof typeof VOLTARIA | null;
  horario: keyof typeof HORARIOS | null;
};

const LIMITE = 1000;
const limpar = (v: unknown) =>
  String(v ?? "")
    .replace(/\s+\n/g, "\n")
    .trim()
    .slice(0, LIMITE);

/** Lê e valida o formulário. Pelo menos um motivo; "Outro" pede uma explicação. */
export function lerPedido(fd: FormData): { ok: true; pedido: PedidoCancelamento } | { ok: false; erro: string } {
  const marcados = new Set(fd.getAll("motivos").map(String));
  const motivos = MOTIVOS.filter((m) => marcados.has(m.valor)).map((m) => m.rotulo);
  if (!motivos.length) return { ok: false, erro: "Marque pelo menos um motivo." };
  const detalhes = limpar(fd.get("detalhes"));
  if (marcados.has("outro") && detalhes.length < 3) return { ok: false, erro: "Conte qual é o outro motivo." };
  const voltaria = String(fd.get("voltaria") ?? "");
  const horario = String(fd.get("horario") ?? "");
  return {
    ok: true,
    pedido: {
      motivos,
      detalhes,
      ficaria: limpar(fd.get("ficaria")),
      voltaria: voltaria in VOLTARIA ? (voltaria as keyof typeof VOLTARIA) : null,
      horario: horario in HORARIOS ? (horario as keyof typeof HORARIOS) : null,
    },
  };
}

/** Texto que chega no WhatsApp da equipe, já com as respostas. */
export function mensagemWhatsapp(nome: string, p: PedidoCancelamento, atendente = "Mariana"): string {
  const linhas = [
    `Olá, ${atendente}! Meu nome é ${nome.trim() || "membro da NEXIA"} e estou querendo cancelar minha assinatura da NEXIA por estes motivos:`,
    ...p.motivos.map((m) => `- ${m}`),
  ];
  if (p.detalhes) linhas.push("", `Mais detalhes: ${p.detalhes}`);
  if (p.ficaria) linhas.push("", `O que me faria ficar: ${p.ficaria}`);
  if (p.voltaria) linhas.push("", `Voltaria no futuro? ${VOLTARIA[p.voltaria]}`);
  if (p.horario) linhas.push(`Melhor horário para conversarmos: ${HORARIOS[p.horario].toLowerCase()}`);
  return linhas.join("\n");
}

/** Link do WhatsApp com a mensagem pronta. Número só com dígitos, com DDI (ex.: 5561999990000). */
export function linkWhatsapp(numero: string | undefined, mensagem: string): string | null {
  const digitos = (numero ?? "").replace(/\D/g, "");
  if (digitos.length < 12 || digitos.length > 13) return null;
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensagem)}`;
}

/** Dentro dos 7 dias de arrependimento (art. 49 do CDC, cláusula 4.2 do Termo)? */
export function dentroDoArrependimento(adesao: string | null, agora = new Date()): boolean {
  if (!adesao) return false;
  const dias = (agora.getTime() - new Date(adesao).getTime()) / 86_400_000;
  return dias >= 0 && dias <= 7;
}
