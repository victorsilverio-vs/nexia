import { describe, expect, it } from "vitest";
import { dentroDoArrependimento, lerPedido, linkWhatsapp, mensagemWhatsapp } from "@/lib/cancelamento";

const fd = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};

describe("pedido de cancelamento", () => {
  it("exige pelo menos um motivo e explicação no 'outro'", () => {
    expect(lerPedido(fd([]))).toEqual({ ok: false, erro: "Marque pelo menos um motivo." });
    expect(lerPedido(fd([["motivos", "outro"]])).ok).toBe(false);
    expect(lerPedido(fd([["motivos", "inventado"]])).ok).toBe(false);
  });

  it("aceita vários motivos e monta a mensagem com as respostas", () => {
    const r = lerPedido(
      fd([
        ["motivos", "tempo"],
        ["motivos", "preco"],
        ["detalhes", "Obra atrasou."],
        ["voltaria", "talvez"],
        ["horario", "tarde"],
      ]),
    );
    if (!r.ok) throw new Error(r.erro);
    expect(r.pedido.motivos).toEqual(["O preço pesou no orçamento", "Não tenho tempo para acompanhar agora"]);
    const m = mensagemWhatsapp("Ana Souza", r.pedido);
    expect(m).toMatch(/^Olá, Mariana! Meu nome é Ana Souza e estou querendo cancelar/);
    expect(m).toContain("- O preço pesou no orçamento\n- Não tenho tempo");
    expect(m).toContain("Mais detalhes: Obra atrasou.");
    expect(m).toContain("Voltaria no futuro? Talvez");
    expect(m).toContain("Melhor horário para conversarmos: à tarde");
    expect(m).not.toContain("O que me faria ficar");
  });

  it("link do WhatsApp só com número válido", () => {
    expect(linkWhatsapp(undefined, "oi")).toBeNull();
    expect(linkWhatsapp("(61) 9999-0000", "oi")).toBeNull();
    expect(linkWhatsapp("+55 (61) 99999-0000", "a b\nc")).toBe("https://wa.me/5561999990000?text=a%20b%0Ac");
  });

  it("arrependimento de 7 dias", () => {
    const agora = new Date("2026-12-10T12:00:00Z");
    expect(dentroDoArrependimento("2026-12-05T12:00:00Z", agora)).toBe(true);
    expect(dentroDoArrependimento("2026-12-01T12:00:00Z", agora)).toBe(false);
    expect(dentroDoArrependimento(null, agora)).toBe(false);
  });
});
