import { SECOES, marcados, rotuloOpcao, type Pergunta, type Valores } from "./perguntas";
import { formatarMoeda, itensSecao, vazio, valoresSecao, visivel, type Respostas } from "./validacao";

function valorEmTexto(p: Pergunta, v: unknown): string | null {
  switch (p.tipo) {
    case "simNao":
      return v ? "Sim" : "Não";
    case "escolha":
      return rotuloOpcao(p, v);
    case "multipla":
      return marcados(v)
        .map((x) => rotuloOpcao(p, x))
        .join(", ");
    case "moeda":
      return formatarMoeda(Number(v)).replace(/ /g, " ");
    case "numero":
      return `${p.prefixo ? `${p.prefixo} ` : ""}${Number(v).toLocaleString("pt-BR")}${p.sufixo ? ` ${p.sufixo}` : ""}`;
    // Minimização (LGPD): documentos e anexos não vão para a IA.
    case "cnpj":
    case "anexos":
      return null;
    default:
      return String(v);
  }
}

function perguntasEmTexto(perguntas: Pergunta[], valores: Valores): string[] {
  return perguntas
    .filter((p) => visivel(p, valores) && !vazio(valores[p.id]))
    .map((p) => {
      const t = valorEmTexto(p, valores[p.id]);
      return t === null ? null : `- ${p.rotulo}: ${t}`;
    })
    .filter((l): l is string => l !== null);
}

/** Dossiê em texto corrido, sem documentos nem anexos (para a IA). */
export function dossieEmTexto(respostas: Respostas): string {
  const partes: string[] = [];
  for (const secao of SECOES) {
    if (secao.tipo === "consentimentos") continue;
    if (secao.tipo === "simples") {
      const l = perguntasEmTexto(secao.perguntas, valoresSecao(respostas, secao));
      partes.push(`## ${secao.titulo}\n${l.length ? l.join("\n") : "(sem respostas)"}`);
    } else {
      const itens = itensSecao(respostas, secao);
      partes.push(
        `## ${secao.titulo}\n` +
          (itens.length
            ? itens
                .map((item, i) => `### ${secao.rotuloItem} ${i + 1}\n${perguntasEmTexto(secao.perguntas, item).join("\n")}`)
                .join("\n")
            : "(nenhum)"),
      );
    }
  }
  return partes.join("\n\n");
}
