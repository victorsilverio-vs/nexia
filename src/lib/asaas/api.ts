import "server-only";

export type ClienteAsaas = { nome: string; email: string | null; telefone: string | null; documento: string | null };

/** Busca no Asaas quem pagou. Lança erro em falha (quem chama registra e segue). */
export async function buscarClienteAsaas(clienteId: string): Promise<ClienteAsaas> {
  const chave = process.env.ASAAS_API_KEY;
  if (!chave) throw new Error("ASAAS_API_KEY não configurada");
  const base = (process.env.ASAAS_API_URL || "https://api.asaas.com/v3").replace(/\/$/, "");

  const resposta = await fetch(`${base}/customers/${encodeURIComponent(clienteId)}`, {
    headers: { access_token: chave, "User-Agent": "nexia", accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resposta.ok) throw new Error(`Asaas respondeu ${resposta.status} ao buscar cliente`);
  const c = (await resposta.json()) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return {
    nome: s(c.name) ?? "",
    email: s(c.email)?.toLowerCase() ?? null,
    telefone: s(c.mobilePhone) ?? s(c.phone),
    documento: s(c.cpfCnpj)?.replace(/\D/g, "") || null,
  };
}
