"use client";

import { useCallback, useMemo, useState } from "react";
import {
  GROUP_NAMES,
  GROUPS,
  NOMES_VARIACAO,
  NOMES_VENDA,
  OPCOES,
  run,
  type CenarioLot,
  type EstudoLoteamento,
  type LinhaFluxo,
  type ResultadoLot,
} from "@/lib/viabilidade/loteamento/motor";
import { avisos, vereditoLot } from "@/lib/viabilidade/loteamento/premissas";
import { brl, doCampo, mi, num, paraCampo, pc, ylab } from "@/lib/viabilidade/formato";
import { Campo, EntradaNumero, Segmento, definir, type PropsCampo } from "./campos";
import { BarraIndicadores, CabecalhoEstudo, useSalvamento } from "./estudo-base";
import { GraficoLoteamento } from "./grafico-loteamento";
import e from "./viabilidade.module.css";

type Props = {
  estudoId: string;
  empreendimentoId: string;
  empreendimentoNome: string;
  inicial: EstudoLoteamento;
  travado: boolean;
  travadoEm: string | null;
  /** Só leitura: quem participa mas não é o dono do empreendimento. */
  leitura?: boolean;
  ehAdmin: boolean;
};

type Def = PropsCampo;
const sel = (caminho: keyof typeof OPCOES, rotulo: string, dica?: string): Def => ({
  caminho,
  rotulo,
  tipo: "sel",
  dica,
  opcoes: OPCOES[caminho].map((v) => [v, v] as [string, string]),
});
const pct = (caminho: string, rotulo: string, unidade = "%", dica?: string): Def => ({
  caminho,
  rotulo,
  tipo: "pct",
  unidade,
  dica,
});
const n = (caminho: string, rotulo: string, unidade: string, dica?: string): Def => ({
  caminho,
  rotulo,
  tipo: "num",
  unidade,
  dica,
});
const int = (caminho: string, rotulo: string, unidade: string, dica?: string): Def => ({
  caminho,
  rotulo,
  tipo: "int",
  unidade,
  dica,
});
const rs = (caminho: string, rotulo: string, dica?: string): Def => ({ caminho, rotulo, tipo: "money", dica, dec: 0 });

/** Os mesmos grupos de premissas do protótipo EVF-LOT (v2), na mesma ordem. */
const GRUPOS: [string, Def[]][] = [
  [
    "Terreno e quadro de áreas",
    [
      n("gleba", "Área da gleba", "m²"),
      n("app", "APP", "m²"),
      n("faixas", "Faixas non aedificandi", "m²"),
      n("remanescente", "Remanescente não loteado", "m²", "Ex.: áreas comerciais desmembradas e caixa d'água."),
      pct("pInst", "Área institucional", "% loteável"),
      pct("pVerde", "Área verde / lazer", "% loteável"),
      pct("pViario", "Sistema viário estimado", "% loteável"),
      n("viarioProj", "Viário de projeto (substitui)", "m²", "0 = usa o estimado."),
      n("comuns", "Áreas comuns (condomínio)", "m²"),
      pct("minPub", "Mínimo de áreas públicas (lei)", "% loteável"),
      n("largVia", "Largura total da via", "m"),
      n("largCalc", "Largura de cada calçada", "m"),
      n("frente", "Frente do lote padrão", "m"),
      n("fundo", "Fundo do lote padrão", "m"),
      n("fatorForma", "Fator de forma da gleba", "×", "Entre 0,94 e 0,99."),
      n("perimetro", "Perímetro (condomínio)", "m", "0 = estimado pela área."),
    ],
  ],
  [
    "Cronograma e vendas",
    [
      sel("tipologia", "Tipologia"),
      int(
        "aprovMeses",
        "Aprovação antes do lançamento",
        "meses",
        "Projetos e licenças. Com nada aprovado, use 12 a 24 meses. O lançamento vai para o mês seguinte; o pré-obra não aportado é pago nesse período (via SCP).",
      ),
      int("mesesAteObra", "Lançamento → início da obra", "meses"),
      int("durObra", "Duração da obra (por etapa)", "meses"),
      int("etapas", "Número de etapas", "1 a 3"),
      int("intervalo", "Intervalo entre etapas", "meses"),
      int("mesesTVO", "Entrega → aceite (TVO)", "meses"),
      int("durLento", "Venda lenta", "meses"),
      int("durBase", "Venda base", "meses"),
      int("durRapido", "Venda rápida", "meses"),
      pct("pctLanc", "Vendido no mês do lançamento", "% dos lotes"),
      int("invLotes", "Lotes a investidores (pré-lançamento)", "lotes"),
      pct("invDesc", "Desconto ao investidor"),
      pct("caucao", "Lotes caucionados", "% dos lotes"),
      int("mesesLibCaucao", "Venda dos caucionados após o aceite", "meses"),
    ],
  ],
  [
    "Preço e financiamento ao comprador",
    [
      n("precoLento", "Preço base — venda lenta", "R$/m²", "0 = igual à venda base."),
      n("precoBase", "Preço base — venda base", "R$/m²"),
      n("precoRapido", "Preço base — venda rápida", "R$/m²", "0 = igual à venda base."),
      pct("varPreco", "Variação de preço (otimista / pessimista)", "± %"),
      pct(
        "ptab",
        "Correção anual da tabela",
        "% a.a.",
        "Reajuste do preço de venda ao longo do tempo (padrão: o mesmo INCC da obra).",
      ),
      pct("agioE2", "Ágio da etapa 2", "% sobre a tabela"),
      pct("agioE3", "Ágio da etapa 3", "% sobre a tabela"),
      sel("sistema", "Sistema de amortização"),
      pct("juros", "Juros", "% a.a."),
      pct("ipca", "Correção (IPCA / IGP-M)", "% a.a."),
      pct("inad", "Inadimplência sobre as parcelas"),
    ],
  ],
  [
    "Despesas sobre a receita",
    [
      pct("comLotes", "Corretagem paga em lotes", "% do VGV"),
      pct("comDinheiro", "Corretagem em dinheiro", "% das vendas"),
      pct("impostos", "Impostos (receita do incorporador)"),
      pct("cobranca", "Cobrança da carteira", "% das parcelas"),
      pct("mkt", "Marketing", "% do VGV"),
      pct("pctMktLanc", "Marketing gasto no lançamento"),
      pct("taxaAdm", "Taxa de administração", "% do VGV", "2% do VGV; 3% quando a VS faz a gestão integral."),
      pct(
        "gestao",
        "Gestão financeira",
        "% da receita",
        "Sobre toda a receita recebida, até o fim da carteira (quando houver gestora).",
      ),
      pct("manutencao", "Manutenção até o aceite", "% da obra"),
    ],
  ],
  [
    "Terreno e terrenista",
    [
      sel("terrModalidade", "Modalidade"),
      pct("terrFinPct", "Permuta financeira", "% da receita"),
      pct("terrFisPct", "Permuta física", "% dos lotes"),
      rs("compraValor", "Valor de compra"),
      rs("avaliacao", "Avaliação do terreno hoje"),
      pct("itbi", "ITBI"),
      sel("integraliza", "Integraliza na SPE (gera ITBI)"),
      rs("comissaoTerreno", "Comissão de intermediação"),
      sel(
        "diferirTerr",
        "Repasse ao terrenista só após o break-even",
        "Sim: a parte dele fica no caixa da obra e o saldo é pago a partir da entrega, antes da distribuição ao incorporador, sem correção.",
      ),
    ],
  ],
  [
    "Funding e retorno",
    [
      pct("aporteIncorpPre", "Pré-obra aportado pelo incorporador"),
      pct("scpJuros", "SCP — juros", "% a.m."),
      int("scpCarencia", "SCP — início da amortização", "mês"),
      rs("scpLimite", "SCP — limite de captação"),
      sel("cessao", "Cessão de carteira"),
      int("cessaoMes", "Mês da cessão", "mês"),
      pct("cessaoPct", "Carteira cedida"),
      pct("cessaoTaxa", "Taxa de desconto da cessão", "% a.a."),
      pct("incc", "Correção do custo de obra (INCC)", "% a.a.", "Corrige obra e manutenção mês a mês. Referência: 6,58% a.a."),
      pct("custoOtim", "Custo de obra otimista"),
      pct("custoPess", "Custo de obra pessimista"),
      pct("tma", "TMA", "% a.a."),
    ],
  ],
];

const INFRA: Def[] = [
  sel("metodo", "Método do orçamento"),
  n("custoParam", "Custo paramétrico", "R$/m² lot."),
  n("fatorRegional", "Fator regional de custo", "×"),
  sel("pavimento", "Pavimentação"),
  sel("guia", "Meio-fio"),
  sel("calcadas", "Calçadas pelo loteador"),
  sel("eletrica", "Rede elétrica"),
  n("extMT", "Extensão de média tensão externa", "ml"),
  sel("esgoto", "Esgoto"),
  int("elevatorias", "Elevatórias de esgoto", "un"),
  n("extEsgoto", "Extensão de esgoto externa", "ml"),
  sel("agua", "Água"),
  n("reservatorio", "Reservatório", "litros"),
  n("extAgua", "Extensão de água externa", "ml"),
  sel("chuva", "Chuva / drenagem"),
  int("dissipadores", "Dissipadores", "un"),
  sel("topografia", "Topografia"),
  sel("vegetacao", "Vegetação"),
  pct("pctVeg", "Área com vegetação", "% loteável"),
  n("aterro", "Aterro importado", "m³"),
  int("pracas", "Praças", "un"),
  int("parquinhos", "Parquinhos", "un"),
  int("quadras", "Quadras", "un"),
  n("jardins", "Jardins", "m²"),
  int("arvores", "Árvores", "un", "0 = uma por lote."),
  sel("fechamento", "Fechamento (condomínio)"),
  n("portaria", "Portaria", "m²"),
  n("clube", "Clube", "m²"),
  int("piscinas", "Piscinas", "un"),
  pct("pAdmObra", "Administração de obra", "% do direto"),
  pct("pContingencia", "Contingência", "% do direto"),
  pct("infraE1", "Infra na etapa 1"),
  pct("infraE2", "Infra na etapa 2"),
  pct("infraE3", "Infra na etapa 3"),
];

const ABAS = [
  ["prem", "Premissas"],
  ["cen", "27 cenários"],
  ["flx", "Fluxo mensal"],
  ["orc", "Orçamento"],
  ["area", "Quadro de áreas"],
] as const;
type Aba = (typeof ABAS)[number][0];

const CLASSE_VEREDITO = { good: e.vereditoGood, warn: e.vereditoWarn, bad: e.vereditoBad } as const;
const PRECO = ["Base", "Otimista", "Pessimista"] as const;
// Ordem na tela: do melhor para o pior (o do meio é o intermediário); o melhor fica em cima à esquerda e o pior
// embaixo à direita. Só a exibição muda: os índices são os do motor (Lento/Base/Rápido; Base/Otimista/Pessimista).
const EXIBIR_VENDA = [2, 1, 0] as const;
const EXIBIR_VARIACAO = [1, 0, 2] as const;

/** Campo opcional de tabela: vazio = volta ao valor automático do modelo. */
function EntradaOpcional({
  valor,
  aoMudar,
  desabilitado,
  rotulo,
  dica,
}: {
  valor: number | undefined;
  aoMudar: (v: number | undefined) => void;
  desabilitado: boolean;
  rotulo: string;
  dica: string;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  const mostrado = texto ?? (valor == null ? "" : paraCampo(valor, "num", 4));
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={rotulo}
      placeholder={dica}
      disabled={desabilitado}
      value={mostrado}
      onFocus={() => setTexto(mostrado)}
      onChange={(ev) => {
        setTexto(ev.target.value);
        aoMudar(ev.target.value.trim() === "" ? undefined : doCampo(ev.target.value, "num"));
      }}
      onBlur={() => setTexto(null)}
    />
  );
}

function Cartao({ rotulo, valor, sub, ruim }: { rotulo: string; valor: string; sub: string; ruim?: boolean }) {
  return (
    <div className={e.cartao}>
      <span>{rotulo}</span>
      <b className={ruim ? e.negativo : undefined}>{valor}</b>
      <small>{sub}</small>
    </div>
  );
}

function Parte({ titulo, linhas }: { titulo: string; linhas: [string, string][] }) {
  return (
    <div className={e.parte}>
      <h4>{titulo}</h4>
      <dl>
        {linhas.map(([a, b]) => (
          <div key={a} style={{ display: "contents" }}>
            <dt>{a}</dt>
            <dd>{b}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function EditorLoteamento({
  estudoId,
  empreendimentoId,
  empreendimentoNome,
  inicial,
  travado: travadoEstudo,
  travadoEm,
  ehAdmin,
  leitura = false,
}: Props) {
  // Participante que não é o dono: vê tudo, não altera (o banco também barra).
  const travado = travadoEstudo || leitura;
  const [S, setS] = useState<EstudoLoteamento>(inicial);
  const [aba, setAba] = useState<Aba>("prem");
  const [todosMeses, setTodosMeses] = useState(false);
  const desab = travado;

  // Cálculo sempre pelo motor (cerca de 7 ms para os 27 cenários).
  const out = useMemo(() => run(S), [S]);
  const lista = useMemo(() => avisos(S, out), [S, out]);
  const bloqueado = lista.some((x) => x.sev === "imp");
  const vd = vereditoLot(S, out, bloqueado);
  const a = out.active;
  const salvamento = useSalvamento(estudoId, S, inicial, travado);

  const mudar = useCallback(
    (caminho: string, v: unknown) => {
      if (travado) return;
      setS((atual) => definir(atual, caminho, v));
    },
    [travado],
  );
  /** Juros próprios de um plano (taxa mensal); vazio volta ao juros geral. */
  const jurosDoPlano = (i: number, v: number | undefined) => {
    if (travado) return;
    setS((atual) => ({
      ...atual,
      planos: atual.planos.map((p, j) => {
        if (j !== i) return p;
        const { juros: _antigo, ...resto } = p;
        void _antigo;
        return v == null ? resto : { ...resto, juros: v };
      }),
    }));
  };
  const informar = (campo: "precoInf" | "qtdInf", code: string, v: number | undefined) => {
    if (travado) return;
    setS((atual) => {
      const m = { ...atual[campo] };
      if (v == null) delete m[code];
      else m[code] = v;
      return { ...atual, [campo]: m };
    });
  };
  // Cenário em análise: pode trocar mesmo com o estudo travado (só não salva).
  const cenario = (k: "cenVenda" | "cenCusto" | "cenPreco", v: string) =>
    setS((atual) => ({ ...atual, [k]: v }) as EstudoLoteamento);

  const f = (p: Def) => <Campo key={p.caminho} {...p} estudo={S} mudar={mudar} desabilitado={desab} />;
  const grupo = ([titulo, defs]: [string, Def[]]) => (
    <div className={e.secao} key={titulo}>
      <h3>{titulo}</h3>
      <div className={e.grade}>{defs.map(f)}</div>
    </div>
  );

  const ok = !bloqueado;
  const be = a.be == null ? "não atinge" : `mês ${a.be}`;

  return (
    <div className={e.raiz}>
      <CabecalhoEstudo
        estudoId={estudoId}
        empreendimentoId={empreendimentoId}
        empreendimentoNome={empreendimentoNome}
        tipoRotulo="Loteamento"
        titulo={S.nome}
        travado={travado}
        travadoEm={travadoEm}
        leitura={leitura}
        ehAdmin={ehAdmin}
        salvamento={salvamento}
        textoTravado="Os números estão congelados para consulta. Use os cenários (venda, custo de obra e preço) para ver como o resultado muda. Para testar outras premissas, use Duplicar."
      />

      <main className={e.painel}>
        <div className={CLASSE_VEREDITO[vd.c]}>
          <h3>{vd.h}</h3>
          <div>
            {bloqueado
              ? `${lista.find((x) => x.sev === "imp")?.m ?? ""} Os percentuais já vêm com os valores de referência do modelo.`
              : vd.t}
          </div>
        </div>
        {lista.length ? (
          <ul className={e.pendencias} style={{ marginTop: 10 }}>
            {lista.map((x) => (
              <li key={x.m}>
                <span className={x.sev === "imp" ? e.seloBad : e.seloWarn}>{x.sev === "imp" ? "impede" : "atenção"}</span>
                <span>{x.m}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <div className={e.cenario} role="region" aria-label="Cenário em análise">
          <span>Cenário em análise</span>
          <div className={e.escolhas}>
            <Segmento
              rotulo="Venda"
              valor={S.cenVenda}
              opcoes={EXIBIR_VENDA.map((i) => [NOMES_VENDA[i], NOMES_VENDA[i]])}
              aoEscolher={(v) => cenario("cenVenda", v)}
            />
            <Segmento
              rotulo="Custo de obra"
              valor={S.cenCusto}
              opcoes={EXIBIR_VARIACAO.map((i) => [NOMES_VARIACAO[i], NOMES_VARIACAO[i]])}
              aoEscolher={(v) => cenario("cenCusto", v)}
            />
            <Segmento
              rotulo="Preço"
              valor={S.cenPreco}
              opcoes={EXIBIR_VARIACAO.map((i) => [NOMES_VARIACAO[i], NOMES_VARIACAO[i]])}
              aoEscolher={(v) => cenario("cenPreco", v)}
            />
          </div>
        </div>

        <div className={e.secao}>
          <div className={e.cartoes}>
            <Cartao rotulo="VPL à TMA" valor={ok ? mi(a.vpl) : "—"} sub={`TMA de ${pc(S.tma, 0)} a.a.`} ruim={ok && a.vpl < 0} />
            <Cartao
              rotulo="Lucro nominal"
              valor={ok ? mi(a.lucro) : "—"}
              sub={ok ? `Margem de ${pc(a.margem)} do VGV nominal.` : "Soma do fluxo do incorporador."}
              ruim={ok && a.lucro < 0}
            />
            <Cartao
              rotulo="TIR a.a."
              valor={ok && a.tirA != null ? pc(a.tirA, 0) : "—"}
              sub={ok ? `MTIR de ${pc(a.mtirA)} (reaplicando à TMA).` : "Rendimento anual do incorporador."}
            />
            <Cartao
              rotulo="Exposição máxima"
              valor={ok ? mi(a.expo) : "—"}
              sub={ok ? (a.pico === 0 ? "No mês 0 (pré-obra)." : `No mês ${a.pico}.`) : "Maior caixa negativo acumulado."}
            />
            <Cartao
              rotulo="Captação SCP"
              valor={ok ? mi(a.scp) : "—"}
              sub={ok ? (a.scp > 0.5 ? `Juros de ${mi(a.juros)}.` : "Sem captação.") : "Dinheiro de investidor na obra."}
            />
            <Cartao rotulo="Break-even" valor={ok ? be : "—"} sub="Quando o caixa acumulado volta a ficar positivo." />
            <Cartao rotulo="VGV à vista" valor={ok ? mi(a.vgvVista) : "—"} sub={`${num(out.T.C21)} lotes na tabela de venda.`} />
          </div>
        </div>

        {ok ? (
          <>
            <div className={e.secao}>
              <h3>Caixa acumulado do empreendimento</h3>
              <GraficoLoteamento
                a={a}
                entregaUlt={out.B.P.entregaUlt}
                inicioObra={out.B.P.aprov + S.mesesAteObra}
                aporteMes0={S.aporteIncorpPre}
              />
              <div className={e.legenda}>
                <span>
                  <i style={{ background: "var(--preto)" }} />
                  Caixa acumulado
                </span>
                <span>
                  <i style={{ background: "var(--cinza-700)" }} />
                  Saldo da SCP (tracejado, para baixo)
                </span>
                <span>
                  <i style={{ background: "var(--amarelo)", opacity: 0.6 }} />
                  Retido do terrenista
                </span>
              </div>
              <p className={e.nota}>
                Cenário {S.cenVenda.toLowerCase()} · custo {S.cenCusto.toLowerCase()} · preço {S.cenPreco.toLowerCase()}.{" "}
                {out.B.P.aprov ? `Aprovação até o mês ${out.B.P.aprov}. ` : ""}Obra do mês {out.B.P.aprov + S.mesesAteObra + 1} ao{" "}
                {out.B.P.entregaE1}
                {S.etapas > 1 ? " (etapa 1)" : ""}.
              </p>
            </div>
            <div className={e.secao}>
              <div className={e.duas}>
                <Parte
                  titulo="Incorporador"
                  linhas={[
                    ["VGV nominal contratado", mi(a.vgvNom)],
                    ["Infraestrutura", mi(a.obra)],
                    ["Pré-obra", mi(a.pre)],
                    ["Impostos", mi(a.imp)],
                    ["Marketing + administração", mi(a.mktadm)],
                    ["Corretagem", mi(a.com)],
                    ["Gestão financeira", mi(a.gest)],
                    ["Inadimplência", mi(a.inad)],
                    ["Juros SCP", mi(a.juros)],
                    ["Capital do incorporador", mi(a.cap)],
                    ["Carteira após a entrega", mi(a.carteira)],
                  ]}
                />
                <Parte
                  titulo="Terrenista"
                  linhas={[
                    ...(S.terrModalidade === "Compra"
                      ? ([["Preço de compra", mi(S.compraValor)]] as [string, string][])
                      : ([
                          ["Recebido nominal", mi(a.terrRecebido)],
                          ["VPL à TMA", mi(a.terrVPL)],
                          ["TIR a.a.", a.terrTIR == null ? "—" : pc(a.terrTIR)],
                        ] as [string, string][])),
                    [
                      "Repasse",
                      S.diferirTerr === "Sim" && S.terrModalidade === "Permuta financeira" ? "após o break-even" : "mensal",
                    ],
                  ]}
                />
              </div>
            </div>
          </>
        ) : null}

        <div className={e.abas} role="tablist" aria-label="Partes do estudo">
          {ABAS.map(([k, rot]) => (
            <button key={k} type="button" role="tab" aria-selected={aba === k} onClick={() => setAba(k)}>
              {rot}
            </button>
          ))}
        </div>

        <div role="tabpanel">
          {aba === "prem" ? (
            <Premissas S={S} out={out} desab={desab} mudar={mudar} jurosDoPlano={jurosDoPlano} grupo={grupo} />
          ) : aba === "cen" ? (
            <Cenarios S={S} out={out} cenario={cenario} />
          ) : aba === "flx" ? (
            <Fluxo S={S} out={out} todos={todosMeses} alternar={() => setTodosMeses((x) => !x)} />
          ) : aba === "orc" ? (
            <>
              {grupo(["Infraestrutura — seletores técnicos", INFRA])}
              <Orcamento S={S} out={out} desab={desab} informar={informar} />
            </>
          ) : (
            <Areas S={S} out={out} />
          )}
        </div>
      </main>

      <BarraIndicadores
        itens={[
          ["VGV à vista", ok ? mi(a.vgvVista) : "—", false],
          ["Infraestrutura", mi(out.O.adotado), false],
          ["Lucro", ok ? mi(a.lucro) : "—", ok && a.lucro < 0],
          ["Margem", ok ? pc(a.margem, 1) : "—", false],
          ["VPL", ok ? mi(a.vpl) : "—", ok && a.vpl < 0],
          ["TIR a.a.", ok && a.tirA != null ? pc(a.tirA, 1) : "—", false],
          ["Exposição", ok ? mi(a.expo) : "—", false],
        ]}
        selo={bloqueado ? { c: "warn", h: `${lista.filter((x) => x.sev === "imp").length} pendência(s)` } : { c: vd.c, h: vd.h }}
        botao={{
          rotulo: aba === "prem" ? "Ver 27 cenários" : "Ver premissas",
          aoClicar: () => {
            setAba(aba === "prem" ? "cen" : "prem");
            window.scrollTo({ top: 0 });
          },
        }}
      />
    </div>
  );
}

function Premissas({
  S,
  out,
  desab,
  mudar,
  jurosDoPlano,
  grupo,
}: {
  S: EstudoLoteamento;
  out: ResultadoLot;
  desab: boolean;
  mudar: (caminho: string, v: unknown) => void;
  jurosDoPlano: (i: number, v: number | undefined) => void;
  grupo: (g: [string, Def[]]) => React.ReactNode;
}) {
  const pls = S.planos.reduce((s, p) => s + p.pct, 0);
  const pl = out.B.P.pl;
  return (
    <>
      <div className={e.secao}>
        <h3>Projeto</h3>
        <div className={e.grade}>
          {(
            [
              ["nome", "Nome do estudo"],
              ["local", "Localização"],
            ] as const
          ).map(([k, rot]) => (
            <div className={e.campo} key={k}>
              <label htmlFor={`f-${k}`}>{rot}</label>
              <div className={e.entrada}>
                <input
                  id={`f-${k}`}
                  type="text"
                  maxLength={200}
                  value={S[k]}
                  disabled={desab}
                  onChange={(ev) => mudar(k, ev.target.value)}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      {GRUPOS.slice(0, 3).map(grupo)}

      <div className={e.secao}>
        <h3>Tabela de venda (lotes por tipo e etapa)</h3>
        <div className={e.rolagem}>
          <table className={e.tabela}>
            <thead>
              <tr>
                <th>Tipo de lote</th>
                <th>Etapa</th>
                <th>Qtd.</th>
                <th>Área (m²)</th>
                <th>Ágio / deságio (%)</th>
                <th>Preço do lote</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {S.lotes.map((r, i) => (
                <tr key={i}>
                  <td>
                    <input
                      className={e.textoEsq}
                      type="text"
                      maxLength={80}
                      aria-label="Tipo de lote"
                      value={r.nome}
                      disabled={desab}
                      onChange={(ev) => mudar(`lotes.${i}.nome`, ev.target.value)}
                    />
                  </td>
                  <td>
                    <EntradaNumero
                      rotulo="Etapa"
                      valor={r.etapa}
                      tipo="int"
                      dec={0}
                      desabilitado={desab}
                      aoMudar={(v) => mudar(`lotes.${i}.etapa`, v)}
                    />
                  </td>
                  <td>
                    <EntradaNumero
                      rotulo="Quantidade"
                      valor={r.qtd}
                      tipo="int"
                      dec={0}
                      desabilitado={desab}
                      aoMudar={(v) => mudar(`lotes.${i}.qtd`, v)}
                    />
                  </td>
                  <td>
                    <EntradaNumero
                      rotulo="Área"
                      valor={r.area}
                      tipo="num"
                      dec={2}
                      desabilitado={desab}
                      aoMudar={(v) => mudar(`lotes.${i}.area`, v)}
                    />
                  </td>
                  <td>
                    <EntradaNumero
                      rotulo="Ágio ou deságio"
                      valor={r.agio}
                      tipo="pct"
                      dec={2}
                      desabilitado={desab}
                      aoMudar={(v) => mudar(`lotes.${i}.agio`, v)}
                    />
                  </td>
                  <td>{brl(r.area * out.B.P.precoBase * (1 + r.agio))}</td>
                  <td>
                    {!desab && S.lotes.length > 1 ? (
                      <button
                        type="button"
                        className="botao"
                        aria-label={`Remover ${r.nome}`}
                        onClick={() =>
                          mudar(
                            "lotes",
                            S.lotes.filter((_, j) => j !== i),
                          )
                        }
                      >
                        ×
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!desab && S.lotes.length < 50 ? (
          <button
            type="button"
            className="botao"
            style={{ marginTop: 10 }}
            onClick={() =>
              mudar("lotes", [...S.lotes, { nome: "Novo tipo", etapa: 1, qtd: 0, area: S.frente * S.fundo || 250, agio: 0 }])
            }
          >
            Adicionar tipo de lote
          </button>
        ) : null}
      </div>

      <div className={e.secao}>
        <h3>Planos de pagamento</h3>
        <div className={e.rolagem}>
          <table className={e.tabela}>
            <thead>
              <tr>
                <th>Plano</th>
                <th>% das vendas</th>
                <th>Entrada (% do preço)</th>
                <th>Parcelas</th>
                <th>Desconto à vista</th>
                <th>Juros do plano (% a.m.)</th>
                <th>1ª parcela (lote de R$ 100 mil)</th>
              </tr>
            </thead>
            <tbody>
              {S.planos.map((p, i) => (
                <tr key={p.nome}>
                  <td>{p.nome}</td>
                  <td>
                    <EntradaNumero
                      rotulo={`${p.nome}: % das vendas`}
                      valor={p.pct}
                      tipo="pct"
                      dec={1}
                      desabilitado={desab}
                      aoMudar={(v) => mudar(`planos.${i}.pct`, v)}
                    />
                  </td>
                  <td>
                    {p.n > 0 || i > 0 ? (
                      <EntradaNumero
                        rotulo={`${p.nome}: entrada`}
                        valor={p.entrada}
                        tipo="pct"
                        dec={1}
                        desabilitado={desab}
                        aoMudar={(v) => mudar(`planos.${i}.entrada`, v)}
                      />
                    ) : (
                      "100%"
                    )}
                  </td>
                  <td>
                    {i > 0 ? (
                      <EntradaNumero
                        rotulo={`${p.nome}: parcelas`}
                        valor={p.n}
                        tipo="int"
                        dec={0}
                        desabilitado={desab}
                        aoMudar={(v) => mudar(`planos.${i}.n`, v)}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {i === 0 ? (
                      <EntradaNumero
                        rotulo="Desconto à vista"
                        valor={p.desconto ?? 0}
                        tipo="pct"
                        dec={1}
                        desabilitado={desab}
                        aoMudar={(v) => mudar(`planos.${i}.desconto`, v)}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {i > 0 ? (
                      <EntradaOpcional
                        rotulo={`${p.nome}: juros do plano`}
                        dica="geral"
                        valor={p.juros == null ? undefined : p.juros * 100}
                        desabilitado={desab}
                        aoMudar={(v) => jurosDoPlano(i, v == null ? undefined : v / 100)}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{pl[i] && pl[i].n > 0 ? brl(100000 * (1 - pl[i].entrada) * pl[i].a) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={e.nota}>
          {Math.abs(pls - 1) < 1e-4 ? (
            `O mix de planos soma 100%. A entrada média recebida no ato é ${pc(out.B.P.fatorEntrada)} do preço.`
          ) : (
            <b style={{ color: "var(--ruim)" }}>O mix de planos soma {pc(pls)}: ajuste para 100%.</b>
          )}
        </p>
      </div>
      {GRUPOS.slice(3).map(grupo)}
    </>
  );
}

type Indicador = { t: string; k: keyof CenarioLot; f: (v: number | null) => string; inv?: boolean };
const MATRIZES: Indicador[] = [
  { t: "VPL à TMA (R$)", k: "vpl", f: (v) => (v == null ? "—" : ylab(v)) },
  { t: "Margem sobre o VGV nominal", k: "margem", f: (v) => pc(v) },
  { t: "TIR a.a.", k: "tirA", f: (v) => (v == null ? "—" : pc(v, 0)) },
  { t: "Exposição máxima (R$)", k: "expo", f: (v) => (v == null ? "—" : ylab(v)), inv: true },
  { t: "Captação SCP (R$)", k: "scp", f: (v) => (v == null ? "—" : ylab(v)), inv: true },
  { t: "Break-even (mês)", k: "be", f: (v) => (v == null ? "não atinge" : String(v)), inv: true },
];

function Cenarios({
  S,
  out,
  cenario,
}: {
  S: EstudoLoteamento;
  out: ResultadoLot;
  cenario: (k: "cenVenda" | "cenCusto" | "cenPreco", v: string) => void;
}) {
  if (avisos(S, out).some((x) => x.sev === "imp"))
    return <p className={e.nota}>Os 27 cenários aparecem quando houver gleba, lotes e preço.</p>;
  return (
    <>
      <p className={e.nota}>
        Cada quadro cruza velocidade de venda e custo de obra (linhas) com o preço (colunas). Toque numa célula para analisar
        aquele cenário. Cores mais fortes indicam o resultado melhor.
      </p>
      <div className={e.matriz}>
        {MATRIZES.map(({ t, k, f, inv }) => {
          const vals = out.all.map((x) => x[k] as number | null).filter((v): v is number => v != null && isFinite(v));
          const mn = Math.min(...vals);
          const mx = Math.max(...vals);
          return (
            <div key={t}>
              <h4>{t}</h4>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Venda / custo</th>
                    {EXIBIR_VARIACAO.map((i) => PRECO[i]).map((p) => (
                      <th key={p} scope="col">
                        {p === "Base" ? "Preço base" : p}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {EXIBIR_VENDA.flatMap((s) =>
                    EXIBIR_VARIACAO.map((c) => (
                      <tr key={`${s}${c}`}>
                        <th scope="row">
                          {NOMES_VENDA[s]} / {NOMES_VARIACAO[c].toLowerCase()}
                        </th>
                        {EXIBIR_VARIACAO.map((p) => {
                          const r = out.find(s, c, p);
                          const v = r[k] as number | null;
                          let w = mx > mn && v != null ? (v - mn) / (mx - mn) : 0;
                          if (inv) w = 1 - w;
                          const ativo =
                            NOMES_VENDA[s] === S.cenVenda && NOMES_VARIACAO[c] === S.cenCusto && PRECO[p] === S.cenPreco;
                          return (
                            <td key={p}>
                              <button
                                type="button"
                                className={e.celula}
                                aria-pressed={ativo}
                                title={`Venda ${NOMES_VENDA[s].toLowerCase()} · custo ${NOMES_VARIACAO[c].toLowerCase()} · preço ${PRECO[p].toLowerCase()}`}
                                style={{
                                  background: `color-mix(in srgb, #e7bc21 ${Math.round(w * 45)}%, transparent)`,
                                  color: k === "vpl" && v != null && v < 0 ? "var(--ruim)" : undefined,
                                }}
                                onClick={() => {
                                  cenario("cenVenda", NOMES_VENDA[s]);
                                  cenario("cenCusto", NOMES_VARIACAO[c]);
                                  cenario("cenPreco", PRECO[p]);
                                }}
                              >
                                {f(v)}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
    </>
  );
}

const COLUNAS_FLUXO: [string, (r: LinhaFluxo) => string][] = [
  ["Lotes vendidos", (r) => num(r.lotes, 1)],
  ["Receita contratada", (r) => brl(r.receita)],
  ["Receita do incorporador", (r) => brl(r.incorp)],
  ["Obra", (r) => brl(-r.obra)],
  ["Despesas", (r) => brl(-(r.imp + r.cob + r.com + r.mkt + r.adm + r.manut + r.pre + r.gest))],
  ["Retido do terrenista", (r) => brl(r.terrDevido - r.terrPago)],
  ["Fluxo operacional", (r) => brl(r.fluxo)],
  ["Acumulado", (r) => brl(r.acum)],
  ["Saldo SCP", (r) => brl(r.saldoSCP)],
  ["Repasse pago ao terrenista", (r) => brl(r.terrPago)],
  ["Saldo devido ao terrenista", (r) => brl(r.terrSaldo)],
  ["Fluxo do incorporador", (r) => brl(r.fluxoInc)],
];

function Fluxo({ S, out, todos, alternar }: { S: EstudoLoteamento; out: ResultadoLot; todos: boolean; alternar: () => void }) {
  if (avisos(S, out).some((x) => x.sev === "imp"))
    return <p className={e.nota}>O fluxo mensal aparece quando houver gleba, lotes e preço.</p>;
  const a = out.active;
  const ult = out.B.P.entregaUlt;
  const lim = todos ? 300 : Math.min(300, Math.max((a.be || 60) + 24, ult + 30));
  const fase = (t: number) =>
    t <= out.B.P.aprov
      ? "Aprovação"
      : t <= out.B.P.aprov + S.mesesAteObra
        ? "Lançamento"
        : t <= ult
          ? "Obra"
          : t <= ult + S.mesesTVO
            ? "Aceite"
            : "Carteira";
  return (
    <>
      <div className={e.novo} style={{ marginBottom: 12 }}>
        <button type="button" className="botao" onClick={alternar}>
          {todos ? "Mostrar só o período principal" : "Mostrar os 300 meses"}
        </button>
        <span className={e.nota} style={{ margin: 0 }}>
          Cenário em análise. Pré-obra de {brl(a.pre)}
          {out.B.P.aprov && S.aporteIncorpPre < 1
            ? `: ${pc(S.aporteIncorpPre)} no mês 0 e o restante ao longo dos ${out.B.P.aprov} meses de aprovação`
            : " no mês 0"}
          .
        </span>
      </div>
      <div className={e.rolagem}>
        <table className={e.tabela}>
          <thead>
            <tr>
              <th>Mês</th>
              <th>Fase</th>
              {COLUNAS_FLUXO.map(([c]) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {a.rows.slice(0, lim).map((r) => (
              <tr key={r.t}>
                <td>{r.t}</td>
                <td>{fase(r.t)}</td>
                {COLUNAS_FLUXO.map(([c, fn]) => (
                  <td key={c} style={{ whiteSpace: "nowrap" }}>
                    {fn(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Orcamento({
  S,
  out,
  desab,
  informar,
}: {
  S: EstudoLoteamento;
  out: ResultadoLot;
  desab: boolean;
  informar: (campo: "precoInf" | "qtdInf", code: string, v: number | undefined) => void;
}) {
  const O = out.O;
  const fr = S.fatorRegional || 1;
  return (
    <>
      <div className={e.secao}>
        <h3>Infraestrutura — orçamento detalhado</h3>
        <p className={e.nota}>
          Quantidades e preços de referência nacionais (out/2026): valide com cotação local. Digite na coluna
          &quot;informado&quot; para substituir; apague para voltar ao automático.
        </p>
        <div className={e.rolagem}>
          <table className={e.tabela}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Unid.</th>
                <th>Qtd. auto</th>
                <th>Qtd. informada</th>
                <th>Preço ref.</th>
                <th>Preço informado</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {O.items.map((i) => (
                <tr key={i.code}>
                  <td className={e.esq}>{i.nome}</td>
                  <td>{i.un}</td>
                  <td>{num(i.qAuto, 1)}</td>
                  <td>
                    <EntradaOpcional
                      rotulo={`${i.nome}: quantidade informada`}
                      dica="auto"
                      valor={S.qtdInf[i.code]}
                      desabilitado={desab}
                      aoMudar={(v) => informar("qtdInf", i.code, v)}
                    />
                  </td>
                  <td>{num(i.pRef * fr, 2)}</td>
                  <td>
                    <EntradaOpcional
                      rotulo={`${i.nome}: preço informado`}
                      dica="ref."
                      valor={S.precoInf[i.code]}
                      desabilitado={desab}
                      aoMudar={(v) => informar("precoInf", i.code, v)}
                    />
                  </td>
                  <td>{brl(i.total)}</td>
                </tr>
              ))}
              <tr>
                <td className={e.esq} colSpan={6}>
                  Administração de obra ({pc(S.pAdmObra)})
                </td>
                <td>{brl(O.adm)}</td>
              </tr>
              <tr>
                <td className={e.esq} colSpan={6}>
                  Contingência ({pc(S.pContingencia)})
                </td>
                <td>{brl(O.cont)}</td>
              </tr>
              <tr className={e.total}>
                <td colSpan={6}>Total detalhado</td>
                <td>{brl(O.detalhado)}</td>
              </tr>
              <tr>
                <td className={e.esq} colSpan={6}>
                  Total paramétrico ({brl(S.custoParam)}/m² loteável)
                </td>
                <td>{brl(O.parametrico)}</td>
              </tr>
              <tr className={e.total}>
                <td colSpan={6}>Adotado ({S.metodo})</td>
                <td>{brl(O.adotado)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className={e.nota}>
          {brl(O.adotado / Math.max(1, out.T.C21))} por lote · {brl(O.adotado / Math.max(1, out.A.ext))} por metro de via ·{" "}
          {num(O.adotado / Math.max(1, out.T.I21), 2)} R$/m² de lote.
        </p>
      </div>

      <div className={e.secao}>
        <h3>Pré-obra (parte aportada no mês 0; o restante ao longo da aprovação)</h3>
        <div className={e.rolagem}>
          <table className={e.tabela}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Unid.</th>
                <th>Qtd.</th>
                <th>Preço ref.</th>
                <th>Preço informado</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {O.pre.map((i) => (
                <tr key={i.code}>
                  <td className={e.esq}>{i.nome}</td>
                  <td>{i.un}</td>
                  <td>{num(i.q, 1)}</td>
                  <td>{num(i.pRef, 2)}</td>
                  <td>
                    <EntradaOpcional
                      rotulo={`${i.nome}: preço informado`}
                      dica="ref."
                      valor={S.precoInf[i.code]}
                      desabilitado={desab}
                      aoMudar={(v) => informar("precoInf", i.code, v)}
                    />
                  </td>
                  <td>{brl(i.total)}</td>
                </tr>
              ))}
              <tr>
                <td className={e.esq} colSpan={5}>
                  Terreno (compra), ITBI e comissão
                </td>
                <td>{brl(out.pre.total - O.preTotal)}</td>
              </tr>
              <tr className={e.total}>
                <td colSpan={5}>Total pré-obra</td>
                <td>{brl(out.pre.total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className={e.secao}>
        <h3>Custo por grupo de serviço e cronograma</h3>
        <div className={e.rolagem}>
          <table className={e.tabela}>
            <thead>
              <tr>
                <th>Grupo</th>
                <th>Custo</th>
                <th>% do total</th>
                <th>Início (% do prazo)</th>
                <th>Fim (% do prazo)</th>
              </tr>
            </thead>
            <tbody>
              {GROUPS.map((g) => (
                <tr key={g}>
                  <td>{GROUP_NAMES[g]}</td>
                  <td>{brl(O.groups[g])}</td>
                  <td>{pc(O.adotado ? O.groups[g] / O.adotado : 0)}</td>
                  <td>{pc(S.curvaObra[g][0], 0)}</td>
                  <td>{pc(S.curvaObra[g][1], 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Areas({ S, out }: { S: EstudoLoteamento; out: ResultadoLot }) {
  const A = out.A;
  const T = out.T;
  const linhas: [string, number, boolean][] = [
    ["Gleba", A.gleba, false],
    ["APP", S.app, false],
    ["Faixas non aedificandi", S.faixas, false],
    ["Remanescente não loteado", S.remanescente, false],
    ["Área loteável", A.loteavel, true],
    ["Institucional", A.inst, false],
    ["Área verde / lazer", A.verde, false],
    ["Sistema viário adotado", A.viario, false],
    ["Áreas comuns", A.comuns, false],
    ["Área de lotes", A.lotes, true],
  ];
  return (
    <div className={e.duas}>
      <div className={e.rolagem}>
        <table className={e.tabela}>
          <thead>
            <tr>
              <th>Item</th>
              <th>m²</th>
              <th>% da gleba</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(([rot, v, tot]) => (
              <tr key={rot} className={tot ? e.total : undefined}>
                <td>{rot}</td>
                <td>{num(v, 2)}</td>
                <td>{pc(A.gleba ? v / A.gleba : 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Parte
        titulo="Conferências"
        linhas={[
          ["Áreas públicas / loteável", pc(A.pctPub)],
          ["Mínimo da lei", pc(S.minPub)],
          ["Checagem", A.pubOK ? "OK" : "Abaixo do mínimo"],
          ["Extensão de vias", `${num(A.ext)} m`],
          ["Pavimento (caixa de rolamento)", `${num(A.pav)} m²`],
          ["Lotes pela geometria", num(A.lotesGeo)],
          ["Lotes na tabela", num(T.C21)],
          ["Área de lotes na tabela", `${num(T.I21)} m²`],
          ["Aproveitamento (lotes / gleba)", pc(A.gleba ? T.I21 / A.gleba : 0)],
        ]}
      />
    </div>
  );
}
