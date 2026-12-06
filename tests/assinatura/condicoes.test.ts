import { describe, expect, it } from "vitest";
import {
  descreverCondicao,
  fimDoPeriodo,
  horaDoInicio,
  lerCondicao,
  mesDoProximoVencimento,
  naoCobrar,
  percentualCondicoes,
  primeiroVencimentoCobrado,
  proximoVencimento,
  temCondicaoAtiva,
  valorNoVencimento,
  vencimentoDoInicio,
  type Condicao,
} from "@/lib/assinatura/condicoes";

const base = { motivo: "x", cancelada_em: null, aplicada_em: null, valor: null, percentual: null };
const desconto = (pct: number, desde: string, ate: string, id = 1): Condicao => ({
  ...base,
  id,
  tipo: "desconto",
  percentual: pct,
  desde,
  ate,
});
const isencao = (desde: string, ate: string, id = 2): Condicao => ({ ...base, id, tipo: "isencao", desde, ate });
const agora = new Date("2027-01-20T15:00:00-03:00");

describe("condições da mensalidade", () => {
  it("período por meses e próximo vencimento", () => {
    expect(fimDoPeriodo("2027-01", 2)).toBe("2027-02-28");
    expect(fimDoPeriodo("2027-11", 3)).toBe("2028-01-31");
    expect(mesDoProximoVencimento(new Date("2027-01-15T23:00:00-03:00"))).toBe("2027-01");
    expect(mesDoProximoVencimento(agora)).toBe("2027-02");
    expect(proximoVencimento(agora)).toBe("2027-02-15");
    expect(proximoVencimento(agora, "2027-04-15")).toBe("2027-04-15");
  });

  it("desconto e isenção valem só para vencimentos dentro do período; somam com indicação até zerar", () => {
    const cs = [desconto(30, "2027-02-01", "2027-03-31"), isencao("2027-05-01", "2027-05-31")];
    expect(percentualCondicoes(cs, "2027-01-15")).toBe(0);
    expect(percentualCondicoes(cs, "2027-03-15")).toBeCloseTo(0.3);
    expect(percentualCondicoes(cs, "2027-05-15")).toBe(1);
    const v = (venc: string, amigos = 0) =>
      valorNoVencimento({ amigosPagando: amigos, restanteIndicado: 0, condicoes: cs, vencimento: venc });
    expect(v("2027-02-15")).toBe(347.9);
    expect(v("2027-02-15", 2)).toBe(248.5); // 30% + 20%
    expect(v("2027-04-15")).toBe(497);
    expect(v("2027-05-15")).toBe(0);
    expect(naoCobrar(v("2027-05-15"))).toBe(true);
    expect(
      valorNoVencimento({ cheia: 297, amigosPagando: 0, restanteIndicado: 1, condicoes: [], vencimento: "2027-02-15" }),
    ).toBe(237.6);
  });

  it("condição cancelada não vale", () => {
    const c = { ...isencao("2027-02-01", "2027-02-28"), cancelada_em: "2027-01-10T00:00:00Z" };
    expect(percentualCondicoes([c], "2027-02-15")).toBe(0);
    expect(temCondicaoAtiva([c], agora)).toBe(false);
    expect(temCondicaoAtiva([isencao("2026-11-01", "2026-12-31")], agora)).toBe(true); // até 40 dias depois do fim
    expect(temCondicaoAtiva([isencao("2026-10-01", "2026-10-31")], agora)).toBe(false);
  });

  it("primeiro vencimento cobrado pula meses isentos", () => {
    const cs = [isencao("2027-02-01", "2027-03-31")];
    const valorEm = (v: string) => valorNoVencimento({ amigosPagando: 0, restanteIndicado: 0, condicoes: cs, vencimento: v });
    expect(primeiroVencimentoCobrado("2027-02-15", valorEm)).toEqual({ vencimento: "2027-04-15", valor: 497 });
    expect(primeiroVencimentoCobrado("2027-02-15", () => 0)).toEqual({ vencimento: "2027-02-15", valor: 0 });
  });

  it("começar a cobrança: cria 10 dias antes; rotina atrasada usa o próximo dia 15", () => {
    const c: Condicao = { ...base, id: 3, tipo: "inicio_cobranca", valor: 497, desde: "2027-02-15", ate: null };
    expect(horaDoInicio(c, new Date("2027-02-04T12:00:00-03:00"))).toBe(false);
    expect(horaDoInicio(c, new Date("2027-02-05T12:00:00-03:00"))).toBe(true);
    expect(horaDoInicio({ ...c, aplicada_em: "x" }, agora)).toBe(false);
    expect(vencimentoDoInicio(c, new Date("2027-02-05T12:00:00-03:00"))).toBe("2027-02-15");
    expect(vencimentoDoInicio(c, new Date("2027-02-20T12:00:00-03:00"))).toBe("2027-03-15");
  });

  it("lê o formulário e descreve para a pessoa", () => {
    const campos = { tipo: "desconto", mes: "2027-02", meses: "3", percentual: "30", valor: "", motivo: "compensação" };
    const d = lerCondicao(campos, agora);
    expect(d).toMatchObject({ ok: true, percentual: 30, desde: "2027-02-01", ate: "2027-04-30" });
    expect(lerCondicao({ ...campos, mes: "2027-01" }, agora).ok).toBe(false);
    expect(lerCondicao({ ...campos, percentual: "100" }, agora).ok).toBe(false);
    expect(lerCondicao({ ...campos, motivo: "" }, agora).ok).toBe(false);
    const i = lerCondicao({ ...campos, tipo: "inicio_cobranca", mes: "2027-04", valor: "1.200,50" }, agora);
    expect(i).toMatchObject({ ok: true, valor: 1200.5, desde: "2027-04-15", ate: null });
    expect(lerCondicao({ ...campos, tipo: "inicio_cobranca", valor: "3" }, agora).ok).toBe(false);

    if (!d.ok) throw new Error();
    expect(descreverCondicao({ ...base, id: 1, ...d }, false)).toBe(
      "Desconto de 30% nas mensalidades com vencimento de 02/2027 a 04/2027 (3 meses).",
    );
    expect(descreverCondicao(isencao("2027-05-01", "2027-05-31"), true)).toBe(
      "Isenção das Contribuições de Parceria com vencimento de 05/2027.",
    );
    if (!i.ok) throw new Error();
    expect(descreverCondicao({ ...base, id: 1, ...i }, true)).toBe(
      "A Contribuição de Parceria de R$ 1.200,50 por mês começa com vencimento em 15/04/2027.",
    );
  });
});
