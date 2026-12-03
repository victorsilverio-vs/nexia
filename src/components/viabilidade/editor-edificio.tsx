"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { apagarEstudo, duplicarEstudo, salvarEstudo, travarEstudo } from "@/app/(area)/empreendimentos/[id]/viabilidade/acoes";
import { indiceCenario, matriz27, type Cenario } from "@/lib/viabilidade/edificio/motor";
import {
  ETAPAS,
  custoBase,
  exemplo,
  pendencias,
  premissas,
  totais,
  vazio,
  veredito,
  type Estudo,
} from "@/lib/viabilidade/edificio/premissas";
import { brl, mi, num, pc } from "@/lib/viabilidade/formato";
import { Campo, EntradaNumero, Saida, Segmento, definir, type PropsCampo } from "./campos";
import { CLASSE_SELO, ResultadoEdificio, type Metrica } from "./resultado-edificio";
import e from "./viabilidade.module.css";

type Props = {
  estudoId: string;
  empreendimentoId: string;
  empreendimentoNome: string;
  inicial: Estudo;
  travado: boolean;
  travadoEm: string | null;
  ehAdmin: boolean;
};

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export function EditorEdificio({ estudoId, empreendimentoId, empreendimentoNome, inicial, travado, travadoEm, ehAdmin }: Props) {
  const router = useRouter();
  const [S, setS] = useState<Estudo>(inicial);
  const [etapa, setEtapa] = useState(travado ? 6 : 0);
  const [metrica, setMetrica] = useState<Metrica>("lucro");
  const [msgAcao, setMsgAcao] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const painel = useRef<HTMLElement>(null);
  const desab = travado;

  // ---------- cálculo (sempre pelo motor; o cenário escolhido não recalcula os 27) ----------
  const base = useMemo(() => {
    const t = totais(S);
    const P = premissas(S);
    const pend = pendencias(S);
    const bloqueado = pend.some((x) => x.sev === "imp");
    let m27 = null;
    try {
      if (t.areaVenda > 0 && t.preco > 0 && P.custoObraBase > 0) m27 = matriz27(P);
    } catch {
      m27 = null;
    }
    return { t, P, pend, bloqueado, m27 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S.tip, S.terreno, S.area, S.obra, S.custos, S.vendas, S.capital]);
  const { t, P, pend, bloqueado, m27 } = base;
  const r = m27 ? m27[indiceCenario(S.sel)] : null;

  // ---------- salvamento automático, em fila (um de cada vez, sempre a versão mais nova) ----------
  const [salvo, setSalvo] = useState<{ dados: Estudo; em: string | null }>({ dados: inicial, em: null });
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const pendente = !travado && S !== salvo.dados;
  const ultimo = useRef(S);
  const fila = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    ultimo.current = S;
    if (travado || S === salvo.dados) return;
    const timer = setTimeout(() => {
      fila.current = fila.current.then(async () => {
        if (ultimo.current !== S) return; // uma mudança mais nova já agendou outro salvamento
        setSalvando(true);
        const res = await salvarEstudo(estudoId, S).catch(() => ({
          ok: false as const,
          erro: "Sem conexão. Vamos tentar de novo na próxima alteração.",
        }));
        setSalvando(false);
        if (res.ok) {
          setSalvo({ dados: S, em: res.salvoEm });
          setErroSalvar(null);
        } else setErroSalvar(res.erro);
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [S, estudoId, travado, salvo.dados]);

  useEffect(() => {
    const aviso = (ev: BeforeUnloadEvent) => {
      if (pendente || salvando) ev.preventDefault();
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [pendente, salvando]);

  const mudar = useCallback(
    (caminho: string, v: unknown) => {
      if (travado) return;
      setS((atual) => ({ ...definir(atual, caminho, v), exemplo: atual.exemplo && caminho === "nome" }));
    },
    [travado],
  );
  const irPara = (i: number) => {
    setEtapa(Math.min(6, Math.max(0, i)));
    painel.current?.scrollIntoView({ block: "start" });
  };
  const escolherCenario = (c: Cenario) => setS((atual) => ({ ...atual, sel: c }));

  const f = (p: PropsCampo) => <Campo key={p.caminho} {...p} estudo={S} mudar={mudar} desabilitado={desab} />;

  // ---------- ações do topo ----------
  const acao = (fn: () => Promise<{ ok: boolean; erro?: string }>, depois?: () => void, confirmar?: string) => {
    if (confirmar && !window.confirm(confirmar)) return;
    setMsgAcao(null);
    iniciar(async () => {
      const res = await fn();
      if (!res.ok) setMsgAcao(res.erro ?? "Não deu certo. Tente de novo.");
      else depois?.();
    });
  };

  const statusEtapa = (i: number) => {
    if (i === 0) return S.nome ? "ok" : "";
    const l = pend.filter((x) => x.st === i);
    return l.some((x) => x.sev === "imp") ? "warn" : "ok";
  };

  const vd = bloqueado ? null : r ? veredito(S, r, false) : null;
  const somaPolitica = S.vendas.entrada + S.vendas.parcelas + S.vendas.reforcos + S.vendas.chaves + S.vendas.pos;
  const pe = S.terreno;
  const temPermuta = pe.forma !== "compra";
  const fisica = pe.perm.tipo === "fisica";

  const telas = [
    // 0. Projeto
    <>
      <h2>Projeto</h2>
      <p className={e.lead}>
        Dê um nome ao estudo. As telas seguintes pedem produto, terreno, obra, vendas e capital, nessa ordem. Os indicadores
        aparecem na faixa de baixo e mudam enquanto você digita.
      </p>
      {S.exemplo && !desab ? (
        <div className={e.faixa}>
          <span>
            Este é um <b>exemplo</b> com os números do edifício ECO. Altere à vontade ou comece do zero.
          </span>
          <button type="button" className="botao" onClick={() => setS({ ...vazio(), nome: empreendimentoNome })}>
            Começar do zero
          </button>
        </div>
      ) : null}
      <div className={e.grade}>
        {(
          [
            ["nome", "Nome do estudo"],
            ["local", "Localização"],
            ["resp", "Responsável"],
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
        <div className={e.campo}>
          <label htmlFor="f-mes">Mês de início do estudo</label>
          <div className={e.entrada}>
            <input
              id="f-mes"
              type="month"
              value={S.mesBase}
              disabled={desab}
              onChange={(ev) => mudar("mesBase", ev.target.value)}
            />
          </div>
          <div className={e.dica}>O mês 1 do cronograma. Todas as datas partem dele.</div>
        </div>
      </div>
      {!desab ? (
        <div className={e.secao}>
          <h3>Recomeçar</h3>
          <p className={e.nota} style={{ marginTop: 0 }}>
            Para testar outra hipótese sem perder esta, use <b>Duplicar</b> no topo da página.
          </p>
          <div className={e.novo}>
            <button
              type="button"
              className="botao"
              onClick={() => window.confirm("Trocar tudo pelos números do exemplo ECO?") && setS(exemplo())}
            >
              Carregar exemplo
            </button>
            <button
              type="button"
              className="botao"
              onClick={() => window.confirm("Apagar todos os números e começar em branco?") && setS({ ...vazio(), nome: S.nome })}
            >
              Começar em branco
            </button>
          </div>
        </div>
      ) : null}
    </>,

    // 1. Produto
    <>
      <h2>Produto</h2>
      <p className={e.lead}>
        Liste cada tipo de unidade. O VGV (valor geral de vendas) é área privativa × preço por m² × unidades. A permuta com o dono
        do terreno é definida na tela Terreno.
      </p>
      <div className={e.rolagem}>
        <table className={e.tabela}>
          <thead>
            <tr>
              <th>Tipo</th>
              <th>Unidades</th>
              <th>Área privativa (m²)</th>
              <th>Preço (R$/m²)</th>
              <th>VGV</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {S.tip.map((row, i) => (
              <tr key={i}>
                <td style={{ minWidth: 150 }}>
                  <div className={e.entrada}>
                    <input
                      type="text"
                      maxLength={80}
                      aria-label={`Tipo, linha ${i + 1}`}
                      value={row.n}
                      disabled={desab}
                      onChange={(ev) => mudar(`tip.${i}.n`, ev.target.value)}
                    />
                  </div>
                </td>
                {(
                  [
                    ["u", "int", 0, "Unidades"],
                    ["a", "num", 2, "Área privativa"],
                    ["p", "money", 0, "Preço por m²"],
                  ] as const
                ).map(([k, tipo, dec, rot]) => (
                  <td key={k} style={{ minWidth: 100 }}>
                    <div className={e.entrada}>
                      <EntradaNumero
                        valor={row[k]}
                        tipo={tipo}
                        dec={dec}
                        rotulo={`${rot}, linha ${i + 1}`}
                        desabilitado={desab}
                        aoMudar={(v) => mudar(`tip.${i}.${k}`, v)}
                      />
                    </div>
                  </td>
                ))}
                <td style={{ whiteSpace: "nowrap" }}>{brl((row.u || 0) * (row.a || 0) * (row.p || 0))}</td>
                <td>
                  {!desab && S.tip.length > 1 ? (
                    <button
                      type="button"
                      className={e.botaoTexto}
                      aria-label={`Remover linha ${i + 1}`}
                      onClick={() => setS((a) => ({ ...a, tip: a.tip.filter((_, j) => j !== i) }))}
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
      {!desab && S.tip.length < 50 ? (
        <div style={{ marginTop: 10 }}>
          <button
            type="button"
            className="botao"
            onClick={() =>
              setS((a) => ({
                ...a,
                tip: [
                  ...a.tip,
                  { n: `Tipologia ${a.tip.length + 1}`, u: 0, a: 0, p: a.tip.length ? a.tip[a.tip.length - 1].p : 0, perm: 0 },
                ],
              }))
            }
          >
            + tipologia
          </button>
        </div>
      ) : null}
      <div className={e.secao}>
        <h3>Área construída</h3>
        <p className={e.nota} style={{ marginTop: 0 }}>
          Escolha o que é mais fácil para você informar. As duas formas chegam ao mesmo resultado.
        </p>
        <Segmento
          rotulo="Como informar"
          valor={S.area.modo}
          desabilitado={desab}
          opcoes={[
            ["total", "Área total construída"],
            ["comum", "Área comum"],
          ]}
          aoEscolher={(am) =>
            setS((a) => {
              const tt = totais(a);
              const area =
                am === "comum"
                  ? { ...a.area, comum: Math.max(0, Math.round((a.area.total - tt.areaTot) * 100) / 100) }
                  : { ...a.area, total: Math.round((tt.areaTot + (a.area.comum || 0)) * 100) / 100 };
              return { ...a, area: { ...area, modo: am } };
            })
          }
        />
        <div className={e.grade} style={{ marginTop: 10 }}>
          {S.area.modo === "total"
            ? f({
                caminho: "area.total",
                rotulo: "Área total construída",
                tipo: "num",
                unidade: "m²",
                dec: 2,
                dica: "Privativa + circulação, hall, lazer, garagens e demais áreas comuns.",
              })
            : f({
                caminho: "area.comum",
                rotulo: "Área comum",
                tipo: "num",
                unidade: "m²",
                dec: 2,
                dica: "Tudo o que não é privativo: circulação, hall, lazer, garagens.",
              })}
          <Saida
            rotulo={S.area.modo === "total" ? "Área comum (calculada)" : "Área total construída (calculada)"}
            valor={S.area.modo === "total" ? (t.areaConst > 0 ? `${num(t.areaComum, 2)} m²` : "—") : `${num(t.areaConst, 2)} m²`}
          />
          <Saida
            rotulo="Aproveitamento"
            valor={t.aprov > 0 ? pc(t.aprov, 1) : "—"}
            dica="Área privativa ÷ área total construída."
          />
        </div>
      </div>
      <div className={e.secao}>
        <h3>Conferência</h3>
        <div className={e.grade}>
          <Saida rotulo="Área privativa total" valor={`${num(t.areaTot, 1)} m²`} />
          <Saida rotulo="Área total construída" valor={t.areaConst > 0 ? `${num(t.areaConst, 2)} m²` : "—"} />
          <Saida rotulo="VGV bruto" valor={brl(t.vgvBruto)} dica="Todas as unidades, antes de qualquer permuta." />
          <Saida rotulo="Preço médio por m²" valor={t.preco > 0 ? `${brl(t.preco)}/m²` : "—"} />
          <Saida rotulo="Ticket médio por unidade" valor={t.un - t.perm > 0 ? brl(t.vgvLiq / (t.un - t.perm)) : "—"} />
        </div>
      </div>
    </>,

    // 2. Terreno
    <>
      <h2>Terreno</h2>
      <p className={e.lead}>
        Como o terreno entra no negócio? Você pode comprar, pagar com permuta (o dono recebe parte do empreendimento) ou combinar
        os dois.
      </p>
      <Segmento
        rotulo="Forma de aquisição"
        valor={pe.forma}
        desabilitado={desab}
        opcoes={[
          ["permuta", "Só permuta"],
          ["compra", "Só compra"],
          ["mista", "Compra + permuta"],
        ]}
        aoEscolher={(v) => mudar("terreno.forma", v)}
      />
      {temPermuta ? (
        <div className={e.secao}>
          <h3>Permuta com o dono do terreno</h3>
          <div className={e.escolhas}>
            <Segmento
              rotulo="Tipo de permuta"
              valor={pe.perm.tipo}
              desabilitado={desab}
              opcoes={[
                ["fisica", "Física (unidades)"],
                ["financeira", "Financeira (dinheiro)"],
              ]}
              aoEscolher={(v) => mudar("terreno.perm.tipo", v)}
            />
            {fisica ? (
              <Segmento
                rotulo="Como informar"
                valor={pe.perm.modo}
                desabilitado={desab}
                opcoes={[
                  ["unidades", "Por unidades"],
                  ["pct", "Por porcentagem"],
                ]}
                aoEscolher={(v) => mudar("terreno.perm.modo", v)}
              />
            ) : null}
          </div>
          {fisica && pe.perm.modo === "unidades" ? (
            <>
              <p className={e.nota}>
                Marque quantas unidades de cada tipo vão para o dono do terreno. Elas saem do que você vende e a porcentagem
                equivalente aparece abaixo.
              </p>
              <div className={e.rolagem}>
                <table className={e.tabela}>
                  <thead>
                    <tr>
                      <th>Tipo</th>
                      <th>Unidades</th>
                      <th>Permutadas</th>
                      <th>VGV entregue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {S.tip.map((row, i) => (
                      <tr key={i}>
                        <td>{row.n}</td>
                        <td>{num(row.u || 0)}</td>
                        <td style={{ width: 130 }}>
                          <div className={e.entrada}>
                            <EntradaNumero
                              valor={row.perm || 0}
                              tipo="int"
                              dec={0}
                              rotulo={`Unidades permutadas de ${row.n}`}
                              desabilitado={desab}
                              aoMudar={(v) => mudar(`tip.${i}.perm`, v)}
                            />
                          </div>
                        </td>
                        <td>{brl(Math.min(row.perm || 0, row.u || 0) * (row.a || 0) * (row.p || 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : fisica ? (
            <div className={e.grade} style={{ marginTop: 12 }}>
              {f({
                caminho: "terreno.perm.pct",
                rotulo: "Porcentagem do VGV entregue em unidades",
                tipo: "pct",
                dec: 2,
                dica: "Ex.: 12,5. Essa parte do VGV sai do que você vende, no mesmo preço médio.",
              })}
            </div>
          ) : (
            <>
              <p className={e.nota}>
                Na permuta financeira você vende 100% das unidades. A cada recebimento, a porcentagem abaixo vai para o dono do
                terreno, já descontados impostos e corretagem proporcionais.
              </p>
              <div className={e.grade}>
                {f({
                  caminho: "terreno.perm.pct",
                  rotulo: "Porcentagem do VGV repassada ao terrenista",
                  tipo: "pct",
                  dec: 2,
                  dica: "Ex.: 15. Sobre tudo o que você receber.",
                })}
                {f({
                  caminho: "terreno.perm.desc",
                  rotulo: "Descontar a taxa de incorporação proporcional do terrenista?",
                  tipo: "sel",
                  opcoes: [
                    ["nao", "Não — só imposto e corretagem"],
                    ["sim", "Sim — ele também paga a taxa"],
                  ],
                  dica: "Sim: a taxa de administração/incorporação (tela Obra e custos) também é descontada da parte dele.",
                })}
              </div>
            </>
          )}
        </div>
      ) : null}
      <div className={e.secao}>
        <h3>Custos do terreno</h3>
        <div className={e.grade}>
          {pe.forma !== "permuta"
            ? f({
                caminho: "terreno.compra",
                rotulo: "Valor da compra",
                tipo: "money",
                dec: 0,
                dica: "Pago no início, com o seu capital ou captado.",
              })
            : null}
          {f({ caminho: "terreno.itbi", rotulo: "ITBI, registro e escritura", tipo: "money", dec: 0 })}
          {f({ caminho: "terreno.outorga", rotulo: "Outorga onerosa", tipo: "money", dec: 0 })}
          {f({ caminho: "terreno.comissao", rotulo: "Comissão sobre a compra do terreno", tipo: "money", dec: 0 })}
          {f({
            caminho: "terreno.vp",
            rotulo: "Valor de mercado do terreno hoje",
            tipo: "money",
            dec: 0,
            dica: "Só serve para medir quanto o terrenista ganha com a permuta. Use laudo ou valor negociado.",
          })}
        </div>
      </div>
      <div className={e.secao}>
        <h3>Conferência</h3>
        <div className={e.grade}>
          {temPermuta ? (
            fisica ? (
              <>
                <Saida rotulo="Permuta em unidades (VGV entregue ao dono)" valor={brl(t.vgvPerm)} />
                <Saida rotulo="Área entregue ao dono" valor={`${num(t.areaPerm, 1)} m²`} />
                <Saida rotulo="Equivale a (% do VGV)" valor={pc(t.pctPerm, 2)} />
              </>
            ) : (
              <>
                <Saida rotulo="Repasse ao terrenista (% do VGV)" valor={pc(t.pctPerm, 2)} />
                <Saida
                  rotulo="Repasse total estimado"
                  valor={r ? brl(r.repasse) : "—"}
                  dica="No cenário em análise, em valores nominais."
                />
              </>
            )
          ) : null}
          <Saida
            rotulo="Custo pré-obra total"
            valor={brl(P.preObra)}
            dica="Terreno, taxas, projetos, ITBI, outorga e comissão."
          />
        </div>
      </div>
    </>,

    // 3. Obra e custos
    <>
      <h2>Obra e custos</h2>
      <p className={e.lead}>
        Custo da construção e as despesas do projeto. Os percentuais já vêm com valores comuns de mercado; ajuste os seus.
      </p>
      <div className={e.secao} style={{ marginTop: 0 }}>
        <h3>Obra</h3>
        <div className={e.grade}>
          <Saida
            rotulo="Área total construída"
            valor={t.areaConst > 0 ? `${num(t.areaConst, 2)} m²` : "—"}
            dica="Vem da tela Produto."
          />
          {f({
            caminho: "obra.custoPriv",
            rotulo: "Custo por m² da área privativa",
            tipo: "money",
            dec: 0,
            dica: "Construção das unidades.",
          })}
          {f({
            caminho: "obra.custoComum",
            rotulo: "Custo por m² da área comum",
            tipo: "money",
            dec: 0,
            dica: "Pode ser menor ou maior que o da privativa.",
          })}
          {f({
            caminho: "obra.extra",
            rotulo: "Custo extra: lazer, mobiliário e equipamentos",
            tipo: "money",
            dec: 0,
            dica: "Valor total, somado ao custo da obra (além da infraestrutura).",
          })}
          <Saida rotulo="Custo da obra (cenário base)" valor={brl(custoBase(S, t))} dica="Privativa + comum + extra." />
          {f({ caminho: "obra.prazo", rotulo: "Prazo da obra", tipo: "int", unidade: "meses", dec: 0 })}
          {f({
            caminho: "obra.lanc",
            rotulo: "Duração do lançamento",
            tipo: "int",
            unidade: "meses",
            dec: 0,
            dica: "Antes da obra começar. A obra inicia no mês seguinte.",
          })}
          <Saida rotulo="Entrega das chaves" valor={`mês ${P.lanc + P.obra}`} />
          {f({
            caminho: "obra.varOt",
            rotulo: "Custo reduzido (variação)",
            tipo: "pct",
            dec: 1,
            dica: "Negativo = obra mais barata.",
          })}
          {f({
            caminho: "obra.varPe",
            rotulo: "Custo aumentado (variação)",
            tipo: "pct",
            dec: 1,
            dica: "Positivo = obra mais cara.",
          })}
        </div>
      </div>
      <div className={e.secao}>
        <h3>Despesas fixas</h3>
        <div className={e.grade}>
          {f({ caminho: "custos.projetos", rotulo: "Projetos", tipo: "money", dec: 0 })}
          {f({
            caminho: "custos.taxas",
            rotulo: "Registro, cartório e jurídico (valor fixo)",
            tipo: "money",
            dec: 0,
            dica: "Pago no início. Despesas gerais em % do VGV ficam mais abaixo.",
          })}
          {f({ caminho: "custos.infra", rotulo: "Infraestrutura", tipo: "money", dec: 0 })}
        </div>
      </div>
      <div className={e.secao}>
        <h3>Percentuais</h3>
        <div className={e.grade}>
          {f({ caminho: "custos.mkt", rotulo: "Marketing", tipo: "pct", dec: 2, dica: "% do VGV." })}
          {f({
            caminho: "custos.mktLanc",
            rotulo: "Marketing gasto no lançamento",
            tipo: "pct",
            dec: 0,
            dica: "O restante vai no período seguinte, de igual duração.",
          })}
          {f({
            caminho: "custos.taxasPct",
            rotulo: "Taxas e custos gerais",
            tipo: "pct",
            dec: 2,
            dica: "% do VGV, diluídas até a entrega. Ex.: despesas administrativas.",
          })}
          {f({
            caminho: "custos.taxaAdm",
            rotulo: "Taxa de incorporação (administração)",
            tipo: "pct",
            dec: 2,
            dica: "% do VGV, diluída até a entrega.",
          })}
          {f({ caminho: "custos.admObra", rotulo: "Administração de obra", tipo: "pct", dec: 2, dica: "% do custo da obra." })}
          {f({ caminho: "custos.corret", rotulo: "Corretagem", tipo: "pct", dec: 2, dica: "% do VGV vendido." })}
          {f({ caminho: "custos.imp", rotulo: "Impostos sobre a receita", tipo: "pct", dec: 2, dica: "Ex.: RET 4%." })}
          {f({
            caminho: "custos.fundoPos",
            rotulo: "Fundo pós-obra (assistência técnica)",
            tipo: "pct",
            dec: 2,
            dica: "% do custo da obra, pago na entrega.",
          })}
        </div>
      </div>
    </>,

    // 4. Vendas
    <>
      <h2>Vendas</h2>
      <p className={e.lead}>
        Quão rápido você vende e como o comprador paga. O estudo calcula as três velocidades de uma vez, e você escolhe qual olhar
        na tela de resultado.
      </p>
      <div className={e.secao} style={{ marginTop: 0 }}>
        <h3>Velocidade: meses até vender 100%</h3>
        <div className={e.grade}>
          {f({ caminho: "vendas.durLento", rotulo: "Venda lenta", tipo: "int", unidade: "meses", dec: 0 })}
          {f({ caminho: "vendas.durBase", rotulo: "Venda base", tipo: "int", unidade: "meses", dec: 0 })}
          {f({ caminho: "vendas.durRapido", rotulo: "Venda rápida", tipo: "int", unidade: "meses", dec: 0 })}
          {f({
            caminho: "vendas.varPreco",
            rotulo: "Variação de preço (otimista / pessimista)",
            tipo: "pct",
            dec: 1,
            dica: "Aplicada ao preço de todas as unidades.",
          })}
        </div>
      </div>
      <div className={e.secao}>
        <h3>Política de pagamento do comprador</h3>
        <div className={e.grade}>
          {f({ caminho: "vendas.entrada", rotulo: "Entrada (no mês da venda)", tipo: "pct", dec: 1 })}
          {f({ caminho: "vendas.parcelas", rotulo: "Parcelas mensais durante a obra", tipo: "pct", dec: 1 })}
          {f({ caminho: "vendas.reforcos", rotulo: "Reforços anuais", tipo: "pct", dec: 1 })}
          {f({ caminho: "vendas.chaves", rotulo: "Chaves", tipo: "pct", dec: 1 })}
          {f({ caminho: "vendas.pos", rotulo: "Pós-chaves (parcelado)", tipo: "pct", dec: 1 })}
          <Saida rotulo="Soma (precisa dar 100%)" valor={pc(somaPolitica, 1)} ruim={Math.abs(somaPolitica - 1) > 0.0005} />
        </div>
        <div className={e.grade} style={{ marginTop: 14 }}>
          {f({
            caminho: "vendas.posMeses",
            rotulo: "Parcelas do pós-chaves",
            tipo: "int",
            unidade: "meses",
            dec: 0,
            dica: "Contadas a partir do mês seguinte à entrega.",
          })}
          {f({ caminho: "vendas.ipca", rotulo: "IPCA estimado", tipo: "pct", unidade: "% a.m.", dec: 2 })}
          {f({ caminho: "vendas.atualiz", rotulo: "Atualização fixa", tipo: "pct", unidade: "% a.m.", dec: 2 })}
        </div>
      </div>
    </>,

    // 5. Capital
    <>
      <h2>Capital</h2>
      <p className={e.lead}>
        De onde vem o dinheiro da obra. O investidor SCP entra primeiro; quando a obra chega ao percentual definido, o Fundo ou
        banco assume. O caixa que sobra fica retido até pagar os dois.
      </p>
      <div className={e.secao} style={{ marginTop: 0 }}>
        <h3>Incorporador</h3>
        <div className={e.grade}>
          {f({
            caminho: "capital.aporteEf",
            rotulo: "Parte do custo pré-obra paga com o seu dinheiro",
            tipo: "pct",
            dec: 0,
            dica: "100% = tudo sai do seu caixa. Menos que isso: o resto é captado.",
          })}
          <Saida rotulo="Seu capital aportado" valor={brl(P.preObra * P.aporteEf)} />
          {f({
            caminho: "capital.tma",
            rotulo: "TMA (taxa mínima de atratividade)",
            tipo: "pct",
            unidade: "% a.a.",
            dec: 2,
            dica: "O retorno mínimo anual que você aceita. Usada no VPL e na MTIR.",
          })}
        </div>
      </div>
      <div className={e.secao}>
        <h3>Investidor SCP</h3>
        <div className={e.grade}>
          {f({
            caminho: "capital.scpJuros",
            rotulo: "Juros do SCP",
            tipo: "pct",
            unidade: "% a.m.",
            dec: 2,
            dica: "Capitalizados todo mês.",
          })}
          {f({ caminho: "capital.scpPrazo", rotulo: "Prazo máximo", tipo: "int", unidade: "meses", dec: 0 })}
          {f({
            caminho: "capital.scpContagem",
            rotulo: "Como o prazo é contado",
            tipo: "sel",
            opcoes: [
              ["1o", "Do 1º aporte"],
              ["cada", "De cada aporte"],
            ],
            dica: "Do 1º aporte: todo o SCP vence junto. De cada aporte: cada aporte vence N meses depois de entrar.",
          })}
          {f({
            caminho: "capital.quitar",
            rotulo: "Fundo quita o SCP assim que entra?",
            tipo: "sel",
            opcoes: [
              ["nao", "Não — SCP corre até o prazo"],
              ["sim", "Sim — quita na entrada do Fundo"],
            ],
            dica: "Sim reduz os juros do SCP. Não mede o custo do investidor pelo prazo cheio.",
          })}
          {f({
            caminho: "capital.scpCarencia",
            rotulo: "Carência para devolver com sobra de caixa",
            tipo: "int",
            unidade: "mês",
            dec: 0,
            dica: 'Só vale com contagem "Do 1º aporte".',
          })}
          <Saida rotulo="Vencimento do SCP (contagem do 1º aporte)" valor={`mês ${1 + Math.round(P.scpPrazo)}`} />
        </div>
      </div>
      <div className={e.secao}>
        <h3>Fundo / banco</h3>
        <div className={e.grade}>
          {f({
            caminho: "capital.fundoJuros",
            rotulo: "Juros",
            tipo: "pct",
            unidade: "% a.m.",
            dec: 2,
            dica: "Pagos todo mês, em caixa.",
          })}
          {f({ caminho: "capital.fundoLimite", rotulo: "Limite de captação", tipo: "money", dec: 0 })}
          {f({ caminho: "capital.pctFundo", rotulo: "Entra quando a obra chega a", tipo: "pct", unidade: "% físico", dec: 0 })}
          {f({ caminho: "capital.fundoCarencia", rotulo: "Começa a amortizar no mês", tipo: "int", dec: 0 })}
        </div>
      </div>
      <div className={e.secao}>
        <h3>Conferência (cenário escolhido no resultado)</h3>
        <div className={e.grade}>
          <Saida rotulo="Mês em que o Fundo entra" valor={r?.mesFundo ? `mês ${r.mesFundo}` : "—"} />
          <Saida rotulo="Mês em que o SCP é quitado" valor={r?.mesQuitSCP ? `mês ${r.mesQuitSCP}` : "—"} />
          <Saida rotulo="TMA mensal equivalente" valor={`${pc(Math.pow(1 + S.capital.tma, 1 / 12) - 1, 2)} ao mês`} />
        </div>
      </div>
    </>,

    // 6. Resultado
    <ResultadoEdificio
      key="res"
      S={S}
      t={t}
      P={P}
      pend={pend}
      bloqueado={bloqueado}
      m27={m27}
      metrica={metrica}
      setMetrica={setMetrica}
      escolherCenario={escolherCenario}
      irPara={irPara}
    />,
  ];

  const ok = !bloqueado && r;
  const selo = bloqueado
    ? { c: "warn" as const, h: `${pend.filter((x) => x.sev === "imp").length} pendência(s)` }
    : vd
      ? { c: vd.c, h: vd.h }
      : { c: "warn" as const, h: "—" };

  return (
    <div className={e.raiz}>
      <Link href={`/empreendimentos/${empreendimentoId}`} className={e.botaoTexto} style={{ fontSize: 14 }}>
        ← {empreendimentoNome}
      </Link>
      <div className={e.topo}>
        <div>
          <div className={e.marca}>Estudo de viabilidade · Edifício</div>
          <h1 className={e.titulo}>{S.nome || "Estudo sem nome"}</h1>
        </div>
        <div className={e.acoesTopo}>
          {!travado ? (
            erroSalvar ? (
              <span className={e.salvoErro} role="status">
                {erroSalvar}
              </span>
            ) : (
              <span className={e.salvo} role="status">
                {pendente || salvando ? "Salvando…" : salvo.em ? `Salvo às ${hora(salvo.em)}` : "Salvo"}
              </span>
            )
          ) : null}
          <button
            type="button"
            className="botao"
            disabled={ocupado || pendente || salvando}
            onClick={() => {
              setMsgAcao(null);
              iniciar(async () => {
                const res = await duplicarEstudo(estudoId);
                if (res.ok) router.push(`/empreendimentos/${res.empreendimentoId}/viabilidade/${res.id}`);
                else setMsgAcao(res.erro);
              });
            }}
          >
            Duplicar
          </button>
          {!travado ? (
            <button
              type="button"
              className="botao"
              disabled={ocupado}
              onClick={() =>
                acao(
                  () => apagarEstudo(estudoId),
                  () => router.push(`/empreendimentos/${empreendimentoId}`),
                  "Apagar este estudo? Não dá para desfazer.",
                )
              }
            >
              Apagar
            </button>
          ) : null}
          {ehAdmin ? (
            <button
              type="button"
              className="botao botao-primario"
              disabled={ocupado || pendente || salvando}
              onClick={() =>
                acao(
                  () => travarEstudo(estudoId, !travado),
                  () => router.refresh(),
                  travado
                    ? "Destravar o estudo? Quem participa volta a poder editar."
                    : "Travar o estudo? Os números ficam congelados para consulta.",
                )
              }
            >
              {travado ? "Destravar" : "Travar estudo"}
            </button>
          ) : null}
        </div>
      </div>
      {msgAcao ? (
        <p className={e.salvoErro} role="alert">
          {msgAcao}
        </p>
      ) : null}
      {travado ? (
        <div className={e.aviso}>
          <b>
            Estudo travado
            {travadoEm ? ` em ${new Date(travadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : ""}.
          </b>{" "}
          Os números estão congelados para consulta. Use os cenários (venda, custo de obra e preço) para ver como o resultado
          muda. Para testar outras premissas, use Duplicar.
        </div>
      ) : null}

      <div className={e.layout}>
        <nav className={e.etapas} aria-label="Etapas do estudo">
          {ETAPAS.map((nome, i) => {
            const st = i < 6 ? statusEtapa(i) : "";
            const imp = pend.filter((x) => x.st === i && x.sev === "imp").length;
            const classe =
              i === 6
                ? bloqueado
                  ? e.pontoAtencao
                  : e.pontoOk
                : st === "ok"
                  ? e.pontoOk
                  : st === "warn"
                    ? e.pontoAtencao
                    : e.ponto;
            const marca = i === 6 ? (bloqueado ? "!" : "✓") : st === "ok" ? "✓" : st === "warn" ? "!" : String(i + 1);
            return (
              <div key={nome} style={{ display: "contents" }}>
                {i === 6 ? <div className={e.separador} /> : null}
                <button
                  type="button"
                  className={e.etapa}
                  aria-current={i === etapa ? "step" : undefined}
                  onClick={() => irPara(i)}
                >
                  <span className={classe}>{marca}</span>
                  <span>
                    {nome}
                    {imp ? <small className={e.contagem}> ({imp})</small> : null}
                  </span>
                </button>
              </div>
            );
          })}
        </nav>
        <main className={e.painel} ref={painel}>
          {telas[etapa]}
          {etapa < 6 ? (
            <div className={e.navegacao}>
              <button type="button" className="botao" disabled={etapa === 0} onClick={() => irPara(etapa - 1)}>
                ← Voltar
              </button>
              <button type="button" className="botao botao-primario" onClick={() => irPara(etapa + 1)}>
                {etapa === 5 ? "Ver resultado" : "Continuar"} →
              </button>
            </div>
          ) : null}
        </main>
      </div>

      <div className={e.barra}>
        <div className={e.barraDentro}>
          {(
            [
              ["VGV líquido", mi(t.vgvLiq), false],
              ["Custo da obra", mi(P.custoObraBase), false],
              ["Lucro", ok ? mi(r.lucro) : "—", Boolean(ok && r.lucro < 0)],
              ["Margem", ok ? pc(r.margem, 1) : "—", false],
              ["VPL", ok ? mi(r.vpl) : "—", Boolean(ok && r.vpl < 0)],
              ["TIR a.a.", ok ? pc(r.tirA, 1) : "—", false],
              ["Pico de dívida", ok ? mi(r.picoExp) : "—", false],
            ] as const
          ).map(([rot, v, neg]) => (
            <div key={rot} className={e.indicador}>
              <span>{rot}</span>
              <b className={neg ? e.negativo : undefined}>{v}</b>
            </div>
          ))}
          <span className={e.espaco} />
          <span className={CLASSE_SELO[selo.c]}>{selo.h}</span>
          <button type="button" className="botao botao-primario" onClick={() => irPara(etapa === 6 ? 1 : 6)}>
            {etapa === 6 ? "Ajustar premissas" : "Ver resultado"}
          </button>
        </div>
      </div>
    </div>
  );
}
