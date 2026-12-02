import "server-only";
import { existsSync } from "node:fs";
import { join } from "node:path";

/** Imagem da assinatura do Victor em public/assinatura-victor.png (opcional). */
export function caminhoAssinatura(): string | null {
  return existsSync(join(process.cwd(), "public", "assinatura-victor.png")) ? "/assinatura-victor.png" : null;
}
