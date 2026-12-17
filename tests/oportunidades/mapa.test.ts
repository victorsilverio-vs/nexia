import { describe, expect, it } from "vitest";
import { coordenadasDoLink, mapaEmbutido } from "@/lib/oportunidades/regras";

describe("mapa da oportunidade", () => {
  it("lê as coordenadas dos formatos comuns de link", () => {
    expect(coordenadasDoLink("https://www.google.com/maps/@-16.6869,-49.2648,17z")).toEqual({ lat: -16.6869, lng: -49.2648 });
    expect(coordenadasDoLink("https://maps.google.com/?q=-16.70123,-49.20456")).toEqual({ lat: -16.70123, lng: -49.20456 });
    expect(coordenadasDoLink("https://www.google.com/maps/search/-15.7801%2C-47.9292")).toEqual({ lat: -15.7801, lng: -47.9292 });
    expect(coordenadasDoLink("https://maps.app.goo.gl/AbCdEf123")).toBeNull();
    expect(coordenadasDoLink(null)).toBeNull();
  });

  it("sem coordenadas, mostra a região (bairro, cidade e UF), nunca o endereço", () => {
    expect(mapaEmbutido("https://maps.app.goo.gl/x", { bairro: "Setor Bueno", cidade: "Goiânia", uf: "GO" })).toBe(
      "https://maps.google.com/maps?q=Setor%20Bueno%2C%20Goi%C3%A2nia%2C%20GO&z=14&output=embed",
    );
    expect(mapaEmbutido("https://www.google.com/maps/@-16.6869,-49.2648,17z", { cidade: "Goiânia", uf: "GO" })).toBe(
      "https://maps.google.com/maps?q=-16.6869%2C-49.2648&z=16&output=embed",
    );
  });
});
