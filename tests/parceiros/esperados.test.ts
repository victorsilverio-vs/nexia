import { describe, expect, it } from "vitest";
import { separarEmails } from "@/lib/parceiros/esperados";

describe("parceiros esperados", () => {
  it("separa e-mails colados, em minúsculas e sem repetir", () => {
    expect(separarEmails(" Fulano@Empresa.com.br\nciclana@x.com, fulano@empresa.com.br; errado@\n\n")).toEqual({
      validos: ["fulano@empresa.com.br", "ciclana@x.com"],
      invalidos: ["errado@"],
    });
  });
});
