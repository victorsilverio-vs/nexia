const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Separa os e-mails colados (um por linha, ou por vírgula/espaço), em minúsculas e sem repetição. */
export function separarEmails(texto: string): { validos: string[]; invalidos: string[] } {
  const itens = [
    ...new Set(
      texto
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  const ok = (e: string) => EMAIL.test(e) && e.length <= 200;
  return { validos: itens.filter(ok), invalidos: itens.filter((e) => !ok(e)) };
}
