/**
 * Chave Pix para receber comissões por indicação (Taxa de Negócio paga por Pix direto). Regras puras, testadas.
 */

export const TIPOS_PIX = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  telefone: "Celular",
  aleatoria: "Chave aleatória",
} as const;
export type TipoPix = keyof typeof TIPOS_PIX;

export type ChavePix = { tipo: TipoPix; chave: string; titular: string };

export const ehTipoPix = (v: unknown): v is TipoPix => typeof v === "string" && v in TIPOS_PIX;

const digitos = (s: string) => s.replace(/\D/g, "");

function cpfValido(c: string): boolean {
  if (!/^\d{11}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}

function cnpjValido(c: string): boolean {
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((t, p, i) => t + p * Number(c[i]), 0);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

/** Confere e normaliza a chave no formato que o Pix usa. Devolve a chave pronta ou a mensagem de erro. */
export function normalizarChave(tipo: TipoPix, bruta: string): { ok: true; chave: string } | { ok: false; erro: string } {
  const v = (bruta ?? "").trim();
  switch (tipo) {
    case "cpf": {
      const d = digitos(v);
      return cpfValido(d) ? { ok: true, chave: d } : { ok: false, erro: "CPF inválido." };
    }
    case "cnpj": {
      const d = digitos(v);
      return cnpjValido(d) ? { ok: true, chave: d } : { ok: false, erro: "CNPJ inválido." };
    }
    case "email": {
      const e = v.toLowerCase();
      return e.length <= 77 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)
        ? { ok: true, chave: e }
        : { ok: false, erro: "E-mail inválido." };
    }
    case "telefone": {
      let d = digitos(v);
      if (d.length === 13 && d.startsWith("55")) d = d.slice(2);
      return /^\d{2}9\d{8}$/.test(d)
        ? { ok: true, chave: `+55${d}` }
        : { ok: false, erro: "Celular inválido. Use DDD + número, ex.: (61) 98160-9038." };
    }
    case "aleatoria": {
      const a = v.toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(a)
        ? { ok: true, chave: a }
        : { ok: false, erro: "Chave aleatória inválida (são 32 letras e números com hífens)." };
    }
  }
}

export function lerChavePix(fd: FormData): { ok: true; dados: ChavePix } | { ok: false; erros: Record<string, string> } {
  const tipo = String(fd.get("tipo") ?? "");
  const titular = String(fd.get("titular") ?? "")
    .trim()
    .slice(0, 120);
  const erros: Record<string, string> = {};
  if (!ehTipoPix(tipo)) erros.tipo = "Escolha o tipo da chave.";
  if (titular.length < 2) erros.titular = "Informe o nome do titular da conta.";
  let chave = "";
  if (ehTipoPix(tipo)) {
    const r = normalizarChave(tipo, String(fd.get("chave") ?? ""));
    if (r.ok) chave = r.chave;
    else erros.chave = r.erro;
  }
  if (Object.keys(erros).length) return { ok: false, erros };
  return { ok: true, dados: { tipo: tipo as TipoPix, chave, titular } };
}

/** Chave para exibir: CPF e CNPJ com pontuação, celular legível. */
export function exibirChave(tipo: string, chave: string): string {
  if (tipo === "cpf" && /^\d{11}$/.test(chave)) return chave.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (tipo === "cnpj" && /^\d{14}$/.test(chave)) return chave.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  if (tipo === "telefone" && /^\+55\d{11}$/.test(chave)) return chave.replace(/\+55(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  return chave;
}

export type ParteTaxa = { destino: "vs" | "indicador"; devido: number; pago: number; confirmado: number; falta: number };

/** Quanto de cada parte já foi pago (e confirmado) e quanto falta, em centavos exatos. */
export function situacaoDasPartes(
  partes: { destino: "vs" | "indicador"; devido: number }[],
  pagamentos: { destino: string; valor: number; confirmado: boolean }[],
): ParteTaxa[] {
  const c = (v: number) => Math.round(v * 100);
  return partes.map((p) => {
    const meus = pagamentos.filter((g) => g.destino === p.destino);
    const pago = meus.reduce((t, g) => t + c(g.valor), 0);
    const confirmado = meus.filter((g) => g.confirmado).reduce((t, g) => t + c(g.valor), 0);
    return {
      destino: p.destino,
      devido: p.devido,
      pago: pago / 100,
      confirmado: confirmado / 100,
      falta: Math.max(0, c(p.devido) - pago) / 100,
    };
  });
}
