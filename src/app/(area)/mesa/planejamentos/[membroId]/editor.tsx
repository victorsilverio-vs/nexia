"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { DocumentoPlanejamento } from "@/components/planejamento/documento";
import { BotaoImprimir } from "@/components/planejamento/botao-imprimir";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { linhas, novoIdItem, type Conteudo, type ItemAcao } from "@/lib/planejamento/conteudo";
import { calcularTrajetoria, formatarReais, type Premissas } from "@/lib/planejamento/trajetoria";
import {
  gerarComIA,
  marcarExemplo,
  publicarPlanejamento,
  refazerComDica,
  salvarPlanejamento,
  voltarRascunhoAnterior,
  type Resultado,
} from "../acoes";
import estilos from "../planejamentos.module.css";

type Props = {
  membroId: string;
  nome: string;
  conteudoInicial: Conteudo;
  premissasIniciais: Premissas;
  iaStatus: "sem_ia" | "gerando" | "pronto" | "erro";
  iaErro: string | null;
  iaDisponivel: boolean;
  versaoPublicada: number;
  usarComoExemplo: boolean;
  assinatura: string | null;
  dica: string;
  temAnterior: boolean;
};

const CAMPOS_PREMISSAS: { chave: keyof Premissas; rotulo: string; sufixo?: string; reais?: boolean }[] = [
  { chave: "custoVidaMensal", rotulo: "Custo de vida ideal por mês", reais: true },
  { chave: "rendaMensalPct", rotulo: "Rendimento do patrimônio", sufixo: "% ao mês" },
  { chave: "reinvestimentoPct", rotulo: "Reserva para reinvestir", sufixo: "% da meta" },
  { chave: "prazoAnos", rotulo: "Prazo da meta", sufixo: "anos" },
  { chave: "anosPorCiclo", rotulo: "Duração de cada empreendimento", sufixo: "anos" },
  { chave: "vgv", rotulo: "VGV de referência", reais: true },
  { chave: "lucro", rotulo: "Lucro estimado desse empreendimento", reais: true },
  { chave: "investidoresPct", rotulo: "Parte dos investidores", sufixo: "% do lucro" },
  { chave: "participacaoInicialPct", rotulo: "Participação inicial do membro", sufixo: "%" },
  { chave: "participacaoAvancadaPct", rotulo: "Participação depois da virada", sufixo: "%" },
  { chave: "cicloVirada", rotulo: "Virada a partir do empreendimento nº" },
  { chave: "crescimentoVgvPct", rotulo: "Crescimento do VGV por empreendimento", sufixo: "%" },
  { chave: "patrimonioInicial", rotulo: "Patrimônio de partida", reais: true },
];

const TEXTOS: {
  chave: "quemE" | "padraoVida" | "missao" | "visao" | "posicionamento" | "leituraMeta";
  rotulo: string;
  linhas: number;
}[] = [
  { chave: "quemE", rotulo: "Quem é (diagnóstico)", linhas: 4 },
  { chave: "padraoVida", rotulo: "Padrão de vida ideal: complemento (opcional)", linhas: 2 },
  { chave: "missao", rotulo: "Missão", linhas: 2 },
  { chave: "visao", rotulo: "Visão", linhas: 2 },
  { chave: "posicionamento", rotulo: "Posicionamento inicial", linhas: 3 },
  { chave: "leituraMeta", rotulo: "Estratégia para a meta (aparece acima das premissas)", linhas: 3 },
];

const LISTAS: {
  chave: "terrenos" | "forcas" | "fraquezas" | "oportunidades" | "ameacas" | "kpis" | "monitoramento";
  rotulo: string;
}[] = [
  { chave: "terrenos", rotulo: "Terrenos em prospecção" },
  { chave: "forcas", rotulo: "Forças" },
  { chave: "fraquezas", rotulo: "Fraquezas" },
  { chave: "oportunidades", rotulo: "Oportunidades" },
  { chave: "ameacas", rotulo: "Ameaças" },
  { chave: "kpis", rotulo: "Indicadores-chave (KPIs)" },
  { chave: "monitoramento", rotulo: "Monitoramento e ajustes" },
];

export function EditorPlanejamento(props: Props) {
  const [dica, setDica] = useState(props.dica);
  const router = useRouter();
  const [c, setC] = useState<Conteudo>(props.conteudoInicial);
  const [listasTexto, setListasTexto] = useState(
    () =>
      Object.fromEntries(LISTAS.map((l) => [l.chave, props.conteudoInicial[l.chave].join("\n")])) as Record<
        (typeof LISTAS)[number]["chave"],
        string
      >,
  );
  const [p, setP] = useState<Premissas>(props.premissasIniciais);
  const [aba, setAba] = useState<"editar" | "previa">("editar");
  const [alterado, setAlterado] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const gerando = props.iaStatus === "gerando";

  const conteudo: Conteudo = useMemo(
    () => ({ ...c, ...Object.fromEntries(LISTAS.map((l) => [l.chave, linhas(listasTexto[l.chave])])) }),
    [c, listasTexto],
  );
  const trajetoria = useMemo(() => calcularTrajetoria(p), [p]);

  // Enquanto a IA trabalha, atualiza a tela sozinho.
  useEffect(() => {
    if (!gerando) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [gerando, router]);

  useEffect(() => {
    if (!alterado) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [alterado]);

  const mudar = () => {
    setAlterado(true);
    setResultado(null);
  };
  const setTexto = (k: (typeof TEXTOS)[number]["chave"], v: string) => {
    setC((x) => ({ ...x, [k]: v }));
    mudar();
  };
  const setItem = (id: string, campo: keyof ItemAcao, v: string | number) => {
    setC((x) => ({ ...x, planoAcao: x.planoAcao.map((i) => (i.id === id ? { ...i, [campo]: v } : i)) }));
    mudar();
  };
  const mover = (id: string, d: -1 | 1) => {
    setC((x) => {
      const l = [...x.planoAcao];
      const i = l.findIndex((a) => a.id === id);
      const j = i + d;
      if (i < 0 || j < 0 || j >= l.length) return x;
      [l[i], l[j]] = [l[j], l[i]];
      return { ...x, planoAcao: l };
    });
    mudar();
  };

  const salvar = () =>
    iniciar(async () => {
      const r = await salvarPlanejamento(props.membroId, conteudo, p);
      if (r.ok) setAlterado(false);
      setResultado(r);
    });
  const publicar = () => {
    if (!confirm(`Publicar a versão ${props.versaoPublicada + 1}? ${props.nome.split(" ")[0]} passa a ver e recebe um e-mail.`))
      return;
    iniciar(async () => {
      const s = await salvarPlanejamento(props.membroId, conteudo, p);
      if (!s.ok) return setResultado(s);
      setAlterado(false);
      setResultado(await publicarPlanejamento(props.membroId));
      router.refresh();
    });
  };
  const gerar = () => {
    if (!confirm("A IA vai escrever um novo rascunho e substituir os textos atuais (as premissas ficam). Continuar?")) return;
    iniciar(async () => {
      if (alterado) await salvarPlanejamento(props.membroId, conteudo, p);
      setAlterado(false);
      setResultado(await gerarComIA(props.membroId));
      router.refresh();
    });
  };

  const refazer = () => {
    if (
      dica.trim() &&
      !confirm("A IA vai refazer o rascunho com a sua dica. O rascunho atual fica guardado para voltar. Continuar?")
    )
      return;
    iniciar(async () => {
      // Salva antes: a IA parte do rascunho e das premissas como estão na tela.
      if (alterado) await salvarPlanejamento(props.membroId, conteudo, p);
      setAlterado(false);
      setResultado(await refazerComDica(props.membroId, dica));
      router.refresh();
    });
  };
  const voltar = () => {
    if (alterado && !confirm("Há mudanças não salvas neste rascunho. Elas se perdem ao voltar. Continuar?")) return;
    iniciar(async () => {
      setAlterado(false);
      setResultado(await voltarRascunhoAnterior(props.membroId));
      router.refresh();
    });
  };

  return (
    <div className={estilos.editor}>
      <div className={estilos.barra}>
        <div className={estilos.abas} role="tablist">
          <button type="button" role="tab" aria-selected={aba === "editar"} onClick={() => setAba("editar")}>
            Editar
          </button>
          <button type="button" role="tab" aria-selected={aba === "previa"} onClick={() => setAba("previa")}>
            Prévia
          </button>
        </div>
        <div className={estilos.botoes}>
          <button type="button" className="botao" disabled={pendente || gerando} onClick={salvar}>
            {alterado ? "Salvar rascunho" : "Salvo"}
          </button>
          <button type="button" className="botao botao-primario" disabled={pendente || gerando} onClick={publicar}>
            {props.versaoPublicada ? `Publicar versão ${props.versaoPublicada + 1}` : "Publicar"}
          </button>
        </div>
      </div>

      <div className={estilos.status}>
        {gerando ? (
          <p className={estilos.gerando}>A IA está escrevendo o rascunho. Esta tela atualiza sozinha.</p>
        ) : props.iaStatus === "erro" ? (
          <p className={estilos.erro}>
            O rascunho da IA falhou: {props.iaErro?.replace(/\.$/, "")}. Você pode montar à mão ou tentar de novo.
          </p>
        ) : null}
        <p>
          {props.versaoPublicada ? `Publicado: versão ${props.versaoPublicada}. ` : "Ainda não publicado: o membro não vê. "}
          {props.iaDisponivel ? (
            <button type="button" className={estilos.link} disabled={pendente || gerando} onClick={gerar}>
              {props.iaStatus === "pronto" || props.iaStatus === "erro" ? "Gerar de novo com a IA" : "Gerar rascunho com a IA"}
            </button>
          ) : (
            <span>IA desligada: monte o planejamento à mão.</span>
          )}
        </p>
        {props.versaoPublicada ? (
          <label className={estilos.opcao}>
            <input
              type="checkbox"
              defaultChecked={props.usarComoExemplo}
              onChange={(e) => {
                const v = e.target.checked;
                iniciar(async () => setResultado(await marcarExemplo(props.membroId, v)));
              }}
            />
            Usar este planejamento como referência para a IA
          </label>
        ) : null}
        {resultado ? (
          <p className={resultado.ok ? estilos.ok : estilos.erro}>{resultado.ok ? resultado.mensagem : resultado.erro}</p>
        ) : null}
      </div>

      <section className={estilos.bloco}>
        <h2>Dica para a IA ajustar o plano</h2>
        <label>
          O que você sabe de {props.nome.split(" ")[0]} que o dossiê não mostra, ou o que anotou na reunião. Vale mais que o
          dossiê e fica guardado para os próximos rascunhos. O membro não vê.
          <textarea
            rows={5}
            maxLength={8000}
            value={dica}
            disabled={pendente || gerando}
            onChange={(e) => setDica(e.target.value)}
            placeholder="Ex.: Já entregou 2 obras como construtor. Quer loteamento, não prédio. Tem sócio investidor em Goiânia. O custo de vida real é bem menor que o do dossiê."
          />
        </label>
        <p className={estilos.dicaNota}>
          Números (custo de vida, prazo, VGV) mudam nas premissas abaixo, não na dica: a IA não inventa números. Ajuste as
          premissas antes de refazer.
        </p>
        <p className={estilos.dicaBotoes}>
          <button
            type="button"
            className="botao"
            disabled={pendente || gerando || (!dica.trim() && !props.dica) || (!props.iaDisponivel && Boolean(dica.trim()))}
            onClick={refazer}
          >
            {dica.trim() ? "Refazer o rascunho com esta dica" : "Apagar a dica"}
          </button>
          {props.temAnterior ? (
            <button type="button" className={estilos.link} disabled={pendente || gerando} onClick={voltar}>
              Voltar ao rascunho anterior
            </button>
          ) : null}
        </p>
      </section>

      {aba === "previa" ? (
        <>
          <p>
            <BotaoImprimir rotulo="Imprimir / PDF da prévia" />
          </p>
          <DocumentoPlanejamento
            nome={props.nome}
            conteudo={conteudo}
            premissas={p}
            rodape="Prévia (não publicada)"
            assinatura={props.assinatura}
          />
        </>
      ) : (
        <fieldset className={estilos.campos} disabled={gerando}>
          <section className={estilos.bloco}>
            <h2>Premissas da trajetória</h2>
            <p className={estilos.ajuda}>Os números do plano saem daqui. Ajuste com o membro na reunião.</p>
            <div className={estilos.grade}>
              {CAMPOS_PREMISSAS.map((f) => (
                <label key={f.chave}>
                  {f.rotulo}
                  <span className={estilos.campoNumero}>
                    {f.reais ? <span>R$</span> : null}
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={Number.isFinite(p[f.chave]) ? p[f.chave] : ""}
                      onChange={(e) => {
                        setP((x) => ({ ...x, [f.chave]: e.target.value === "" ? NaN : Number(e.target.value) }));
                        mudar();
                      }}
                    />
                    {f.sufixo ? <span>{f.sufixo}</span> : null}
                  </span>
                </label>
              ))}
            </div>
            <p className={estilos.resumo}>
              Meta de patrimônio: <strong>{formatarReais(trajetoria.metaPatrimonio)}</strong>
              {trajetoria.metaReinvestimento > 0
                ? ` (${formatarReais(trajetoria.metaPadraoVida)} para o padrão de vida + ${formatarReais(trajetoria.metaReinvestimento)} para reinvestir)`
                : ""}
              .{" "}
              {trajetoria.cicloMeta
                ? `Alcançada no ${trajetoria.cicloMeta}º empreendimento (ano ${trajetoria.anoMeta}).`
                : trajetoria.cicloMeta === 0
                  ? "Já alcançada pelo patrimônio de partida."
                  : "Não é alcançada no prazo com estas premissas."}{" "}
              Acumulado no fim: {formatarReais(trajetoria.linhas.at(-1)?.acumulado ?? 0)}.
            </p>
          </section>

          <section className={estilos.bloco}>
            <h2>Diagnóstico</h2>
            {TEXTOS.map((f) => (
              <label key={f.chave}>
                {f.rotulo}
                <textarea rows={f.linhas} value={c[f.chave]} onChange={(e) => setTexto(f.chave, e.target.value)} />
              </label>
            ))}
          </section>

          <section className={estilos.bloco}>
            <h2>Listas</h2>
            <p className={estilos.ajuda}>Um item por linha.</p>
            <div className={estilos.grade}>
              {LISTAS.map((f) => (
                <label key={f.chave}>
                  {f.rotulo}
                  <textarea
                    rows={4}
                    value={listasTexto[f.chave]}
                    onChange={(e) => {
                      const v = e.target.value;
                      setListasTexto((x) => ({ ...x, [f.chave]: v }));
                      mudar();
                    }}
                  />
                </label>
              ))}
            </div>
          </section>

          <section className={estilos.bloco}>
            <h2>Plano de ação</h2>
            <p className={estilos.ajuda}>Só a etapa em que o membro está, desdobrada em atividades. Sem prazos.</p>
            <ol className={estilos.acoes}>
              {c.planoAcao.map((a, i) => (
                <li key={a.id}>
                  <select aria-label="Etapa" value={a.etapa} onChange={(e) => setItem(a.id, "etapa", Number(e.target.value))}>
                    {ETAPAS.map((e, j) => (
                      <option key={e} value={j + 1}>
                        {j + 1}. {e}
                      </option>
                    ))}
                  </select>
                  <textarea
                    aria-label="Atividade"
                    rows={2}
                    value={a.acao}
                    placeholder="Atividade"
                    onChange={(e) => setItem(a.id, "acao", e.target.value)}
                  />
                  <input
                    aria-label="Responsável"
                    value={a.responsavel}
                    placeholder="Responsável"
                    onChange={(e) => setItem(a.id, "responsavel", e.target.value)}
                  />
                  <span className={estilos.mover}>
                    <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(a.id, -1)}>
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label="Descer"
                      disabled={i === c.planoAcao.length - 1}
                      onClick={() => mover(a.id, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-label="Remover"
                      onClick={() => {
                        setC((x) => ({ ...x, planoAcao: x.planoAcao.filter((y) => y.id !== a.id) }));
                        mudar();
                      }}
                    >
                      ✕
                    </button>
                  </span>
                </li>
              ))}
            </ol>
            <button
              type="button"
              className="botao"
              onClick={() => {
                setC((x) => ({
                  ...x,
                  planoAcao: [
                    ...x.planoAcao,
                    { id: novoIdItem(), etapa: x.planoAcao.at(-1)?.etapa ?? 1, acao: "", responsavel: "Assessor" },
                  ],
                }));
                mudar();
              }}
            >
              + Adicionar atividade
            </button>
          </section>
        </fieldset>
      )}
    </div>
  );
}
