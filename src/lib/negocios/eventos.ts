/** Texto de cada passo da linha do tempo de um negócio. Função pura, testada. */
import { ROTULO_STATUS_NEGOCIO, dataBR, ehStatus, moeda } from "./regras";

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const pct = (v: unknown) => `${String(num(v) ?? 0).replace(".", ",")}%`;
const txt = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");

export function textoEvento(tipo: string, d: Record<string, unknown>): string {
  switch (tipo) {
    case "cliente_aceitou":
      return "O membro indicado aceitou o contato";
    case "cliente_recusou":
      return "O membro indicado preferiu não ser contatado agora";
    case "prestador_aceitou":
      return "Quem atende aceitou a indicação";
    case "prestador_recusou":
      return "Quem atende não aceitou a indicação";
    case "registrado":
      return "Indicação registrada";
    case "status": {
      const para = String(d.para ?? "");
      if (para === "reuniao_marcada")
        return d.reuniao_em ? `Reunião marcada para ${dataBR(String(d.reuniao_em))}` : "Reunião marcada";
      if (para === "fechado") {
        const partes = ["Negócio fechado"];
        if (num(d.valor)) partes.push(moeda(num(d.valor)!));
        if (d.previsao) partes.push(`previsão de recebimento ${dataBR(String(d.previsao))}`);
        if (d.recorrente) partes.push("cobrado por mensalidade");
        return partes.join(" · ");
      }
      if (para === "perdido") return txt(d.motivo) ? `Perdido: ${txt(d.motivo)}` : "Perdido";
      return ehStatus(para) ? ROTULO_STATUS_NEGOCIO[para] : "Andamento atualizado";
    }
    case "fechamento_ajustado": {
      const partes = ["Fechamento ajustado"];
      if (num(d.valor)) partes.push(moeda(num(d.valor)!));
      if (d.previsao) partes.push(`previsão de recebimento ${dataBR(String(d.previsao))}`);
      if (d.recorrente) partes.push("cobrado por mensalidade");
      return partes.join(" · ");
    }
    case "reuniao":
      return `Reunião marcada para ${dataBR(String(d.reuniao_em ?? ""))}`;
    case "proposta_pendente":
      return `Pediu comissão diferenciada de ${pct(d.percentual)}${txt(d.motivo) ? `: ${txt(d.motivo)}` : ""}`;
    case "proposta_aceita":
      return `Victor aceitou a comissão de ${pct(d.percentual)}${txt(d.comentario) ? `: ${txt(d.comentario)}` : ""}`;
    case "proposta_recusada":
      return `Victor manteve a comissão da tabela${txt(d.comentario) ? `: ${txt(d.comentario)}` : ""}`;
    case "taxa_definida":
      return "Comissão definida pela VS";
    case "conferido":
      return "Conferido pela equipe";
    case "recebimento":
      return `Cliente pagou ${moeda(num(d.valor) ?? 0)}${d.recebido_em ? ` em ${dataBR(String(d.recebido_em))}` : ""}`;
    case "recebimento_removido":
      return `Recebimento de ${moeda(num(d.valor) ?? 0)} removido`;
    case "comissao_paga":
      return `Comissão paga: ${moeda(num(d.valor) ?? 0)} ${d.destino === "vs" ? "para a VS" : "para quem indicou"}`;
    case "comissao_confirmada":
      return `Recebimento da comissão confirmado (${moeda(num(d.valor) ?? 0)})`;
    case "comissao_removida":
      return `Pix de comissão removido (${moeda(num(d.valor) ?? 0)})`;
    default:
      return "Atualização";
  }
}

/** Passo que o membro indicado como cliente lê na linha do tempo dele (sem valores). */
export function textoPassoCliente(passo: string, reuniaoEm: string | null): string {
  if (passo === "em_contato") return "Entrou em contato";
  if (passo === "reuniao_marcada") return reuniaoEm ? `Reunião marcada para ${dataBR(reuniaoEm)}` : "Reunião marcada";
  if (passo === "proposta_enviada") return "Proposta enviada";
  if (passo === "em_negociacao") return "Em negociação";
  if (passo === "fechado") return "Negócio fechado";
  if (passo === "perdido") return "Negócio não seguiu";
  return ehStatus(passo) ? ROTULO_STATUS_NEGOCIO[passo] : "Andamento atualizado";
}
