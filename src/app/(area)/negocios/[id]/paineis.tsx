"use client";

import { BuscaPessoa } from "@/components/busca-pessoa/busca-pessoa";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ROTULO_STATUS_NEGOCIO, STATUS_NEGOCIO, type StatusNegocio } from "@/lib/negocios/regras";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import {
  ajustarNegocio,
  apagarNegocio,
  atualizarAndamento,
  conferirNegocio,
  registrarComprovante,
  type Resultado,
} from "../acoes";
import n from "../negocios.module.css";

const valorBR = (v: number | null) =>
  v === null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Mensagem({ estado, ok }: { estado: Resultado | null; ok: string }) {
  if (!estado) return null;
  return estado.ok ? (
    <p role="status">{ok}</p>
  ) : (
    <p className={n.erro} role="alert">
      {estado.erro}
    </p>
  );
}

export function FormularioAndamento(p: {
  id: string;
  status: StatusNegocio;
  servico: string;
  descricao: string;
  motivoPerda: string;
  valor: number | null;
  fechadoEm: string;
  hoje: string;
  sugestoes: string[];
}) {
  const [estado, enviar, pendente] = useActionState<Resultado | null, FormData>(atualizarAndamento.bind(null, p.id), null);
  const [status, setStatus] = useState<StatusNegocio>(p.status);
  const erros = estado && !estado.ok ? (estado.erros ?? {}) : {};
  const erro = (c: string) => (erros[c] ? <span className={n.erro}>{erros[c]}</span> : null);

  return (
    <form action={enviar} className={n.cartao}>
      <h2>Andamento</h2>
      <label className={n.campo}>
        Situação
        <select name="status" value={status} onChange={(e) => setStatus(e.target.value as StatusNegocio)}>
          {STATUS_NEGOCIO.map((s) => (
            <option key={s} value={s}>
              {ROTULO_STATUS_NEGOCIO[s]}
            </option>
          ))}
        </select>
      </label>
      <label className={n.campo}>
        Serviço
        <span className={n.dica}>Use o nome como está no seu acordo comercial: é por ele que a taxa é calculada.</span>
        <input
          name="servico"
          defaultValue={p.servico}
          maxLength={200}
          required
          list={p.sugestoes.length ? `matriz-${p.id}` : undefined}
        />
        {p.sugestoes.length ? (
          <datalist id={`matriz-${p.id}`}>
            {p.sugestoes.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        ) : null}
        {erro("servico")}
      </label>
      {status === "fechado" ? (
        <>
          <label className={n.campo}>
            Valor total fechado com o cliente (R$)
            <input name="valor_fechado" inputMode="decimal" defaultValue={valorBR(p.valor)} placeholder="120.000,00" required />
            {erro("valor_fechado")}
          </label>
          <label className={n.campo}>
            Data do fechamento
            <input type="date" name="fechado_em" defaultValue={p.fechadoEm || p.hoje} max={p.hoje} required />
            {erro("fechado_em")}
          </label>
        </>
      ) : null}
      {status === "perdido" ? (
        <label className={n.campo}>
          Por que não fechou?
          <textarea name="motivo_perda" rows={2} maxLength={1000} defaultValue={p.motivoPerda} required />
          {erro("motivo_perda")}
        </label>
      ) : null}
      <label className={n.campo}>
        Observações
        <textarea name="descricao" rows={3} maxLength={2000} defaultValue={p.descricao} />
      </label>
      <Mensagem estado={estado} ok="Andamento salvo." />
      <div className={n.linhaBotoes}>
        <button type="submit" className="botao botao-primario" disabled={pendente}>
          {pendente ? "Salvando…" : "Salvar andamento"}
        </button>
      </div>
    </form>
  );
}

const TIPOS = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];
const nomeSeguro = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.-]+/g, "-")
    .slice(-80);

export function Comprovante(p: { id: string; prestadorId: string; link: string | null; podeEnviar: boolean }) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();

  async function enviar(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    if (!TIPOS.includes(arquivo.type)) return setErro("Envie PDF, imagem, Word ou Excel.");
    if (arquivo.size > 20 * 1024 * 1024) return setErro("O arquivo passa de 20 MB.");
    setEnviando(true);
    const caminho = `${p.prestadorId}/${p.id}/${crypto.randomUUID()}-${nomeSeguro(arquivo.name)}`;
    const { error } = await criarClienteNavegador()
      .storage.from("negocios")
      .upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) {
      setEnviando(false);
      return setErro("Não conseguimos enviar o arquivo. Tente de novo.");
    }
    const r = await registrarComprovante(p.id, caminho);
    setEnviando(false);
    if (!r.ok) return setErro(r.erro);
    router.refresh();
  }

  return (
    <section className={n.cartao}>
      <h2>Comprovante</h2>
      <p className={n.dica}>Contrato, proposta aceita ou nota fiscal. Só você e a equipe NEXIA veem.</p>
      {p.link ? (
        <p>
          <a href={p.link} target="_blank" rel="noreferrer noopener">
            Abrir o comprovante
          </a>
        </p>
      ) : (
        <p>Nenhum comprovante anexado.</p>
      )}
      {p.podeEnviar ? (
        <label className="botao" style={{ alignSelf: "flex-start" }}>
          {enviando ? "Enviando…" : p.link ? "Trocar arquivo" : "Anexar arquivo"}
          <input
            type="file"
            className="visualmente-oculto"
            accept={TIPOS.join(",")}
            disabled={enviando}
            onChange={(e) => {
              void enviar(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      ) : null}
      {erro ? (
        <p className={n.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </section>
  );
}

export function PainelEquipe(p: {
  id: string;
  pessoas: { id: string; nome: string }[];
  indicadorId: string;
  indicadoEm: string;
  percentualManual: number | null;
  fechado: boolean;
  conferido: boolean;
  semIndicadorLigado: boolean;
  hoje: string;
}) {
  const [estado, enviar, pendente] = useActionState<Resultado | null, FormData>(ajustarNegocio.bind(null, p.id), null);
  const [outro, setOutro] = useState<Resultado | null>(null);
  const [ocupado, iniciar] = useTransition();
  const router = useRouter();

  const executar = (fn: () => Promise<Resultado>, depois?: () => void) =>
    iniciar(async () => {
      const r = await fn();
      setOutro(r);
      if (r.ok) (depois ?? router.refresh)();
    });

  return (
    <section className={n.cartao}>
      <h2>Equipe</h2>
      {p.semIndicadorLigado ? (
        <p className={n.erro}>
          O prestador informou quem indicou, mas a pessoa ainda não foi ligada. Escolha abaixo antes de conferir.
        </p>
      ) : null}
      <form action={enviar} className={n.cartao} style={{ margin: 0, padding: 0, border: "none" }}>
        <label className={n.campo}>
          Quem indicou
          <span className={n.dica}>Em branco: Equipe NEXIA (VS).</span>
          <BuscaPessoa
            name="indicador"
            opcoes={p.pessoas}
            modo="id"
            idInicial={p.indicadorId ?? ""}
            placeholder="Equipe NEXIA (VS)"
          />
        </label>
        <label className={n.campo}>
          Data da indicação
          <input type="date" name="indicado_em" defaultValue={p.indicadoEm} max={p.hoje} required />
        </label>
        <label className={n.campo}>
          Percentual combinado (opcional)
          <span className={n.dica}>Deixe vazio para usar a Matriz Comercial vigente na data da indicação (ou 5%).</span>
          <input
            name="percentual_manual"
            inputMode="decimal"
            defaultValue={p.percentualManual === null ? "" : String(p.percentualManual).replace(".", ",")}
          />
        </label>
        <Mensagem estado={estado} ok="Ajustes salvos." />
        <div className={n.linhaBotoes}>
          <button type="submit" className="botao" disabled={pendente || p.conferido}>
            Salvar ajustes
          </button>
        </div>
      </form>
      {p.conferido ? <p className={n.dica}>Conferido: para ajustar, desfaça a conferência.</p> : null}
      <div className={n.linhaBotoes}>
        {p.fechado ? (
          <button
            type="button"
            className="botao botao-primario"
            disabled={ocupado}
            onClick={() => executar(() => conferirNegocio(p.id, !p.conferido))}
          >
            {p.conferido ? "Desfazer conferência" : "Conferir fechamento"}
          </button>
        ) : null}
        <button
          type="button"
          className="botao"
          disabled={ocupado}
          onClick={() => {
            if (confirm("Apagar este registro? Use só para registros feitos por engano.")) {
              executar(
                () => apagarNegocio(p.id),
                () => router.push("/negocios"),
              );
            }
          }}
        >
          Apagar registro
        </button>
      </div>
      {outro && !outro.ok ? (
        <p className={n.erro} role="alert">
          {outro.erro}
        </p>
      ) : null}
    </section>
  );
}
