"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CampoAnexos } from "@/components/dossie/anexos";
import { Campo } from "@/components/dossie/campo";
import estilos from "@/components/dossie/dossie.module.css";
import {
  SECOES,
  TIPOS_CONSENTIMENTO,
  type SecaoLista,
  type SecaoSimples,
  type TipoConsentimento,
  type Valores,
} from "@/lib/dossie/perguntas";
import { dossieVazio, pendencias, progresso, visivel, type ItemLista, type Respostas } from "@/lib/dossie/validacao";
import { enviarDossie, registrarConsentimento, salvarSecao, type ResultadoAcao } from "./acoes";

type EstadoSalvamento = "ocioso" | "salvando" | "salvo" | "erro";

type Props = {
  membroId: string;
  respostasIniciais: Respostas;
  consentimentosIniciais: MapaConsentimentos;
  secaoInicial?: string;
  devolvido: boolean;
  /** Admin editando o dossiê de um membro na reunião (salva por outra ação, sem a etapa de envio). */
  modoAdmin?: { nomeMembro: string; salvar: (secaoId: string, valores: unknown) => Promise<ResultadoAcao> };
};

const ESPERA_SALVAR_MS = 900;
const ESPERA_NOVA_TENTATIVA_MS = 5000;

export function AssistenteDossie({
  membroId,
  respostasIniciais,
  consentimentosIniciais,
  secaoInicial,
  devolvido,
  modoAdmin,
}: Props) {
  const router = useRouter();
  const [respostas, setRespostas] = useState<Respostas>(respostasIniciais);
  const [passo, setPasso] = useState(() =>
    Math.max(
      0,
      SECOES.findIndex((s) => s.id === secaoInicial),
    ),
  );
  // Boas-vindas só para quem ainda não começou (e não chegou por um link direto para uma etapa).
  const [mostrarBoasVindas, setMostrarBoasVindas] = useState(() => !modoAdmin && !secaoInicial && dossieVazio(respostasIniciais));
  const [salvamento, setSalvamento] = useState<EstadoSalvamento>("ocioso");
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);

  const respostasRef = useRef(respostas);
  const sujas = useRef(new Set<string>());
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const salvandoAgora = useRef<Promise<void> | null>(null);
  // Referência estável para a nova tentativa agendada chamar a versão atual da função.
  const salvarRef = useRef<() => Promise<void>>(async () => {});
  const salvarSecaoRef = useRef(modoAdmin?.salvar ?? salvarSecao);

  const salvarPendentes = useCallback(async () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
    if (salvandoAgora.current) await salvandoAgora.current;
    if (!sujas.current.size) return;

    const tarefa = (async () => {
      setSalvamento("salvando");
      for (const secaoId of Array.from(sujas.current)) {
        sujas.current.delete(secaoId);
        const resultado = await salvarSecaoRef.current(secaoId, respostasRef.current[secaoId]).catch(() => ({
          ok: false as const,
          erro: "Sem conexão. Tentaremos de novo.",
        }));
        if (!resultado.ok) {
          sujas.current.add(secaoId);
          setSalvamento("erro");
          setErroSalvar(resultado.erro);
          temporizador.current = setTimeout(() => void salvarRef.current(), ESPERA_NOVA_TENTATIVA_MS);
          return;
        }
      }
      setErroSalvar(null);
      setSalvamento(sujas.current.size ? "salvando" : "salvo");
    })();
    salvandoAgora.current = tarefa;
    await tarefa;
    salvandoAgora.current = null;
  }, []);

  useEffect(() => {
    salvarRef.current = salvarPendentes;
  }, [salvarPendentes]);

  const alterarSecao = useCallback(
    (secaoId: string, novoValor: unknown) => {
      setRespostas((anterior) => {
        const proximo = { ...anterior, [secaoId]: novoValor };
        respostasRef.current = proximo;
        return proximo;
      });
      sujas.current.add(secaoId);
      setSalvamento("salvando");
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => void salvarPendentes(), ESPERA_SALVAR_MS);
    },
    [salvarPendentes],
  );

  // Avisa antes de fechar a aba com alterações ainda não salvas.
  useEffect(() => {
    const aviso = (e: BeforeUnloadEvent) => {
      if (sujas.current.size) e.preventDefault();
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, []);

  function irPara(indice: number) {
    void salvarPendentes();
    setPasso(indice);
    const url = new URL(window.location.href);
    url.searchParams.set("secao", SECOES[indice].id);
    window.history.replaceState(null, "", url);
    window.scrollTo({ top: 0 });
  }

  const secao = SECOES[passo];
  const percentual = progresso(respostas);

  if (mostrarBoasVindas) {
    return <BoasVindas aoComecar={() => setMostrarBoasVindas(false)} />;
  }

  return (
    <div className={estilos.assistente}>
      {modoAdmin ? (
        <p className={estilos.aviso} role="status">
          Você está editando o dossiê de {modoAdmin.nomeMembro}. Tudo é salvo automaticamente e fica registrado que foi a NEXIA
          que editou.
        </p>
      ) : devolvido ? (
        <p className={estilos.aviso} role="status">
          A equipe devolveu seu dossiê para ajustes. Revise e envie de novo.
        </p>
      ) : null}

      <div className={estilos.topo}>
        <div className={estilos.progresso} aria-label={`Dossiê ${percentual}% preenchido`}>
          <div className={estilos.barra} style={{ width: `${percentual}%` }} />
        </div>
        <div className={estilos.linhaStatus}>
          <span>
            Etapa {passo + 1} de {SECOES.length} · {percentual}% preenchido
          </span>
          <span className={estilos.statusSalvo} aria-live="polite">
            {salvamento === "salvando" ? "Salvando…" : salvamento === "salvo" ? "Salvo" : salvamento === "erro" ? erroSalvar : ""}
          </span>
        </div>
        <nav aria-label="Etapas do dossiê" className={estilos.etapas}>
          {SECOES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-current={i === passo ? "step" : undefined}
              className={i === passo ? estilos.etapaAtual : undefined}
              onClick={() => irPara(i)}
            >
              {i + 1}. {s.titulo}
            </button>
          ))}
        </nav>
      </div>

      <section className={estilos.secao}>
        <h1>{secao.titulo}</h1>
        <p className={estilos.descricao}>{secao.descricao}</p>

        {secao.tipo === "simples" ? (
          <SecaoSimplesForm
            secao={secao}
            valores={(respostas[secao.id] as Valores) ?? {}}
            aoMudar={(v) => alterarSecao(secao.id, v)}
          />
        ) : secao.tipo === "lista" ? (
          <SecaoListaForm
            secao={secao}
            membroId={membroId}
            itens={(respostas[secao.id] as ItemLista[]) ?? []}
            aoMudar={(v) => alterarSecao(secao.id, v)}
          />
        ) : modoAdmin ? (
          <p className={estilos.descricao}>
            Os consentimentos e o envio são do próprio membro. Veja as autorizações dele na ficha.
          </p>
        ) : (
          <EtapaEnvio
            respostas={respostas}
            consentimentosIniciais={consentimentosIniciais}
            irPara={(id) => irPara(SECOES.findIndex((s) => s.id === id))}
            antesDeEnviar={salvarPendentes}
            aoEnviar={() => router.refresh()}
          />
        )}
      </section>

      <div className={estilos.navegacao}>
        <button type="button" className="botao" disabled={passo === 0} onClick={() => irPara(passo - 1)}>
          Voltar
        </button>
        {passo < SECOES.length - 1 ? (
          <button type="button" className="botao botao-primario" onClick={() => irPara(passo + 1)}>
            Continuar
          </button>
        ) : null}
      </div>
    </div>
  );
}

function BoasVindas({ aoComecar }: { aoComecar: () => void }) {
  return (
    <section className={`cartao ${estilos.boasVindas}`}>
      {/* Futuro: vídeo de boas-vindas do Victor aqui. */}
      <h1>Olá, tudo bem?</h1>
      <p>Aqui a gente quer conhecer você: quem você é, onde está hoje, aonde quer chegar e o que você tem em mãos.</p>
      <p>
        É um questionário bem detalhado, e é a partir dele que montamos o seu plano de ação. Por isso,{" "}
        <strong>comece quando tiver mais ou menos meia hora para responder com calma.</strong>
      </p>
      <p>Suas respostas ficam salvas automaticamente. Se precisar parar, é só voltar depois e continuar de onde parou.</p>
      <button type="button" className="botao botao-primario" onClick={aoComecar}>
        Começar
      </button>
    </section>
  );
}

function SecaoSimplesForm({ secao, valores, aoMudar }: { secao: SecaoSimples; valores: Valores; aoMudar: (v: Valores) => void }) {
  return (
    <div className={estilos.perguntas}>
      {secao.perguntas
        .filter((p) => visivel(p, valores))
        .map((p) => (
          <Campo
            key={p.id}
            pergunta={p}
            valor={valores[p.id]}
            prefixoId={secao.id}
            valores={valores}
            aoMudar={(v) => aoMudar({ ...valores, [p.id]: v })}
          />
        ))}
    </div>
  );
}

function SecaoListaForm({
  secao,
  itens,
  membroId,
  aoMudar,
}: {
  secao: SecaoLista;
  itens: ItemLista[];
  membroId: string;
  aoMudar: (v: ItemLista[]) => void;
}) {
  const atualizar = (indice: number, item: ItemLista) => aoMudar(itens.map((it, i) => (i === indice ? item : it)));

  return (
    <div className={estilos.perguntas}>
      {itens.map((item, indice) => (
        <article key={item.id} className={estilos.item}>
          <header className={estilos.cabecalhoItem}>
            <h2>
              {secao.rotuloItem} {indice + 1}
              {typeof item.nome === "string" && item.nome ? ` · ${item.nome}` : ""}
            </h2>
            <button
              type="button"
              className={estilos.linkBotao}
              onClick={() => {
                if (window.confirm(`Remover ${secao.rotuloItem.toLowerCase()} ${indice + 1}?`)) {
                  aoMudar(itens.filter((_, i) => i !== indice));
                }
              }}
            >
              Remover
            </button>
          </header>
          {secao.perguntas
            .filter((p) => visivel(p, item))
            .map((p) =>
              p.tipo === "anexos" ? (
                <CampoAnexos
                  key={p.id}
                  pergunta={p}
                  valor={item[p.id]}
                  membroId={membroId}
                  pasta={item.id}
                  prefixoId={item.id}
                  aoMudar={(v) => atualizar(indice, { ...item, [p.id]: v })}
                />
              ) : (
                <Campo
                  key={p.id}
                  pergunta={p}
                  valor={item[p.id]}
                  prefixoId={item.id}
                  valores={item}
                  aoMudar={(v) => atualizar(indice, { ...item, [p.id]: v })}
                />
              ),
            )}
        </article>
      ))}

      {itens.length ? (
        <p className={estilos.ajudaLista}>
          Tudo o que você preenche é salvo automaticamente. Terminou? Clique em <strong>Continuar</strong>.
          {itens.length < secao.maxItens ? ` Tem mais algum ${secao.rotuloItem.toLowerCase()}? Cadastre abaixo.` : ""}
        </p>
      ) : null}
      {itens.length < secao.maxItens ? (
        <button type="button" className="botao" onClick={() => aoMudar([...itens, { id: crypto.randomUUID() }])}>
          {itens.length ? `+ Cadastrar outro ${secao.rotuloItem.toLowerCase()}` : `+ Cadastrar ${secao.rotuloItem.toLowerCase()}`}
        </button>
      ) : null}
    </div>
  );
}

type Consentimento = { aceito: boolean; opcao: string | null };
type MapaConsentimentos = Partial<Record<TipoConsentimento, Consentimento>>;

function EtapaEnvio({
  respostas,
  consentimentosIniciais,
  irPara,
  antesDeEnviar,
  aoEnviar,
}: {
  respostas: Respostas;
  consentimentosIniciais: MapaConsentimentos;
  irPara: (secaoId: string) => void;
  antesDeEnviar: () => Promise<void>;
  aoEnviar: () => void;
}) {
  const [consentimentos, setConsentimentos] = useState<MapaConsentimentos>(consentimentosIniciais);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const faltando = pendencias(respostas);

  async function registrar(tipo: TipoConsentimento, aceito: boolean, opcao: "com_nome" | "anonimo" | null = null) {
    const anterior = consentimentos[tipo];
    setConsentimentos((c) => ({ ...c, [tipo]: { aceito, opcao } }));
    const r = await registrarConsentimento(tipo, aceito, opcao);
    if (!r.ok) {
      setConsentimentos((c) => ({ ...c, [tipo]: anterior }));
      setErro(r.erro);
    }
  }

  async function enviar() {
    if (!window.confirm("Depois de enviado, o dossiê não pode mais ser editado por você. Enviar agora?")) return;
    setEnviando(true);
    setErro(null);
    await antesDeEnviar();
    const r = await enviarDossie();
    setEnviando(false);
    if (r.ok) aoEnviar();
    else setErro(r.erro);
  }

  const mapaAtual = consentimentos.mapa?.aceito ? (consentimentos.mapa.opcao ?? "com_nome") : "nao";

  return (
    <div className={estilos.perguntas}>
      {faltando.length ? (
        <div className={estilos.pendencias}>
          <h2>Falta responder</h2>
          <ul>
            {faltando.map((p) => (
              <li key={`${p.secaoId}-${p.item ?? 0}-${p.perguntaId}`}>
                <button type="button" className={estilos.linkBotao} onClick={() => irPara(p.secaoId)}>
                  {p.secaoTitulo}
                  {p.item ? ` (${p.item})` : ""}: {p.rotulo}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className={estilos.tudoCerto}>Todas as perguntas obrigatórias estão respondidas.</p>
      )}

      <fieldset className={estilos.campo}>
        <legend className={estilos.rotulo}>Suas autorizações</legend>
        <p className={estilos.ajuda}>
          Você escolheu estas opções ao aceitar o Termo de Adesão e pode mudar quando quiser. Cada mudança fica registrada com
          data.
        </p>
        <label className={`${estilos.opcao} ${consentimentos.conexoes?.aceito ? estilos.marcada : ""}`}>
          <input
            type="checkbox"
            checked={consentimentos.conexoes?.aceito === true}
            onChange={(e) => void registrar("conexoes", e.target.checked)}
          />
          {TIPOS_CONSENTIMENTO[0].rotulo}
        </label>
        <p className={estilos.ajuda}>Exibição do meu empreendimento no NEXIA Maps:</p>
        {(
          [
            ["com_nome", "Exibir com meu nome e o nome do empreendimento"],
            ["anonimo", "Exibir sem identificação (só a região e o tipo de empreendimento)"],
            ["nao", "Não exibir"],
          ] as const
        ).map(([valor, rotulo]) => (
          <label key={valor} className={`${estilos.opcao} ${mapaAtual === valor ? estilos.marcada : ""}`}>
            <input
              type="radio"
              name="mapa"
              checked={mapaAtual === valor}
              onChange={() => void registrar("mapa", valor !== "nao", valor === "nao" ? null : valor)}
            />
            {rotulo}
          </label>
        ))}
        <label className={`${estilos.opcao} ${consentimentos.gravacao?.aceito ? estilos.marcada : ""}`}>
          <input
            type="checkbox"
            checked={consentimentos.gravacao?.aceito === true}
            onChange={(e) => void registrar("gravacao", e.target.checked)}
          />
          {TIPOS_CONSENTIMENTO[2].rotulo}
        </label>
      </fieldset>

      {erro ? (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      ) : null}

      <button
        type="button"
        className="botao botao-primario"
        disabled={enviando || faltando.length > 0}
        onClick={() => void enviar()}
      >
        {enviando ? "Enviando…" : "Enviar dossiê"}
      </button>
    </div>
  );
}
