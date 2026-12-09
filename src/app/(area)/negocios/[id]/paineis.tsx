"use client";

import { BuscaPessoa } from "@/components/busca-pessoa/busca-pessoa";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ROTULO_STATUS_NEGOCIO,
  dataBR,
  dividirTaxa,
  lerValor,
  moeda,
  passosOferecidos,
  type StatusNegocio,
} from "@/lib/negocios/regras";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import {
  ajustarNegocio,
  apagarNegocio,
  apagarRecebimento,
  atualizarAndamento,
  decidirComissao,
  registrarRecebimento,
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

const pctBR = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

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
  reuniaoEm: string;
  previsao: string;
  recorrente: boolean;
  /** Percentual da tabela para o serviço atual (nulo quando quem vê não pode saber). */
  percentualTabela: number | null;
  /** % da comissão que vai para quem indicou (50, 100 quando a VS é a prestadora, 0 sem indicador). */
  parteIndicadorPct: number;
  percentualProposto: number | null;
  motivoProposta: string;
  propostaStatus: "pendente" | "aceita" | "recusada" | null;
  propostaComentario: string;
  /** O cliente já pagou: o fechamento só muda pela equipe. */
  travado: boolean;
  vsPrestadora: boolean;
}) {
  const [estado, enviar, pendente] = useActionState<Resultado | null, FormData>(atualizarAndamento.bind(null, p.id), null);
  const [status, setStatus] = useState<StatusNegocio>(p.status);
  const [valor, setValor] = useState(valorBR(p.valor));
  const [diferenciada, setDiferenciada] = useState(p.percentualProposto !== null);
  const [proposto, setProposto] = useState(p.percentualProposto === null ? "" : String(p.percentualProposto).replace(".", ","));
  const erros = estado && !estado.ok ? (estado.erros ?? {}) : {};
  const erro = (c: string) => (erros[c] ? <span className={n.erro}>{erros[c]}</span> : null);

  const v = lerValor(valor);
  const pctProposto = Number(proposto.replace("%", "").replace(",", "."));
  const pct = diferenciada && proposto && Number.isFinite(pctProposto) ? pctProposto : p.percentualTabela;
  const previa = v !== null && pct !== null ? dividirTaxa(v, pct, p.parteIndicadorPct) : null;

  if (p.travado) {
    return (
      <section className={n.cartao}>
        <h2>Andamento</h2>
        <p>O cliente já pagou. Para corrigir valor, serviço ou forma de cobrança, fale com a equipe NEXIA.</p>
      </section>
    );
  }

  return (
    <form action={enviar} className={n.cartao}>
      <h2>Atualizar andamento</h2>
      <label className={n.campo}>
        Em que passo está?
        <select name="status" value={status} onChange={(e) => setStatus(e.target.value as StatusNegocio)}>
          {passosOferecidos(p.status).map((s) => (
            <option key={s} value={s}>
              {ROTULO_STATUS_NEGOCIO[s]}
            </option>
          ))}
        </select>
        <span className={n.dica}>A data de cada passo fica registrada no histórico, para você e para quem indicou.</span>
      </label>
      {status === "reuniao_marcada" ? (
        <label className={n.campo}>
          Data da reunião (opcional)
          <input type="date" name="reuniao_em" defaultValue={p.reuniaoEm} />
          {erro("reuniao_em")}
        </label>
      ) : null}
      <label className={n.campo}>
        Serviço
        <span className={n.dica}>
          {p.vsPrestadora
            ? "Estudo, projeto, business plan completo, VS Advisor…"
            : "Use o nome como está no seu acordo comercial: é por ele que a comissão é calculada."}
        </span>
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
          <p className={n.dica}>Informe o fechamento em até 3 dias úteis.</p>
          <label className={n.campo}>
            Valor total fechado com o cliente (R$)
            <input
              name="valor_fechado"
              inputMode="decimal"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="120.000,00"
              required
            />
            {erro("valor_fechado")}
          </label>
          <label className={n.campo}>
            Data do fechamento
            <input type="date" name="fechado_em" defaultValue={p.fechadoEm || p.hoje} max={p.hoje} required />
            {erro("fechado_em")}
          </label>
          <label className={n.campo}>
            Previsão de recebimento
            <span className={n.dica}>Quando o cliente paga a entrada (ou a primeira mensalidade).</span>
            <input type="date" name="previsao_recebimento" defaultValue={p.previsao} required />
            {erro("previsao_recebimento")}
          </label>
          <label className={n.marcar}>
            <input type="checkbox" name="recorrente" value="sim" defaultChecked={p.recorrente} />
            Serviço cobrado por mensalidade (ex.: advogado, contador). A comissão é paga sobre cada mensalidade.
          </label>
          {previa ? (
            <div className={n.previa} aria-live="polite">
              <strong>
                Comissão: {pctBR(pct!)} = {moeda(previa.taxa)}
              </strong>
              <span>
                {p.vsPrestadora
                  ? `A VS paga ${moeda(previa.parteIndicador)} a quem indicou.`
                  : previa.parteIndicador > 0
                    ? `${moeda(previa.parteIndicador)} para quem indicou e ${moeda(previa.parteVS)} para a VS.`
                    : `${moeda(previa.parteVS)} para a VS.`}
              </span>
              <span>
                Paga por Pix em até 3 dias úteis depois que o cliente pagar
                {p.vsPrestadora ? "" : " a entrada (a comissão inteira, sobre o valor total)"}.
              </span>
            </div>
          ) : null}
          {p.vsPrestadora ? null : (
            <>
              <label className={n.marcar}>
                <input
                  type="checkbox"
                  name="diferenciada"
                  value="sim"
                  checked={diferenciada}
                  onChange={(e) => setDiferenciada(e.target.checked)}
                />
                Negociação diferenciada: pedir outra comissão ao Victor
              </label>
              {diferenciada ? (
                <>
                  <label className={n.campo}>
                    Comissão que você propõe (%)
                    <input
                      name="percentual_proposto"
                      inputMode="decimal"
                      value={proposto}
                      onChange={(e) => setProposto(e.target.value)}
                      placeholder="8"
                      required
                    />
                    {erro("percentual_proposto")}
                  </label>
                  <label className={n.campo}>
                    Motivo
                    <textarea name="motivo_proposta" rows={2} maxLength={1000} defaultValue={p.motivoProposta} required />
                    {erro("motivo_proposta")}
                  </label>
                  <p className={n.dica}>
                    O pedido vai para o Victor. Enquanto ele não decide, a comissão fica em análise e o Pix não é liberado.
                  </p>
                </>
              ) : null}
              {p.propostaStatus ? (
                <p className={p.propostaStatus === "recusada" ? n.erro : n.dica}>
                  {p.propostaStatus === "pendente"
                    ? `Pedido de ${pctBR(p.percentualProposto ?? 0)} em análise pelo Victor.`
                    : p.propostaStatus === "aceita"
                      ? `O Victor aceitou ${pctBR(p.percentualProposto ?? 0)}.`
                      : "O Victor manteve a comissão da tabela."}
                  {p.propostaComentario ? ` “${p.propostaComentario}”` : ""}
                </p>
              ) : null}
            </>
          )}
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
          {pendente ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </form>
  );
}

/** Pagamentos do cliente: o prestador registra cada um; o primeiro dispara o prazo da comissão. */
export function Recebimentos(p: {
  id: string;
  lista: { id: string; valor: number; recebidoEm: string }[];
  podeRegistrar: boolean;
  podeApagar: boolean;
  recorrente: boolean;
  previsao: string | null;
  hoje: string;
}) {
  const [estado, enviar, pendente] = useActionState<Resultado | null, FormData>(registrarRecebimento.bind(null, p.id), null);
  const [erroApagar, setErroApagar] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const router = useRouter();
  const erros = estado && !estado.ok ? (estado.erros ?? {}) : {};
  return (
    <section className={n.cartao}>
      <h2>Pagamentos do cliente</h2>
      {p.lista.length ? (
        <ul className={n.pixLista}>
          {p.lista.map((r) => (
            <li key={r.id}>
              <span>
                {moeda(r.valor)} em {dataBR(r.recebidoEm)}
              </span>
              {p.podeApagar ? (
                <button
                  type="button"
                  className={n.linkBotao}
                  disabled={ocupado}
                  onClick={() => {
                    if (!confirm("Apagar este recebimento?")) return;
                    iniciar(async () => {
                      const r2 = await apagarRecebimento(p.id, r.id);
                      if (r2.ok) router.refresh();
                      else setErroApagar(r2.erro);
                    });
                  }}
                >
                  Apagar
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p>
          O cliente ainda não pagou.
          {p.previsao ? ` Previsão: ${dataBR(p.previsao)}.` : ""}
        </p>
      )}
      {p.podeRegistrar ? (
        <form action={enviar} className={n.pixForm}>
          <label className={n.campo}>
            {p.recorrente ? "Mensalidade recebida (R$)" : "Valor recebido (R$)"}
            <input name="valor" inputMode="decimal" placeholder="30.000,00" required />
            {erros.valor ? <span className={n.erro}>{erros.valor}</span> : null}
          </label>
          <label className={n.campo}>
            Data
            <input type="date" name="recebido_em" defaultValue={p.hoje} max={p.hoje} required />
            {erros.recebido_em ? <span className={n.erro}>{erros.recebido_em}</span> : null}
          </label>
          <div className={n.linhaBotoes}>
            <button type="submit" className="botao" disabled={pendente}>
              {pendente ? "Registrando…" : "O cliente pagou"}
            </button>
          </div>
        </form>
      ) : null}
      <Mensagem estado={estado} ok="Pagamento registrado. Agora a comissão pode ser paga por Pix." />
      {erroApagar ? (
        <p className={n.erro} role="alert">
          {erroApagar}
        </p>
      ) : null}
    </section>
  );
}

/** Admin: decide o pedido de comissão diferenciada. */
export function DecisaoComissao(p: { id: string; percentualTabela: number | null; proposto: number; motivo: string }) {
  const [comentario, setComentario] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const router = useRouter();
  const decidir = (aceitar: boolean) =>
    iniciar(async () => {
      const r = await decidirComissao(p.id, aceitar, comentario);
      if (r.ok) router.refresh();
      else setErro(r.erro);
    });
  return (
    <section className={`${n.cartao} ${n.destaque}`}>
      <h2>Comissão diferenciada: sua decisão</h2>
      <p>
        O prestador pede <strong>{pctBR(p.proposto)}</strong>
        {p.percentualTabela !== null ? ` em vez de ${pctBR(p.percentualTabela)}` : ""}. Motivo: “{p.motivo}”
      </p>
      <label className={n.campo}>
        Comentário (o prestador vê)
        <textarea rows={2} maxLength={1000} value={comentario} onChange={(e) => setComentario(e.target.value)} />
      </label>
      <div className={n.linhaBotoes}>
        <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => decidir(true)}>
          Aceitar {pctBR(p.proposto)}
        </button>
        <button type="button" className="botao" disabled={ocupado} onClick={() => decidir(false)}>
          Manter a tabela
        </button>
      </div>
      {erro ? (
        <p className={n.erro} role="alert">
          {erro}
        </p>
      ) : null}
    </section>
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
