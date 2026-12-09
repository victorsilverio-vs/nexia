import { describe, expect, it } from "vitest";
import { limparLinkSala } from "@/lib/encontros";

describe("link das salas", () => {
  it("aceita só https", () => {
    expect(limparLinkSala(" https://us06web.zoom.us/j/84750803479?pwd=abc.1 ")).toBe(
      "https://us06web.zoom.us/j/84750803479?pwd=abc.1",
    );
    expect(limparLinkSala("")).toBeNull();
    expect(limparLinkSala("http://zoom.us/j/1")).toBe("invalido");
    expect(limparLinkSala("javascript:alert(1)")).toBe("invalido");
    expect(limparLinkSala("zoom")).toBe("invalido");
  });
});
