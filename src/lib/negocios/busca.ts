/** Busca de nomes para os campos com sugestão (indicações e negócios). Funções puras, testadas. */

export type OpcaoPessoa = {
  id: string;
  nome: string;
  /** Linha menor embaixo do nome na lista (ex.: empresa e serviços do parceiro). */
  detalhe?: string;
  /** Texto extra que também vale na busca (ex.: empresa e especialidade). */
  busca?: string;
};

/** Minúsculas e sem acento: "Lúcia" → "lucia". */
export function normalizarBusca(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Filtra pelo que a pessoa digitou: primeiro quem tem uma palavra do nome começando pelo texto
 * ("luc" → Lucas, Luciano, Ana Lúcia), depois quem só contém o texto no meio. Sem acento e sem maiúsculas.
 */
export function filtrarPessoas<T extends OpcaoPessoa>(opcoes: T[], texto: string, limite = 8): T[] {
  const q = normalizarBusca(texto);
  if (!q) return opcoes.slice(0, limite);
  const comeca: T[] = [];
  const contem: T[] = [];
  for (const o of opcoes) {
    const nome = normalizarBusca(o.nome);
    if (nome.startsWith(q) || nome.split(/[\s(]+/).some((p) => p.startsWith(q))) comeca.push(o);
    else if (nome.includes(q) || (o.busca && normalizarBusca(o.busca).includes(q))) contem.push(o);
  }
  return [...comeca, ...contem].slice(0, limite);
}
