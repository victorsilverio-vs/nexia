"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { BUCKET_BIBLIOTECA, TIPOS_MODELO, caminhoModelo, problemaNoModelo, type Modelo } from "@/lib/biblioteca/modelos";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import { apagarModelo, criarModelo, editarModelo, type ResultadoBiblioteca } from "./acoes";
import b from "./biblioteca.module.css";

type Campos = { titulo: string; descricao: string; categoria: string; etapa: string; publicado: boolean };

function CamposModelo({
  campos,
  mudar,
  categorias,
  prefixo,
}: {
  campos: Campos;
  mudar: (c: Partial<Campos>) => void;
  categorias: string[];
  prefixo: string;
}) {
  return (
    <>
      <label>
        Título
        <input value={campos.titulo} onChange={(e) => mudar({ titulo: e.target.value })} maxLength={150} required />
      </label>
      <label>
        Descrição (opcional)
        <textarea
          value={campos.descricao}
          onChange={(e) => mudar({ descricao: e.target.value })}
          maxLength={1000}
          rows={2}
          placeholder="Para que serve e quando usar."
        />
      </label>
      <div className={b.linhaCampos}>
        <label>
          Categoria
          <input
            value={campos.categoria}
            onChange={(e) => mudar({ categoria: e.target.value })}
            list={`${prefixo}-categorias`}
            maxLength={60}
          />
          <datalist id={`${prefixo}-categorias`}>
            {[...new Set(["Contratos", ...categorias])].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label>
          Membro vê a partir da etapa
          <select value={campos.etapa} onChange={(e) => mudar({ etapa: e.target.value })}>
            {ETAPAS.map((nome, i) => (
              <option key={nome} value={String(i + 1)}>
                {i + 1}. {nome}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={b.marcar}>
        <input type="checkbox" checked={campos.publicado} onChange={(e) => mudar({ publicado: e.target.checked })} />
        Publicado (os membros da etapa já veem)
      </label>
    </>
  );
}

function Mensagem({ r }: { r: ResultadoBiblioteca | null }) {
  if (!r) return null;
  return (
    <p role="status" style={{ color: r.ok ? "var(--sucesso)" : "var(--erro)", margin: 0 }}>
      {r.ok ? r.mensagem : r.erro}
    </p>
  );
}

const VAZIO: Campos = { titulo: "", descricao: "", categoria: "Contratos", etapa: "1", publicado: true };

/** Admin: envia um modelo novo (o arquivo vai direto do navegador para o Storage). */
export function NovoModelo({ categorias }: { categorias: string[] }) {
  const [aberto, setAberto] = useState(false);
  const [campos, setCampos] = useState<Campos>(VAZIO);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [resultado, setResultado] = useState<ResultadoBiblioteca | null>(null);
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();

  if (!aberto)
    return (
      <p>
        <button type="button" className="botao botao-primario" onClick={() => setAberto(true)}>
          Adicionar modelo
        </button>
      </p>
    );

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setResultado(null);
    if (!arquivo) return setResultado({ ok: false, erro: "Escolha o arquivo do modelo." });
    const problema = problemaNoModelo(arquivo);
    if (problema) return setResultado({ ok: false, erro: problema });
    setEnviando(true);
    const caminho = caminhoModelo(arquivo.type, crypto.randomUUID());
    const { error } = await criarClienteNavegador()
      .storage.from(BUCKET_BIBLIOTECA)
      .upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) {
      setEnviando(false);
      return setResultado({ ok: false, erro: "Não conseguimos enviar o arquivo. Tente de novo." });
    }
    const r = await criarModelo(caminho, arquivo.name, campos);
    setEnviando(false);
    setResultado(r);
    if (r.ok) {
      setCampos(VAZIO);
      setArquivo(null);
      setAberto(false);
      router.refresh();
    }
  }

  return (
    <form className={`cartao ${b.formulario}`} onSubmit={enviar} style={{ marginBottom: 24 }}>
      <h2 style={{ margin: 0 }}>Novo modelo</h2>
      <label>
        Arquivo (PDF ou Word, até 20 MB)
        <input
          type="file"
          accept={Object.keys(TIPOS_MODELO).join(",") + ",.doc,.docx,.pdf"}
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setArquivo(f);
            if (f && !campos.titulo) setCampos((c) => ({ ...c, titulo: f.name.replace(/\.[^.]+$/, "").slice(0, 150) }));
          }}
        />
      </label>
      <CamposModelo campos={campos} mudar={(c) => setCampos((x) => ({ ...x, ...c }))} categorias={categorias} prefixo="novo" />
      <Mensagem r={resultado} />
      <div className={b.acoes}>
        <button type="submit" className="botao botao-primario" disabled={enviando}>
          {enviando ? "Enviando…" : "Salvar modelo"}
        </button>
        <button type="button" className="botao" disabled={enviando} onClick={() => setAberto(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** Admin: edita, publica/tira e apaga um modelo. */
export function EditarModelo({ modelo, categorias }: { modelo: Modelo; categorias: string[] }) {
  const inicial: Campos = {
    titulo: modelo.titulo,
    descricao: modelo.descricao ?? "",
    categoria: modelo.categoria,
    etapa: String(modelo.etapa_minima),
    publicado: modelo.publicado,
  };
  const [aberto, setAberto] = useState(false);
  const [campos, setCampos] = useState<Campos>(inicial);
  const [resultado, setResultado] = useState<ResultadoBiblioteca | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();

  const executar = (acao: () => Promise<ResultadoBiblioteca>, fechar = false) =>
    iniciar(async () => {
      const r = await acao();
      setResultado(r);
      if (r.ok) {
        if (fechar) setAberto(false);
        router.refresh();
      }
    });

  return (
    <div style={{ marginTop: 12 }}>
      {aberto ? (
        <form
          className={b.formulario}
          onSubmit={(e) => {
            e.preventDefault();
            executar(() => editarModelo(modelo.id, campos), true);
          }}
        >
          <CamposModelo
            campos={campos}
            mudar={(c) => setCampos((x) => ({ ...x, ...c }))}
            categorias={categorias}
            prefixo={`m${modelo.id}`}
          />
          <div className={b.acoes}>
            <button type="submit" className="botao botao-primario" disabled={pendente}>
              Salvar
            </button>
            <button
              type="button"
              className="botao"
              disabled={pendente}
              onClick={() => {
                setCampos(inicial);
                setAberto(false);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className={b.acoes}>
          <button type="button" className="botao" disabled={pendente} onClick={() => setAberto(true)}>
            Editar
          </button>
          <button
            type="button"
            className="botao"
            disabled={pendente}
            onClick={() => executar(() => editarModelo(modelo.id, { ...inicial, publicado: !modelo.publicado }))}
          >
            {modelo.publicado ? "Tirar do ar" : "Publicar"}
          </button>
          <button
            type="button"
            className="botao"
            disabled={pendente}
            onClick={() => {
              if (window.confirm(`Apagar o modelo "${modelo.titulo}"? O arquivo também é apagado.`))
                executar(() => apagarModelo(modelo.id));
            }}
          >
            Apagar
          </button>
        </div>
      )}
      <Mensagem r={resultado} />
    </div>
  );
}
