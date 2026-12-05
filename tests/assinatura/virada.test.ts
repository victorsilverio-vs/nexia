import { describe, expect, it } from "vitest";
import { horaDaVirada, primeiroVencimento } from "@/lib/assinatura/virada";

describe("virada do lançamento", () => {
  const agora = new Date("2027-02-20T12:00:00Z");

  it("membro e parceiro: primeiro dia 15 a partir do fim do lançamento (horário de Brasília)", () => {
    expect(primeiroVencimento("2027-03-05T15:00:00Z", agora)).toBe("2027-03-15");
    expect(primeiroVencimento("2027-03-15T15:00:00Z", agora)).toBe("2027-03-15");
    expect(primeiroVencimento("2027-03-16T02:00:00Z", agora)).toBe("2027-03-15"); // 23h do dia 15 em Brasília
    expect(primeiroVencimento("2027-03-16T15:00:00Z", agora)).toBe("2027-04-15");
    expect(primeiroVencimento("2027-12-20T15:00:00Z", agora)).toBe("2028-01-15");
  });

  it("nunca no passado: rotina atrasada joga para o próximo dia 15 a partir de amanhã", () => {
    expect(primeiroVencimento("2027-02-10T15:00:00Z", agora)).toBe("2027-03-15");
    expect(primeiroVencimento("2027-02-10T15:00:00Z", new Date("2027-02-14T12:00:00Z"))).toBe("2027-02-15");
    expect(primeiroVencimento("2027-02-10T15:00:00Z", new Date("2027-02-15T12:00:00Z"))).toBe("2027-03-15");
  });

  it("hora da virada: 10 dias antes, só lançamento ativo/atrasado sem mensal criada", () => {
    const base = { ciclo: "lancamento_3m", status: "ativa", vence_em: "2027-03-02T12:00:00Z", asaas_assinatura_id: null };
    expect(horaDaVirada(base, agora)).toBe(true);
    expect(horaDaVirada({ ...base, vence_em: "2027-03-03T12:00:01Z" }, agora)).toBe(false);
    expect(horaDaVirada({ ...base, status: "atrasada" }, agora)).toBe(true);
    expect(horaDaVirada({ ...base, status: "cancelada" }, agora)).toBe(false);
    expect(horaDaVirada({ ...base, asaas_assinatura_id: "sub_1" }, agora)).toBe(false);
    expect(horaDaVirada({ ...base, ciclo: "mensal" }, agora)).toBe(false);
  });
});
