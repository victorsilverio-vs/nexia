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

/** Situação de um link de pagamento. null quando o Asaas não acha o link (404); lança erro nas outras falhas. */
export async function situacaoLinkAsaas(
  codigo: string,
): Promise<{ ativo: boolean; apagado: boolean; encerraEm: string | null } | null> {
  const { base, headers } = configAsaas();
  const resposta = await fetch(`${base}/paymentLinks/${encodeURIComponent(codigo)}`, {
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (resposta.status === 404) return null;
  if (!resposta.ok) throw await erroAsaas(resposta, "buscar link de pagamento");
  const l = (await resposta.json()) as { active?: unknown; deleted?: unknown; endDate?: unknown };
  return {
    ativo: l.active === true,
    apagado: l.deleted === true,
    encerraEm: typeof l.endDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(l.endDate) ? l.endDate.slice(0, 10) : null,
  };
}

function configAsaas() {
  const chave = process.env.ASAAS_API_KEY;
  if (!chave) throw new Error("ASAAS_API_KEY não configurada");
  const base = (process.env.ASAAS_API_URL || "https://api.asaas.com/v3").replace(/\/$/, "");
  return {
    base,
    headers: { access_token: chave, "User-Agent": "nexia", accept: "application/json", "content-type": "application/json" },
  };
}

/** Lê só o código de erro do Asaas (nunca dados pessoais) para registrar. */
async function erroAsaas(resposta: Response, acao: string): Promise<Error> {
  let codigo = "";
  try {
    const corpo = (await resposta.json()) as { errors?: { code?: string }[] };
    codigo =
      corpo.errors
        ?.map((e) => e.code)
        .filter(Boolean)
        .join(",") ?? "";
  } catch {
    // corpo sem JSON
  }
  return new Error(`Asaas respondeu ${resposta.status} ao ${acao}${codigo ? ` (${codigo})` : ""}`);
}

export type NovaAssinaturaAsaas = {
  cliente: string;
  valor: number;
  /** AAAA-MM-DD */
  primeiroVencimento: string;
  descricao: string;
  /** Id da nossa assinatura, para achar de novo sem duplicar. */
  referencia: string;
};

/** Assinatura ativa do cliente criada por nós antes (mesma referência), se houver: evita duplicar. */
export async function buscarAssinaturaAsaas(cliente: string, referencia: string): Promise<string | null> {
  const { base, headers } = configAsaas();
  const url = `${base}/subscriptions?customer=${encodeURIComponent(cliente)}&externalReference=${encodeURIComponent(referencia)}&status=ACTIVE`;
  const resposta = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
  if (!resposta.ok) throw await erroAsaas(resposta, "buscar assinatura");
  const corpo = (await resposta.json()) as { data?: { id?: string; externalReference?: string; deleted?: boolean }[] };
  const achada = (corpo.data ?? []).find((s) => s.externalReference === referencia && !s.deleted && s.id);
  return achada?.id ?? null;
}

/** Cria a assinatura mensal. A forma de pagamento fica a critério do cliente em cada cobrança (UNDEFINED). */
export async function criarAssinaturaAsaas(n: NovaAssinaturaAsaas): Promise<string> {
  const { base, headers } = configAsaas();
  const resposta = await fetch(`${base}/subscriptions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      customer: n.cliente,
      billingType: "UNDEFINED",
      value: n.valor,
      nextDueDate: n.primeiroVencimento,
      cycle: "MONTHLY",
      description: n.descricao,
      externalReference: n.referencia,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!resposta.ok) throw await erroAsaas(resposta, "criar assinatura");
  const corpo = (await resposta.json()) as { id?: string };
  if (!corpo.id) throw new Error("Asaas não devolveu o id da assinatura");
  return corpo.id;
}

/** Cancela (remove) a assinatura no Asaas: param as cobranças futuras. */
export async function cancelarAssinaturaAsaas(id: string): Promise<void> {
  const { base, headers } = configAsaas();
  const resposta = await fetch(`${base}/subscriptions/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (!resposta.ok && resposta.status !== 404) throw await erroAsaas(resposta, "cancelar assinatura");
}

/** Muda o valor da assinatura mensal (desconto por indicação). Vale também para a cobrança já gerada e não paga. */
export async function atualizarValorAssinaturaAsaas(id: string, valor: number): Promise<void> {
  const { base, headers } = configAsaas();
  const resposta = await fetch(`${base}/subscriptions/${encodeURIComponent(id)}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ value: valor, updatePendingPayments: true }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!resposta.ok) throw await erroAsaas(resposta, "atualizar valor da assinatura");
}

export type CobrancaPendente = { id: string; vencimento: string; valor: number };

/** Cobranças ainda não pagas (e não vencidas) da assinatura mensal. */
export async function cobrancasPendentesAsaas(assinaturaId: string): Promise<CobrancaPendente[]> {
  const { base, headers } = configAsaas();
  const url = `${base}/subscriptions/${encodeURIComponent(assinaturaId)}/payments?status=PENDING&limit=20`;
  const resposta = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
  if (!resposta.ok) throw await erroAsaas(resposta, "listar cobranças da assinatura");
  const corpo = (await resposta.json()) as { data?: { id?: string; dueDate?: string; value?: number; deleted?: boolean }[] };
  return (corpo.data ?? [])
    .filter((c) => c.id && c.dueDate && !c.deleted)
    .map((c) => ({ id: c.id!, vencimento: c.dueDate!.slice(0, 10), valor: Number(c.value ?? 0) }));
}

/** Apaga uma cobrança não paga (mês isento ou zerado por desconto). */
export async function apagarCobrancaAsaas(id: string): Promise<void> {
  const { base, headers } = configAsaas();
  const resposta = await fetch(`${base}/payments/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (!resposta.ok && resposta.status !== 404) throw await erroAsaas(resposta, "apagar cobrança");
}

/** Muda o valor de uma cobrança não paga, mantendo o vencimento. */
export async function atualizarValorCobrancaAsaas(c: CobrancaPendente, valor: number): Promise<void> {
  const { base, headers } = configAsaas();
  const resposta = await fetch(`${base}/payments/${encodeURIComponent(c.id)}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ value: valor, dueDate: c.vencimento }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!resposta.ok) throw await erroAsaas(resposta, "atualizar valor da cobrança");
}
