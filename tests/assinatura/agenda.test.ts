import { describe, expect, it } from "vitest";
import { AGENDA, faixaVigente } from "@/lib/assinatura/agenda";

const em = (iso: string) => faixaVigente(new Date(iso)).rotulo;

describe("/assinar: link do momento (horário de Brasília)", () => {
  it("antes da abertura vai para o grupo do WhatsApp", () => {
    expect(em("2026-11-28T12:00:00-03:00")).toMatch(/grupo/);
    expect(em("2026-12-09T20:00:00-03:00")).toMatch(/grupo/); // live começa, desconto ainda não
    expect(em("2026-12-09T20:29:59-03:00")).toMatch(/grupo/);
  });

  it("50% abre às 20h30 de 9/12 e vai até 23h59", () => {
    expect(em("2026-12-09T20:30:00-03:00")).toBe("Lançamento 50%");
    expect(em("2026-12-09T23:59:59-03:00")).toBe("Lançamento 50%");
  });

  it("vira à meia-noite de Brasília, não à de Londres", () => {
    // 10/12 01:00 em UTC ainda é 9/12 22:00 em Brasília
    expect(em("2026-12-10T01:00:00Z")).toBe("Lançamento 50%");
    expect(em("2026-12-10T03:00:00Z")).toBe("Lançamento 40%");
  });

  it("um link por dia até 13/12", () => {
    expect(em("2026-12-10T12:00:00-03:00")).toBe("Lançamento 40%");
    expect(em("2026-12-11T12:00:00-03:00")).toBe("Lançamento 30%");
    expect(em("2026-12-12T12:00:00-03:00")).toBe("Lançamento 20%");
    expect(em("2026-12-13T23:59:59-03:00")).toBe("Lançamento 10%");
  });

  it("a partir de 14/12, assinatura mensal para sempre", () => {
    expect(em("2026-12-14T00:00:00-03:00")).toBe("Assinatura mensal R$ 497");
    expect(em("2028-06-01T00:00:00-03:00")).toBe("Assinatura mensal R$ 497");
  });

  it("agenda em ordem e só com endereços https", () => {
    const tempos = AGENDA.map((f) => new Date(f.inicio).getTime());
    expect([...tempos].sort((a, b) => a - b)).toEqual(tempos);
    for (const f of AGENDA) expect(f.destino).toMatch(/^https:\/\//);
  });
});
