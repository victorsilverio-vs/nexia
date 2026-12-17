"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  apagarBusinessPlan,
  duplicarBusinessPlan,
  mudarMarcaDagua,
  salvarBusinessPlan,
  sugerirTexto,
} from "@/app/(area)/empreendimentos/[id]/business-plan/acoes";
import {
  BLOCOS,
  BUCKET_BP,
  CORES_PADRAO,
  FONTES,
  LEITORES,
  coresDaImagem,
  faltando,
  type BusinessPlan,
  type ChaveTexto,
  type Fonte,
  type IdBloco,
  type Leitor,
  type Risco,
} from "@/lib/business-plan/conteudo";
import { numerosDoEstudo } from "@/lib/business-plan/numeros";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import { TIPOS_ESTUDO, type TipoEstudo } from "@/lib/viabilidade/estudos";
import e from "../viabilidade/viabilidade.module.css";
import b from "./editor-bp.module.css";

export type EstudoOpcao = { id: string; nome: string; tipo: TipoEstudo; dados: unknown };

type Props = {
  bpId: string;
  empreendimentoId: string;
  empreendimentoNome: string;
  inicial: BusinessPlan;
  estudoInicial: string | null;
  estudos: EstudoOpcao[];
  semMarcaDagua: boolean;
  podeEditar: boolean;
  ehAdmin: boolean;
  urls: { logo: string | null; referencia: string | null };
  /** Resumos dos estudos de mercado concluídos (com fonte, data e a ressalva de que a VS não valida). */
  mercado?: { nome: string; texto: string }[];
};

const TIPOS_IMAGEM = ["image/png", "image/jpeg", "image/webp"];
const TAMANHO_MAX = 5 * 1024 * 1024;
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Salvamento automático em fila, como no estudo de viabilidade. */
function useSalvar(bpId: string, bp: BusinessPlan, estudoId: string | null, ativo: boolean) {
  const [salvo, setSalvo] = useState({ bp, estudoId, em: null as string | null });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pendente = ativo && (bp !== salvo.bp || estudoId !== salvo.estudoId);
  const ultimo = useRef({ bp, estudoId });
  const fila = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    ultimo.current = { bp, estudoId };
    if (!ativo || (bp === salvo.bp && estudoId === salvo.estudoId)) return;
    const t = setTimeout(() => {
      fila.current = fila.current.then(async () => {
        if (ultimo.current.bp !== bp || ultimo.current.estudoId !== estudoId) return;
        setSalvando(true);
        const res = await salvarBusinessPlan(bpId, bp, estudoId).catch(() => ({
          ok: false as const,
          erro: "Sem conexão. Vamos tentar de novo na próxima alteração.",
        }));
        setSalvando(false);
        if (res.ok) {
          setSalvo({ bp, estudoId, em: res.salvoEm });
          setErro(null);
        } else setErro(res.erro);
      });
    }, 900);
    return () => clearTimeout(t);
  }, [bp, estudoId, bpId, ativo, salvo.bp, salvo.estudoId]);
  useEffect(() => {
    const aviso = (ev: BeforeUnloadEvent) => {
      if (pendente || salvando) ev.preventDefault();
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [pendente, salvando]);
  return { pendente, salvando, erro, salvoEm: salvo.em };
}

export function EditorBusinessPlan(props: Props) {
  const { bpId, empreendimentoId, empreendimentoNome, estudos, podeEditar, ehAdmin } = props;
  const router = useRouter();
  const [bp, setBp] = useState(props.inicial);
  const [estudoId, setEstudoId] = useState(props.estudoInicial);
  const [bloco, setBloco] = useState<IdBloco>("identidade");
  const [urls, setUrls] = useState(props.urls);
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const painel = useRef<HTMLElement>(null);
  const desab = !podeEditar;
  const sv = useSalvar(bpId, bp, estudoId, podeEditar);

  const estudo = estudos.find((x) => x.id === estudoId) ?? null;
  const numeros = useMemo(() => (estudo ? numerosDoEstudo(estudo.tipo, estudo.dados) : null), [estudo]);
  const falta = faltando(bp, Boolean(numeros && !numeros.bloqueado));
  const idx = BLOCOS.findIndex((x) => x.id === bloco);

  const mudar = (fn: (a: BusinessPlan) => BusinessPlan) => {
    if (!desab) setBp(fn);
  };
  const irPara = (id: IdBloco) => {
    setBloco(id);
    painel.current?.scrollIntoView({ block: "start" });
  };
  const acao = (fn: () => Promise<{ ok: boolean; erro?: string }>, depois?: () => void, confirmar?: string) => {
    if (confirmar && !window.confirm(confirmar)) return;
    setMsg(null);
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) setMsg(r.erro ?? "Não deu certo. Tente de novo.");
      else depois?.();
    });
  };

  const atual = BLOCOS[idx];
  const temTexto = "texto" in atual;

  return (
    <div className={e.raiz}>
      <Link href={`/empreendimentos/${empreendimentoId}`} className={e.botaoTexto} style={{ fontSize: 14 }}>
        ← {empreendimentoNome}
      </Link>
      <div className={e.topo}>
        <div>
          <div className={e.marca}>Business plan</div>
          <h1 className={e.titulo}>{bp.nome}</h1>
        </div>
        <div className={e.acoesTopo}>
          {podeEditar ? (
            sv.erro ? (
              <span className={e.salvoErro} role="status">
                {sv.erro}
              </span>
            ) : (
              <span className={e.salvo} role="status">
                {sv.pendente || sv.salvando ? "Salvando…" : sv.salvoEm ? `Salvo às ${hora(sv.salvoEm)}` : "Salvo"}
              </span>
            )
          ) : null}
          <Link
            className="botao botao-primario"
            href={`/empreendimentos/${empreendimentoId}/business-plan/${bpId}/documento`}
            aria-disabled={sv.pendente || sv.salvando}
            onClick={(ev) => {
              if (sv.pendente || sv.salvando) ev.preventDefault();
            }}
          >
            Ver documento e baixar PDF
          </Link>
          {podeEditar ? (
            <>
              <button
                type="button"
                className="botao"
                disabled={ocupado || sv.pendente || sv.salvando}
                onClick={() =>
                  acao(async () => {
                    const r = await duplicarBusinessPlan(bpId);
                    if (r.ok) router.push(`/empreendimentos/${r.empreendimentoId}/business-plan/${r.id}`);
                    return r;
                  })
                }
              >
                Duplicar
              </button>
              <button
                type="button"
                className="botao"
                disabled={ocupado}
                onClick={() =>
                  acao(
                    () => apagarBusinessPlan(bpId),
                    () => router.push(`/empreendimentos/${empreendimentoId}`),
                    "Apagar este business plan? Não dá para desfazer.",
                  )
                }
              >
                Apagar
              </button>
            </>
          ) : null}
        </div>
      </div>
      {msg ? (
        <p className={e.salvoErro} role="alert">
          {msg}
        </p>
      ) : null}
      {!podeEditar ? <div className={e.aviso}>Você acompanha este business plan. Quem edita é o membro e o Victor.</div> : null}
      {ehAdmin ? (
        <div className={b.admin}>
          <span>
            Marca d&apos;água no documento: <b>{props.semMarcaDagua ? "retirada" : "ativa"}</b>
          </span>
          <button
            type="button"
            className="botao"
            disabled={ocupado}
            onClick={() =>
              acao(
                () => mudarMarcaDagua(bpId, !props.semMarcaDagua),
                () => router.refresh(),
                props.semMarcaDagua
                  ? "Devolver a marca d'água a este business plan?"
                  : "Retirar a marca d'água? Use quando o business plan completo foi contratado.",
              )
            }
          >
            {props.semMarcaDagua ? "Devolver marca d'água" : "Retirar marca d'água"}
          </button>
        </div>
      ) : null}

      <div className={e.layout}>
        <nav className={e.etapas} aria-label="Blocos do business plan">
          {BLOCOS.map((x) => {
            const n = falta.filter((f) => f.bloco === x.id).length;
            return (
              <button
                key={x.id}
                type="button"
                className={e.etapa}
                aria-current={x.id === bloco ? "step" : undefined}
                onClick={() => irPara(x.id)}
              >
                <span className={n ? e.pontoAtencao : e.pontoOk}>{n ? "!" : "✓"}</span>
                <span>{x.titulo}</span>
              </button>
            );
          })}
        </nav>

        <main className={e.painel} ref={painel}>
          <h2>{atual.titulo}</h2>
          <p className={e.lead}>{atual.ajuda}</p>

          {bloco === "identidade" ? (
            <Identidade bp={bp} mudar={mudar} desab={desab} bpId={bpId} urls={urls} setUrls={setUrls} />
          ) : null}
          {bloco === "capa" ? (
            <Capa
              bp={bp}
              mudar={mudar}
              desab={desab}
              estudos={estudos}
              estudoId={estudoId}
              setEstudoId={desab ? () => {} : setEstudoId}
            />
          ) : null}
          {bloco === "viabilidade" ? (
            <Viabilidade
              estudos={estudos}
              estudoId={estudoId}
              setEstudoId={desab ? () => {} : setEstudoId}
              numeros={numeros}
              desab={desab}
            />
          ) : null}
          {temTexto ? (
            <BlocoTexto
              chave={atual.texto}
              bp={bp}
              mudar={mudar}
              desab={desab}
              bpId={bpId}
              estudoId={estudoId}
              mercado={atual.texto === "mercado" ? (props.mercado ?? []) : []}
            />
          ) : null}
          {bloco === "proposta" ? <Proposta bp={bp} mudar={mudar} desab={desab} /> : null}
          {bloco === "cronograma" ? <Cronograma bp={bp} mudar={mudar} desab={desab} /> : null}
          {bloco === "riscos" ? <Riscos bp={bp} mudar={mudar} desab={desab} /> : null}
          {bloco === "equipe" ? <Equipe bp={bp} mudar={mudar} desab={desab} /> : null}
          {bloco === "proximos" ? <Contato bp={bp} mudar={mudar} desab={desab} /> : null}

          <div className={e.navegacao}>
            <button type="button" className="botao" disabled={idx === 0} onClick={() => irPara(BLOCOS[idx - 1].id)}>
              ← Voltar
            </button>
            {idx < BLOCOS.length - 1 ? (
              <button type="button" className="botao botao-primario" onClick={() => irPara(BLOCOS[idx + 1].id)}>
                Continuar →
              </button>
            ) : (
              <Link
                className="botao botao-primario"
                href={`/empreendimentos/${empreendimentoId}/business-plan/${bpId}/documento`}
              >
                Ver documento →
              </Link>
            )}
          </div>
        </main>
      </div>

      <div className={b.faltam}>
        {falta.length ? (
          <>
            <b>
              {falta.length} {falta.length === 1 ? "item ainda em branco" : "itens ainda em branco"}.
            </b>{" "}
            O documento sai mesmo assim, com &quot;A CONFIRMAR&quot; no lugar:{" "}
            {falta.map((f, i) => (
              <span key={f.m}>
                {i ? " · " : ""}
                <button type="button" className={e.botaoTexto} onClick={() => irPara(f.bloco)}>
                  {f.m}
                </button>
              </span>
            ))}
          </>
        ) : (
          <b>Tudo preenchido. Confira o documento antes de enviar.</b>
        )}
      </div>
    </div>
  );
}

/* ---------------- blocos ---------------- */

type PB = { bp: BusinessPlan; mudar: (fn: (a: BusinessPlan) => BusinessPlan) => void; desab: boolean };

function CampoTexto({
  rotulo,
  valor,
  aoMudar,
  desab,
  max = 300,
  dica,
  tipo = "text",
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  desab: boolean;
  max?: number;
  dica?: string;
  tipo?: "text" | "email" | "tel" | "url";
}) {
  return (
    <label className={b.campo}>
      <span>{rotulo}</span>
      <input type={tipo} value={valor} maxLength={max} disabled={desab} onChange={(ev) => aoMudar(ev.target.value)} />
      {dica ? <small>{dica}</small> : null}
    </label>
  );
}

function AreaTexto({
  rotulo,
  valor,
  aoMudar,
  desab,
  max = 6000,
  linhas = 8,
  dica,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  desab: boolean;
  max?: number;
  linhas?: number;
  dica?: string;
}) {
  return (
    <label className={b.campo}>
      <span>{rotulo}</span>
      <textarea rows={linhas} value={valor} maxLength={max} disabled={desab} onChange={(ev) => aoMudar(ev.target.value)} />
      {dica ? <small>{dica}</small> : null}
    </label>
  );
}

function Identidade({
  bp,
  mudar,
  desab,
  bpId,
  urls,
  setUrls,
}: PB & {
  bpId: string;
  urls: { logo: string | null; referencia: string | null };
  setUrls: (
    fn: (u: { logo: string | null; referencia: string | null }) => { logo: string | null; referencia: string | null },
  ) => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<"logo" | "referencia" | null>(null);
  const id = bp.identidade;
  const setId = (p: Partial<BusinessPlan["identidade"]>) => mudar((a) => ({ ...a, identidade: { ...a.identidade, ...p } }));

  async function enviar(qual: "logo" | "referencia", arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    if (!TIPOS_IMAGEM.includes(arquivo.type)) return setErro("Envie uma imagem PNG, JPG ou WEBP.");
    if (arquivo.size > TAMANHO_MAX) return setErro("A imagem passa de 5 MB.");
    setEnviando(qual);
    const supabase = criarClienteNavegador();
    const ext = arquivo.type === "image/png" ? "png" : arquivo.type === "image/webp" ? "webp" : "jpg";
    const caminho = `${bpId}/${qual}-${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET_BP).upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) {
      setEnviando(null);
      return setErro("Não conseguimos enviar a imagem. Tente de novo.");
    }
    const antigo = id[qual];
    if (antigo) await supabase.storage.from(BUCKET_BP).remove([antigo]);
    const local = URL.createObjectURL(arquivo);
    setUrls((u) => ({ ...u, [qual]: local }));
    // A imagem de referência (ou a logo, se for a primeira) já sugere as cores.
    const cores = qual === "referencia" || !id.referencia ? await lerCores(local) : null;
    setId({ [qual]: caminho, ...(cores ? { cores } : {}) });
    setEnviando(null);
  }

  async function remover(qual: "logo" | "referencia") {
    const antigo = id[qual];
    if (!antigo || !window.confirm(qual === "logo" ? "Remover a logomarca?" : "Remover a imagem de referência?")) return;
    await criarClienteNavegador().storage.from(BUCKET_BP).remove([antigo]);
    setUrls((u) => ({ ...u, [qual]: null }));
    setId({ [qual]: null });
  }

  const arquivo = (qual: "logo" | "referencia", rotulo: string, dica: string) => (
    <div className={b.arquivo}>
      <span className={b.rotulo}>{rotulo}</span>
      {urls[qual] ? (
        // eslint-disable-next-line @next/next/no-img-element -- arquivo privado com link temporário
        <img src={urls[qual]!} alt={rotulo} className={b.previa} />
      ) : (
        <div className={b.semImagem}>Nenhuma imagem</div>
      )}
      {!desab ? (
        <div className={b.acoes}>
          <label className="botao">
            {enviando === qual ? "Enviando…" : urls[qual] ? "Trocar" : "Enviar imagem"}
            <input
              type="file"
              accept={TIPOS_IMAGEM.join(",")}
              hidden
              disabled={enviando != null}
              onChange={(ev) => {
                void enviar(qual, ev.target.files?.[0]);
                ev.target.value = "";
              }}
            />
          </label>
          {id[qual] ? (
            <button type="button" className="botao" onClick={() => void remover(qual)}>
              Remover
            </button>
          ) : null}
        </div>
      ) : null}
      <small>{dica}</small>
    </div>
  );

  return (
    <>
      <CampoTexto
        rotulo="Nome da sua empresa ou nome profissional"
        valor={id.empresa}
        aoMudar={(v) => setId({ empresa: v })}
        desab={desab}
        dica="Aparece na capa (quando não houver logomarca) e no rodapé."
      />
      <div className={b.duas}>
        {arquivo("logo", "Logomarca", "PNG com fundo transparente fica melhor. Até 5 MB.")}
        {arquivo(
          "referencia",
          "Imagem de referência das cores",
          "Um material seu (cartão, site, apresentação). Tiramos as cores dela automaticamente.",
        )}
      </div>
      {erro ? (
        <p className={e.salvoErro} role="alert">
          {erro}
        </p>
      ) : null}
      <div className={e.secao}>
        <h3>Cores</h3>
        <div className={b.cores}>
          {(
            [
              ["primaria", "Principal", "Capa, títulos e cabeçalho das tabelas"],
              ["secundaria", "Apoio", "Números das seções e subtítulos"],
              ["destaque", "Destaque", "Linhas e marcadores"],
            ] as const
          ).map(([k, rot, dica]) => (
            <label key={k} className={b.cor}>
              <input
                type="color"
                value={id.cores[k]}
                disabled={desab}
                onChange={(ev) => setId({ cores: { ...id.cores, [k]: ev.target.value.toUpperCase() } })}
              />
              <span>
                <b>{rot}</b>
                <small>{dica}</small>
              </span>
            </label>
          ))}
        </div>
        {!desab ? (
          <button type="button" className={e.botaoTexto} onClick={() => setId({ cores: { ...CORES_PADRAO } })}>
            Voltar às cores padrão
          </button>
        ) : null}
      </div>
      <div className={e.secao}>
        <h3>Fonte</h3>
        <div className={b.fontes} role="radiogroup" aria-label="Fonte do documento">
          {(Object.keys(FONTES) as Fonte[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={id.fonte === k}
              disabled={desab}
              className={b.fonte}
              style={{ fontFamily: FONTES[k].familia }}
              onClick={() => setId({ fonte: k })}
            >
              <b>Aa</b>
              <span>{FONTES[k].rotulo}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={b.amostra} style={{ background: id.cores.primaria, fontFamily: FONTES[id.fonte].familia }}>
        <span style={{ background: id.cores.destaque }} />
        <b>{id.empresa || "Sua empresa"}</b>
        <small style={{ color: id.cores.secundaria }}>■</small>
      </div>
    </>
  );
}

/** Lê a imagem num canvas pequeno e tira três cores. */
async function lerCores(url: string) {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const lado = 96;
    const esc = Math.min(1, lado / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * esc));
    c.height = Math.max(1, Math.round(img.height * esc));
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return coresDaImagem(ctx.getImageData(0, 0, c.width, c.height).data);
  } catch {
    return null;
  }
}

function SeletorEstudo({
  estudos,
  estudoId,
  setEstudoId,
  desab,
}: {
  estudos: EstudoOpcao[];
  estudoId: string | null;
  setEstudoId: (v: string | null) => void;
  desab: boolean;
}) {
  return (
    <label className={b.campo}>
      <span>Estudo de viabilidade usado nos números</span>
      <select value={estudoId ?? ""} disabled={desab} onChange={(ev) => setEstudoId(ev.target.value || null)}>
        <option value="">Nenhum (os números ficam como A CONFIRMAR)</option>
        {estudos.map((x) => (
          <option key={x.id} value={x.id}>
            {x.nome} · {TIPOS_ESTUDO[x.tipo].curto}
          </option>
        ))}
      </select>
    </label>
  );
}

function Capa({
  bp,
  mudar,
  desab,
  estudos,
  estudoId,
  setEstudoId,
}: PB & { estudos: EstudoOpcao[]; estudoId: string | null; setEstudoId: (v: string | null) => void }) {
  const setCapa = (p: Partial<BusinessPlan["capa"]>) => mudar((a) => ({ ...a, capa: { ...a.capa, ...p } }));
  return (
    <>
      <CampoTexto
        rotulo="Nome deste business plan (só para você)"
        valor={bp.nome}
        aoMudar={(v) => mudar((a) => ({ ...a, nome: v }))}
        desab={desab}
        max={200}
      />
      <label className={b.campo}>
        <span>Quem vai ler</span>
        <select value={bp.leitor} disabled={desab} onChange={(ev) => mudar((a) => ({ ...a, leitor: ev.target.value as Leitor }))}>
          {(Object.keys(LEITORES) as Leitor[]).map((k) => (
            <option key={k} value={k}>
              {LEITORES[k].rotulo}
            </option>
          ))}
        </select>
        <small>Esse leitor quer saber de: {LEITORES[bp.leitor].foco}.</small>
      </label>
      <CampoTexto
        rotulo="Subtítulo da capa"
        valor={bp.capa.subtitulo}
        aoMudar={(v) => setCapa({ subtitulo: v })}
        desab={desab}
        dica='Ex.: "Proposta de permuta física" ou "Captação para obra".'
      />
      <CampoTexto
        rotulo="Data"
        valor={bp.capa.data}
        aoMudar={(v) => setCapa({ data: v })}
        desab={desab}
        max={60}
        dica='Ex.: "Dezembro de 2026".'
      />
      <label className={b.marcar}>
        <input
          type="checkbox"
          checked={bp.capa.confidencial}
          disabled={desab}
          onChange={(ev) => setCapa({ confidencial: ev.target.checked })}
        />
        Marcar como confidencial
      </label>
      <SeletorEstudo estudos={estudos} estudoId={estudoId} setEstudoId={setEstudoId} desab={desab} />
    </>
  );
}

function Viabilidade({
  estudos,
  estudoId,
  setEstudoId,
  numeros,
  desab,
}: {
  estudos: EstudoOpcao[];
  estudoId: string | null;
  setEstudoId: (v: string | null) => void;
  numeros: ReturnType<typeof numerosDoEstudo> | null;
  desab: boolean;
}) {
  return (
    <>
      <SeletorEstudo estudos={estudos} estudoId={estudoId} setEstudoId={setEstudoId} desab={desab} />
      {!estudos.length ? (
        <p className={e.nota}>Este empreendimento ainda não tem estudo de viabilidade. Monte um na página do empreendimento.</p>
      ) : numeros?.bloqueado ? (
        <p className={b.alerta}>
          Este estudo ainda tem pendências: {numeros.veredito.t} Os números ficam como A CONFIRMAR até resolver.
        </p>
      ) : numeros ? (
        <div className={b.quadro}>
          {numeros.quadro.map(([a, v]) => (
            <div key={a}>
              <span>{a}</span>
              <b>{v}</b>
            </div>
          ))}
          <small>{numeros.nota} Com teste de estresse no documento.</small>
        </div>
      ) : null}
    </>
  );
}

function BlocoTexto({
  chave,
  bp,
  mudar,
  desab,
  bpId,
  estudoId,
  mercado,
}: PB & { chave: ChaveTexto; bpId: string; estudoId: string | null; mercado: { nome: string; texto: string }[] }) {
  const [sug, setSug] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pensando, iniciar] = useTransition();
  const setTexto = (v: string) => mudar((a) => ({ ...a, textos: { ...a.textos, [chave]: v } }));
  const valor = bp.textos[chave];
  return (
    <>
      <AreaTexto
        rotulo={chave === "viabilidade" ? "Seu comentário sobre os números (opcional)" : "Texto"}
        valor={valor}
        aoMudar={setTexto}
        desab={desab}
        linhas={chave === "viabilidade" ? 4 : 10}
        dica='Linha em branco separa parágrafos. Comece a linha com "- " para fazer lista.'
      />
      {!desab ? (
        <div className={b.ia}>
          <button
            type="button"
            className="botao"
            disabled={pensando}
            onClick={() =>
              iniciar(async () => {
                setErro(null);
                setSug(null);
                const r = await sugerirTexto(bpId, chave, bp, estudoId).catch(() => ({
                  ok: false as const,
                  erro: "Sem conexão. Tente de novo ou escreva à mão.",
                }));
                if (r.ok) setSug(r.texto);
                else setErro(r.erro);
              })
            }
          >
            {pensando ? "Escrevendo sugestão…" : valor.trim() ? "Pedir sugestão para melhorar" : "Pedir sugestão de texto"}
          </button>
          <small>A sugestão usa o que você já escreveu e os números do estudo. Nada muda até você escolher usar.</small>
          {mercado.map((m, i) => (
            <button
              key={i}
              type="button"
              className="botao"
              onClick={() => {
                setErro(null);
                setSug(m.texto);
              }}
            >
              Trazer do estudo de mercado concluído{mercado.length > 1 ? `: ${m.nome}` : ""}
            </button>
          ))}
        </div>
      ) : null}
      {erro ? (
        <p className={e.salvoErro} role="alert">
          {erro}
        </p>
      ) : null}
      {sug ? (
        <div className={b.sugestao} role="region" aria-label="Sugestão de texto">
          <p className={b.rotulo}>Sugestão (confira os fatos antes de usar)</p>
          <div className={b.sugestaoTexto}>{sug}</div>
          <div className={b.acoes}>
            <button
              type="button"
              className="botao botao-primario"
              onClick={() => {
                if (valor.trim() && !window.confirm("Trocar o texto atual pela sugestão?")) return;
                setTexto(sug);
                setSug(null);
              }}
            >
              Usar este texto
            </button>
            <button type="button" className="botao" onClick={() => setSug(null)}>
              Descartar
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Proposta({ bp, mudar, desab }: PB) {
  const set = (k: keyof BusinessPlan["proposta"]) => (v: string) => mudar((a) => ({ ...a, proposta: { ...a.proposta, [k]: v } }));
  const p = bp.proposta;
  return (
    <>
      <div className={b.duas}>
        <CampoTexto
          rotulo="Valor"
          valor={p.valor}
          aoMudar={set("valor")}
          desab={desab}
          dica='Ex.: "R$ 4,5 milhões" ou "12% do VGV em unidades".'
        />
        <CampoTexto
          rotulo="Instrumento"
          valor={p.instrumento}
          aoMudar={set("instrumento")}
          desab={desab}
          dica="SCP, SPE, permuta física ou financeira, dívida, cotas."
        />
        <CampoTexto rotulo="Prazo" valor={p.prazo} aoMudar={set("prazo")} desab={desab} />
        <CampoTexto
          rotulo="Retorno esperado"
          valor={p.retorno}
          aoMudar={set("retorno")}
          desab={desab}
          dica="Sempre como projeção, não promessa."
        />
      </div>
      <AreaTexto
        rotulo="Saída"
        valor={p.saida}
        aoMudar={set("saida")}
        desab={desab}
        max={1000}
        linhas={3}
        dica="Como e quando o leitor recebe o que é dele."
      />
      <AreaTexto
        rotulo="Governança e prestação de contas"
        valor={p.governanca}
        aoMudar={set("governanca")}
        desab={desab}
        max={1000}
        linhas={3}
      />
    </>
  );
}

function Lista<T>({
  itens,
  novo,
  rotuloNovo,
  desab,
  mudar,
  render,
}: {
  itens: T[];
  novo: T;
  rotuloNovo: string;
  desab: boolean;
  mudar: (l: T[]) => void;
  render: (x: T, set: (p: Partial<T>) => void, i: number) => React.ReactNode;
}) {
  return (
    <>
      {itens.map((x, i) => (
        <div key={i} className={b.item}>
          {render(x, (p) => mudar(itens.map((y, j) => (j === i ? { ...y, ...p } : y))), i)}
          {!desab ? (
            <div className={b.acoesItem}>
              {i > 0 ? (
                <button
                  type="button"
                  className={e.botaoTexto}
                  onClick={() => mudar(itens.map((y, j) => (j === i - 1 ? itens[i] : j === i ? itens[i - 1] : y)))}
                >
                  ↑ subir
                </button>
              ) : null}
              <button type="button" className={e.botaoTexto} onClick={() => mudar(itens.filter((_, j) => j !== i))}>
                Remover
              </button>
            </div>
          ) : null}
        </div>
      ))}
      {!desab && itens.length < 30 ? (
        <button type="button" className="botao" onClick={() => mudar([...itens, novo])}>
          + {rotuloNovo}
        </button>
      ) : null}
    </>
  );
}

function Cronograma({ bp, mudar, desab }: PB) {
  return (
    <Lista
      itens={bp.cronograma}
      novo={{ marco: "", previsao: "" }}
      rotuloNovo="marco"
      desab={desab}
      mudar={(l) => mudar((a) => ({ ...a, cronograma: l }))}
      render={(x, set, i) => (
        <div className={b.duas}>
          <CampoTexto
            rotulo={`Marco ${i + 1}`}
            valor={x.marco}
            aoMudar={(v) => set({ marco: v })}
            desab={desab}
            dica='Ex.: "Registro da incorporação".'
          />
          <CampoTexto
            rotulo="Previsão"
            valor={x.previsao}
            aoMudar={(v) => set({ previsao: v })}
            desab={desab}
            max={100}
            dica='Ex.: "6 meses após a aprovação".'
          />
        </div>
      )}
    />
  );
}

function Riscos({ bp, mudar, desab }: PB) {
  return (
    <Lista<Risco>
      itens={bp.riscos}
      novo={{ risco: "", impacto: "medio", probabilidade: "media", mitigacao: "" }}
      rotuloNovo="risco"
      desab={desab}
      mudar={(l) => mudar((a) => ({ ...a, riscos: l }))}
      render={(x, set) => (
        <>
          <CampoTexto rotulo="Risco" valor={x.risco} aoMudar={(v) => set({ risco: v })} desab={desab} />
          <div className={b.duas}>
            <label className={b.campo}>
              <span>Impacto</span>
              <select value={x.impacto} disabled={desab} onChange={(ev) => set({ impacto: ev.target.value as typeof x.impacto })}>
                <option value="baixo">Baixo</option>
                <option value="medio">Médio</option>
                <option value="alto">Alto</option>
              </select>
            </label>
            <label className={b.campo}>
              <span>Probabilidade</span>
              <select
                value={x.probabilidade}
                disabled={desab}
                onChange={(ev) => set({ probabilidade: ev.target.value as typeof x.probabilidade })}
              >
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
              </select>
            </label>
          </div>
          <AreaTexto
            rotulo="O que você faz a respeito"
            valor={x.mitigacao}
            aoMudar={(v) => set({ mitigacao: v })}
            desab={desab}
            max={1000}
            linhas={2}
          />
        </>
      )}
    />
  );
}

function Equipe({ bp, mudar, desab }: PB) {
  return (
    <Lista
      itens={bp.equipe}
      novo={{ nome: "", papel: "", trajetoria: "" }}
      rotuloNovo="pessoa ou empresa"
      desab={desab}
      mudar={(l) => mudar((a) => ({ ...a, equipe: l }))}
      render={(x, set) => (
        <>
          <div className={b.duas}>
            <CampoTexto rotulo="Nome" valor={x.nome} aoMudar={(v) => set({ nome: v })} desab={desab} max={120} />
            <CampoTexto
              rotulo="Papel no projeto"
              valor={x.papel}
              aoMudar={(v) => set({ papel: v })}
              desab={desab}
              max={120}
              dica='Ex.: "Incorporador", "Construtora", "Arquiteto".'
            />
          </div>
          <AreaTexto
            rotulo="Trajetória"
            valor={x.trajetoria}
            aoMudar={(v) => set({ trajetoria: v })}
            desab={desab}
            max={2000}
            linhas={4}
            dica="O que já realizou: obras, mas também equipes que liderou, vendas, negócios que tocou, formação."
          />
        </>
      )}
    />
  );
}

function Contato({ bp, mudar, desab }: PB) {
  const set = (k: keyof BusinessPlan["contato"]) => (v: string) => mudar((a) => ({ ...a, contato: { ...a.contato, [k]: v } }));
  const c = bp.contato;
  return (
    <div className={e.secao}>
      <h3>Contato no documento</h3>
      <div className={b.duas}>
        <CampoTexto rotulo="Nome" valor={c.nome} aoMudar={set("nome")} desab={desab} max={120} />
        <CampoTexto rotulo="E-mail" valor={c.email} aoMudar={set("email")} desab={desab} max={200} tipo="email" />
        <CampoTexto rotulo="Telefone" valor={c.telefone} aoMudar={set("telefone")} desab={desab} max={40} tipo="tel" />
        <CampoTexto rotulo="Site ou rede social" valor={c.site} aoMudar={set("site")} desab={desab} max={200} />
      </div>
      <AreaTexto
        rotulo="Ressalvas extras no aviso legal (opcional)"
        valor={bp.textos.avisoExtra}
        aoMudar={(v) => mudar((a) => ({ ...a, textos: { ...a.textos, avisoExtra: v } }))}
        desab={desab}
        max={1000}
        linhas={2}
        dica='Ex.: "Projeto ainda sem aprovação na prefeitura."'
      />
    </div>
  );
}
