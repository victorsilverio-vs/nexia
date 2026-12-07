/**
 * Biblioteca de modelos (contratos padrão etc.). Regras puras, testadas.
 * Só o admin publica; o membro vê o modelo a partir da etapa escolhida (quem garante é o RLS).
 */

import { tipoContrato } from "./tipos";

export const BUCKET_BIBLIOTECA = "biblioteca";
export const MAX_BYTES_MODELO = 20 * 1024 * 1024;

export const TIPOS_MODELO: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

export const AVISO_MODELO = "Modelo de referência. Adapte ao seu caso e revise com seu advogado antes de assinar.";

export type Modelo = {
  id: number;
  titulo: string;
  descricao: string | null;
  categoria: string;
  etapa_minima: number;
  arquivo: string;
  nome_arquivo: string;
  publicado: boolean;
  tipo: string | null;
  atualizado_em: string;
};

/** Problema com o arquivo escolhido, ou null se estiver tudo certo. */
export function problemaNoModelo(arquivo: { type: string; size: number }): string | null {
  if (!TIPOS_MODELO[arquivo.type]) return "Envie o modelo em PDF ou Word (.doc, .docx).";
  if (arquivo.size > MAX_BYTES_MODELO) return "O arquivo pode ter até 20 MB.";
  if (arquivo.size === 0) return "O arquivo está vazio.";
  return null;
}

/** Caminho do arquivo no Storage: "modelos/<id aleatório>.<extensão>". */
export function caminhoModelo(tipo: string, id: string): string {
  return `modelos/${id}.${TIPOS_MODELO[tipo] ?? "bin"}`;
}

/** O caminho veio do nosso formato (defesa contra caminho forjado no cliente)? */
export function caminhoValido(caminho: string): boolean {
  return /^modelos\/[0-9a-f-]{36}\.(pdf|doc|docx)$/i.test(caminho);
}

export type DadosModelo =
  | {
      ok: true;
      titulo: string;
      descricao: string | null;
      categoria: string;
      etapa_minima: number;
      publicado: boolean;
      tipo: string | null;
    }
  | { ok: false; erro: string };

/** Lê e confere os campos do formulário do modelo. */
export function lerModelo(c: {
  titulo: string;
  descricao: string;
  categoria: string;
  etapa: string;
  publicado: boolean;
  tipo?: string | null;
}): DadosModelo {
  const titulo = c.titulo.trim();
  if (titulo.length < 3 || titulo.length > 150) return { ok: false, erro: "Título entre 3 e 150 caracteres." };
  const descricao = c.descricao.trim();
  if (descricao.length > 1000) return { ok: false, erro: "Descrição com até 1.000 caracteres." };
  const categoria = c.categoria.trim() || "Contratos";
  if (categoria.length < 2 || categoria.length > 60) return { ok: false, erro: "Categoria entre 2 e 60 caracteres." };
  const etapa = Number(c.etapa);
  if (!Number.isInteger(etapa) || etapa < 1 || etapa > 7) return { ok: false, erro: "Escolha a etapa (1 a 7)." };
  const tipo = c.tipo ? tipoContrato(c.tipo)?.chave : null;
  if (c.tipo && !tipo) return { ok: false, erro: "Tipo de contrato inválido." };
  return {
    ok: true,
    titulo,
    descricao: descricao || null,
    categoria,
    etapa_minima: etapa,
    publicado: c.publicado,
    tipo: tipo ?? null,
  };
}

/** Nome do arquivo para salvar no computador de quem baixa ("Contrato de permuta.docx"). */
export function nomeParaBaixar(titulo: string, arquivo: string): string {
  const ext = arquivo.split(".").pop() ?? "pdf";
  const base =
    titulo
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || "modelo";
  return `${base}.${ext}`;
}

/** Agrupa os modelos por categoria, categorias e títulos em ordem alfabética. */
export function porCategoria<T extends { categoria: string; titulo: string }>(lista: T[]): [string, T[]][] {
  const grupos = new Map<string, T[]>();
  for (const m of [...lista].sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR")))
    grupos.set(m.categoria, [...(grupos.get(m.categoria) ?? []), m]);
  return [...grupos].sort(([a], [b]) => a.localeCompare(b, "pt-BR"));
}
