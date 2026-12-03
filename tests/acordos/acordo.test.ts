import { describe, expect, it } from "vitest";
import { formatarPercentual, lerPercentual, linhasDoBanco, textoAcordo, validarAcordo } from "@/lib/acordos/acordo";

function form(campos: [string, string][]): FormData {
  const fd = new FormData();
  for (const [k, v] of campos) fd.append(k, v);
  return fd;
}

const linha = (servico: string, percentual: string, base: string, observacao = ""): [string, string][] => [
  ["servico", servico],
  ["percentual", percentual],
  ["base", base],
  ["observacao", observacao],
];

describe("percentual", () => {
  it("aceita vírgula, ponto e %; rejeita zero, acima de 100 e lixo", () => {
    expect(lerPercentual("1,5")).toBe(1.5);
    expect(lerPercentual("2%")).toBe(2);
    expect(lerPercentual(" 50 ")).toBe(50);
    expect(lerPercentual("0")).toBeNull();
    expect(lerPercentual("101")).toBeNull();
    expect(lerPercentual("abc")).toBeNull();
    expect(lerPercentual("1,234")).toBeNull();
    expect(formatarPercentual(1.5)).toBe("1,5%");
  });
});

describe("validação do acordo", () => {
  it("lê as linhas e ignora as vazias", () => {
    const r = validarAcordo(
      form([
        ...linha("Crédito para incorporação", "1,5", "valor do crédito liberado"),
        ...linha("", "", ""),
        ...linha("Repasse de comissão", "50", "comissão recebida pelo parceiro", "pago em 10 dias"),
        ["condicoes", "Vale para indicações a partir de janeiro."],
      ]),
    );
    expect(r).toEqual({
      ok: true,
      linhas: [
        { servico: "Crédito para incorporação", percentual: 1.5, base: "valor do crédito liberado", observacao: "" },
        {
          servico: "Repasse de comissão",
          percentual: 50,
          base: "comissão recebida pelo parceiro",
          observacao: "pago em 10 dias",
        },
      ],
      condicoes: "Vale para indicações a partir de janeiro.",
    });
  });

  it("aponta linha incompleta e acordo vazio", () => {
    const r = validarAcordo(form([...linha("Corretagem", "", "")]));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.erros).sort()).toEqual(["base_0", "percentual_0"]);
    const vazio = validarAcordo(form(linha("", "", "")));
    expect(vazio.ok).toBe(false);
  });

  it("linhas vindas do banco são conferidas", () => {
    expect(linhasDoBanco([{ servico: "A", percentual: 2, base: "B" }, { x: 1 }, null])).toEqual([
      { servico: "A", percentual: 2, base: "B", observacao: "" },
    ]);
    expect(linhasDoBanco("lixo")).toEqual([]);
  });
});

describe("texto do acordo", () => {
  const base = {
    versao: 2,
    nome: "Paulo Crédito | Ltda",
    tipoPessoa: "pj" as const,
    documento: "11222333000181",
    email: "paulo@credito.com",
    linhas: [{ servico: "Crédito", percentual: 1.5, base: "valor | liberado", observacao: "" }],
    condicoes: "",
  };

  it("parceiro: cita o Termo de Parceria, documento e tabela, sem quebrar a tabela", () => {
    const t = textoAcordo({ ...base, papel: "parceiro" });
    expect(t).toContain("versão 2");
    expect(t).toContain("Termo de Parceria");
    expect(t).toContain("CNPJ sob o nº 11.222.333/0001-81");
    expect(t).toContain("| Crédito | 1,5% | valor \\| liberado | — |");
    expect(t).toContain("**PAULO CRÉDITO \\| LTDA**");
    expect(t).not.toContain("2.1. Condições adicionais");
  });

  it("membro sem documento e com condições adicionais", () => {
    const t = textoAcordo({ ...base, papel: "membro", documento: null, tipoPessoa: null, condicoes: "Indicações de **SP**" });
    expect(t).toContain("Termo de Adesão");
    expect(t).not.toContain("inscrito(a)");
    expect(t).toContain("2.1. Condições adicionais: Indicações de \\*\\*SP\\*\\*");
  });
});
