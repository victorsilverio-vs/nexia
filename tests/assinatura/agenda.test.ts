import { describe, expect, it } from "vitest";
import { AGENDA, codigoLinkAsaas, faixaVigente, linksParaConferir, problemaDoLink } from "@/lib/assinatura/agenda";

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
    expect(em("2026-12-10T03:00:00Z")).toBe("Lançamento 50%");
    expect(em("2026-12-10T23:59:59-03:00")).toBe("Lançamento 50%");
    expect(em("2026-12-11T00:00:00-03:00")).toBe("Lançamento 40%");
  });

  it("um link por dia até 13/12", () => {
    expect(em("2026-12-10T12:00:00-03:00")).toBe("Lançamento 50%");
    expect(em("2026-12-11T12:00:00-03:00")).toBe("Lançamento 40%");
    expect(em("2026-12-12T12:00:00-03:00")).toBe("Lançamento 30%");
    expect(em("2026-12-13T23:59:59-03:00")).toBe("Lançamento 20%");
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

describe("oferta da página de assinatura", async () => {
  const { ofertaVigente } = await import("@/lib/assinatura/agenda");

  it("antes da abertura não há oferta (vai para o grupo)", () => {
    expect(ofertaVigente(new Date("2026-12-09T20:00:00-03:00"))).toBeNull();
  });

  it("dia 9: 3x de R$ 248,50, termina à meia-noite, amanhã 3x de R$ 298,20", () => {
    const o = ofertaVigente(new Date("2026-12-09T21:00:00-03:00"))!;
    expect(o.faixa.rotulo).toBe("Lançamento 50%");
    expect(o.parcela).toBe(248.5);
    expect(o.terminaEm?.toISOString()).toBe(new Date("2026-12-11T00:00:00-03:00").toISOString());
    expect(o.proxima).toEqual({ rotulo: "Lançamento 40%", parcela: 298.2 });
  });

  it("dia 13: último dia, depois vem a mensal de R$ 497", () => {
    const o = ofertaVigente(new Date("2026-12-13T10:00:00-03:00"))!;
    expect(o.parcela).toBe(397.6);
    expect(o.proxima).toEqual({ rotulo: "Assinatura mensal R$ 497", parcela: 497 });
  });

  it("depois do lançamento: mensal sem prazo", () => {
    const o = ofertaVigente(new Date("2027-01-10T10:00:00-03:00"))!;
    expect(o.faixa.ciclo).toBe("mensal");
    expect(o.parcela).toBe(497);
    expect(o.terminaEm).toBeNull();
    expect(o.proxima).toBeNull();
  });
});

describe("alarme dos links de pagamento", () => {
  const em = (s: string) => new Date(s);

  it("só reconhece links do Asaas", () => {
    expect(codigoLinkAsaas("https://www.asaas.com/c/78l36cbtjrquuc7l")).toBe("78l36cbtjrquuc7l");
    expect(codigoLinkAsaas("https://chat.whatsapp.com/H298uWOEuJZ1dox3rUaKmJ")).toBeNull();
  });

  it("confere o link vigente e os que começam nas próximas 48 h", () => {
    const l = linksParaConferir(em("2026-12-10T22:30:00-03:00"));
    expect(l.map((x) => x.rotulo)).toEqual(["Lançamento 50%", "Lançamento 40%", "Lançamento 30%"]);
    expect(linksParaConferir(em("2026-12-06T12:00:00-03:00"))).toEqual([]);
    expect(linksParaConferir(em("2026-12-08T12:00:00-03:00")).map((x) => x.rotulo)).toEqual(["Lançamento 50%"]);
    expect(linksParaConferir(em("2026-12-20T12:00:00-03:00")).map((x) => x.rotulo)).toEqual(["Assinatura mensal R$ 497"]);
  });

  it("aponta link desativado, apagado, não encontrado ou que encerra antes do fim da faixa", () => {
    const [cinquenta] = linksParaConferir(em("2026-12-10T22:30:00-03:00"));
    const ok = { ativo: true, apagado: false, encerraEm: null };
    expect(problemaDoLink(cinquenta, ok)).toBeNull();
    expect(problemaDoLink(cinquenta, { ...ok, encerraEm: "2026-12-10" })).toBeNull();
    expect(problemaDoLink(cinquenta, { ...ok, encerraEm: "2026-12-09" })).toMatch(/09\/12\/2026/);
    expect(problemaDoLink(cinquenta, { ...ok, ativo: false })).toMatch(/desativado/);
    expect(problemaDoLink(cinquenta, { ...ok, apagado: true })).toMatch(/apagado/);
    expect(problemaDoLink(cinquenta, null)).toMatch(/não foi encontrado/);
  });
});
