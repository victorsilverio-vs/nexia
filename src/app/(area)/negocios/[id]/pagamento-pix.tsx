"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apagarPix, confirmarPix, registrarPix } from "../acoes-pix";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import { TIPOS_PIX, exibirChave, type TipoPix } from "@/lib/pagamentos/pix";
import { dataBR, moeda } from "@/lib/negocios/regras";
import n from "../negocios.module.css";

export type DestinoPix = {
  destino: "vs" | "indicador";
  nome: string;
  devido: number;
  falta: number;
  titular: string | null;
  tipo: string | null;
  chave: string | null;
};

export type PixRegistrado = {
  id: string;
  destino: "vs" | "indicador";
  valor: number;
  pagoEm: string;
  confirmado: boolean;
  link: string | null;
  podeConfirmar: boolean;
  podeApagar: boolean;
};

const TIPOS = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const nomeSeguro = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.-]+/g, "-")
    .slice(-80);
const valorBR = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Destino({ d, negocioId, prestadorId, hoje }: { d: DestinoPix; negocioId: string; prestadorId: string; hoje: string }) {
  const [valor, setValor] = useState(d.falta > 0 ? valorBR(d.falta) : "");
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const router = useRouter();

  async function enviar(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    if (!TIPOS.includes(arquivo.type)) return setErro("Envie o comprovante em PDF ou imagem.");
    if (arquivo.size > 20 * 1024 * 1024) return setErro("O arquivo passa de 20 MB.");
    setEnviando(true);
    const caminho = `${prestadorId}/${negocioId}/pix-${crypto.randomUUID()}-${nomeSeguro(arquivo.name)}`;
    const { error } = await criarClienteNavegador()
      .storage.from("negocios")
      .upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) {
      setEnviando(false);
      return setErro("Não conseguimos enviar o comprovante. Tente de novo.");
    }
    const r = await registrarPix(negocioId, d.destino, valor, data, caminho);
    setEnviando(false);
    if (!r.ok) return setErro(r.erro);
    router.refresh();
  }

  return (
    <div className={n.pixDestino}>
      <h3>
        {d.nome}: {moeda(d.devido)}
      </h3>
      {d.chave ? (
        <p>
          <strong>{TIPOS_PIX[d.tipo as TipoPix] ?? "Chave"}:</strong> {exibirChave(d.tipo ?? "", d.chave)} · titular {d.titular}{" "}
          <button
            type="button"
            className="botao"
            onClick={() => {
              void navigator.clipboard?.writeText(d.chave!).then(() => setCopiado(true));
            }}
          >
            {copiado ? "Copiada" : "Copiar chave"}
          </button>
        </p>
      ) : (
        <p className={n.alerta}>
          {d.destino === "vs"
            ? "A chave Pix da VS ainda não foi cadastrada. A equipe NEXIA já foi avisada; aguarde para pagar."
            : "Quem indicou ainda não cadastrou a chave Pix. A equipe NEXIA avisa a pessoa; aguarde para pagar esta parte."}
        </p>
      )}
      {d.falta <= 0 ? (
        <p className={n.ok}>Parte paga.</p>
      ) : d.chave ? (
        <div className={n.pixForm}>
          <label className={n.campo}>
            Valor do Pix
            <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" />
          </label>
          <label className={n.campo}>
            Data do Pix
            <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} />
          </label>
          <label className="botao botao-primario" style={{ alignSelf: "flex-end" }}>
            {enviando ? "Enviando…" : "Anexar comprovante e registrar"}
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
        </div>
      ) : null}
      {erro ? (
        <p className={n.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </div>
  );
}

function ListaPix({ negocioId, pix, nomes }: { negocioId: string; pix: PixRegistrado[]; nomes: Record<string, string> }) {
  const [ocupado, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const router = useRouter();
  const agir = (fn: () => Promise<{ ok: boolean; erro?: string }>) =>
    iniciar(async () => {
      setErro(null);
      const r = await fn();
      if (!r.ok) setErro(r.erro ?? "Não deu certo.");
      else router.refresh();
    });
  if (!pix.length) return null;
  return (
    <>
      <h3>Pix registrados</h3>
      <ul className={n.pixLista}>
        {pix.map((p) => (
          <li key={p.id}>
            <span>
              {nomes[p.destino]} · {moeda(p.valor)} em {dataBR(p.pagoEm)} ·{" "}
              {p.confirmado ? <b className={n.ok}>recebimento confirmado</b> : "aguardando confirmação de quem recebeu"}
            </span>
            {p.link ? (
              <a href={p.link} target="_blank" rel="noreferrer noopener">
                Comprovante
              </a>
            ) : null}
            {p.podeConfirmar && !p.confirmado ? (
              <button
                type="button"
                className="botao"
                disabled={ocupado}
                onClick={() => agir(() => confirmarPix(negocioId, p.id))}
              >
                Confirmar que recebi
              </button>
            ) : null}
            {p.podeApagar && !p.confirmado ? (
              <button
                type="button"
                className="botao"
                disabled={ocupado}
                onClick={() => {
                  if (window.confirm("Apagar este Pix registrado?")) agir(() => apagarPix(negocioId, p.id));
                }}
              >
                Apagar
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {erro ? (
        <p className={n.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}

/** Pagamento da Taxa de Negócio por Pix direto: o prestador paga cada parte e anexa o comprovante. */
export function PainelPix(p: {
  negocioId: string;
  prestadorId: string;
  destinos: DestinoPix[];
  pix: PixRegistrado[];
  podePagar: boolean;
  hoje: string;
}) {
  const nomes = Object.fromEntries(p.destinos.map((d) => [d.destino, d.nome]));
  if (!nomes.vs) nomes.vs = "VS";
  if (!nomes.indicador) nomes.indicador = "Quem indicou";
  return (
    <section className={n.cartao}>
      <h2>Pagamento da Taxa de Negócio por Pix</h2>
      {p.podePagar ? (
        <p className={n.dica}>
          Pague cada parte por Pix, direto na chave indicada, por conta e ordem da VS. Depois anexe o comprovante de cada Pix:
          quem recebe confirma aqui. Se o cliente paga em parcelas, pague a taxa proporcional a cada parcela recebida e registre
          um Pix por vez.
        </p>
      ) : null}
      {p.podePagar
        ? p.destinos.map((d) => (
            <Destino key={d.destino} d={d} negocioId={p.negocioId} prestadorId={p.prestadorId} hoje={p.hoje} />
          ))
        : null}
      <ListaPix negocioId={p.negocioId} pix={p.pix} nomes={nomes} />
    </section>
  );
}
