import { describe, expect, it } from "vitest";
import { acessoPelaAssinatura, bloqueado, inicioDaSuspensao } from "@/lib/assinatura/acesso";

const em = (s: string) => new Date(s);

describe("acesso pela assinatura", () => {
  it("sem assinatura ou em dia: liberado", () => {
    expect(acessoPelaAssinatura(null).tipo).toBe("liberado");
    expect(acessoPelaAssinatura({ status: "ativa", atrasada_desde: null, cancelada_em: null }).tipo).toBe("liberado");
  });

  it("atraso: avisa por 5 dias e suspende a partir do 6º (horário de Brasília)", () => {
    const a = { status: "atrasada", atrasada_desde: "2026-12-10", cancelada_em: null } as const;
    expect(inicioDaSuspensao("2026-12-10").toISOString()).toBe("2026-12-16T03:00:00.000Z");
    expect(acessoPelaAssinatura(a, em("2026-12-15T23:59:00-03:00")).tipo).toBe("atraso");
    const s = acessoPelaAssinatura(a, em("2026-12-16T00:00:00-03:00"));
    expect(s.tipo).toBe("suspenso");
    expect(bloqueado(s)).toBe(true);
  });

  it("cancelada: 30 dias para baixar documentos; depois, encerrado", () => {
    const a = { status: "cancelada", atrasada_desde: null, cancelada_em: "2026-12-01T12:00:00Z" } as const;
    const dentro = acessoPelaAssinatura(a, em("2026-12-30T12:00:00Z"));
    expect(dentro).toEqual({ tipo: "cancelada", ate: em("2026-12-31T12:00:00Z") });
    expect(bloqueado(dentro)).toBe(false);
    expect(acessoPelaAssinatura(a, em("2026-12-31T12:00:01Z")).tipo).toBe("encerrado");
  });

  it("atrasada sem data de vencimento não bloqueia (a equipe confere)", () => {
    expect(acessoPelaAssinatura({ status: "atrasada", atrasada_desde: null, cancelada_em: null }).tipo).toBe("liberado");
  });
});
