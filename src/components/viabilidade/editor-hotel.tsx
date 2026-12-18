"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, useTransition, type Dispatch, type SetStateAction } from "react";
import { criarEstudo } from "@/app/(area)/empreendimentos/[id]/viabilidade/acoes";
import type { EstudoHotel } from "@/lib/viabilidade/hotel/motor";
import { ETAPAS, ajustarSelecao, analisar, ativo, exemplo, syncMp, veredito } from "@/lib/viabilidade/hotel/premissas";
import { brl, moeda, num, pc, vezes } from "@/lib/viabilidade/formato";
import { Campo, EntradaNumero, Saida, Segmento, definir, ler, type PropsCampo, type TipoCampo } from "./campos";
import { BarraIndicadores, CabecalhoEstudo, useSalvamento } from "./estudo-base";
import { ResultadoHotel } from "./resultado-hotel";
import e from "./viabilidade.module.css";

type Props = {
  estudoId: string;
  empreendimentoId: string;
  empreendimentoNome: string;
  inicial: EstudoHotel;
  travado: boolean;
  travadoEm: string | null;
  /** Só leitura: quem participa mas não é o dono do empreendimento. */
  leitura?: boolean;
  ehAdmin: boolean;
};

const RESULTADO = 8;
const NOMES_CRONO = [
  "Projetos, licenças e taxa técnica",
  "Obra, infraestrutura e contingência",
  "FF&E (mobiliário e equipamentos)",
  "Pré-abertura",
];

export function EditorHotel({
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
  const [meu, setMeu] = useState<EstudoHotel>(inicial);
  // Exemplo aberto só para consulta: não substitui nem salva nada no estudo da pessoa.
  const [ex, setEx] = useState<EstudoHotel | null>(null);
  const S = ex ?? meu;
  const setS: Dispatch<SetStateAction<EstudoHotel>> = ex
    ? (f) => setEx((a) => (a ? (typeof f === "function" ? f(a) : f) : a))
    : setMeu;
  const [etapa, setEtapa] = useState(travado ? RESULTADO : 0);
  const painel = useRef<HTMLElement>(null);
  const router = useRouter();
  const [criando, iniciarCriacao] = useTransition();
  const [erroExemplo, setErroExemplo] = useState<string | null>(null);
  const desab = travado || ex != null;

  // Cálculo sempre pelo motor (modelo anual: rápido o bastante para recalcular a cada tecla).
  const an = useMemo(() => analisar(S), [S]);
  const { d, r, pend, bloqueado } = an;
  const salvamento = useSalvamento(estudoId, meu, inicial, travado);

  const mudar = useCallback(
    (caminho: string, v: unknown) => {
      if (desab) return;
      setMeu((a) => ajustarSelecao({ ...definir(a, caminho, v), exemplo: false }));
    },
    [desab],
  );
  /** Mudanças de estrutura (ligar módulos, linhas de tabela). */
  const alterar = (fn: (a: EstudoHotel) => EstudoHotel) => {
    if (desab) return;
    setMeu((a) => ajustarSelecao(syncMp({ ...fn(a), exemplo: false })));
  };
  /** Cenário em análise: pode trocar mesmo travado ou no exemplo (só não salva). */
  const escolher = (sel: Partial<EstudoHotel["sel"]>) => setS((a) => ({ ...a, sel: { ...a.sel, ...sel } }));
  const irPara = (i: number) => {
    setEtapa(Math.min(RESULTADO, Math.max(0, i)));
    painel.current?.scrollIntoView({ block: "start" });
  };
  const verExemplo = () => {
    setEx(exemplo());
    window.scrollTo({ top: 0 });
  };
  const novoComExemplo = () =>
    iniciarCriacao(async () => {
      setErroExemplo(null);
      const res = await criarEstudo(empreendimentoId, "hotel", "exemplo");
      if (res.ok) router.push(`/empreendimentos/${empreendimentoId}/viabilidade/${res.id}`);
      else setErroExemplo(res.erro);
    });

  const usd = S.macro.moedaInv === "usd";
  const f = (p: PropsCampo) => <Campo key={p.caminho} {...p} estudo={S} mudar={mudar} desabilitado={desab} />;
  const celula = (caminho: string, tipo: TipoCampo, dec: number, rotulo: string) => (
    <EntradaNumero
      rotulo={rotulo}
      valor={Number(ler(S, caminho)) || 0}
      tipo={tipo}
      dec={dec}
      desabilitado={desab}
      aoMudar={(v) => mudar(caminho, v)}
    />
  );
  const texto = (caminho: string, rotulo: string) => (
    <input
      className={e.textoEsq}
      type="text"
      maxLength={200}
      aria-label={rotulo}
      value={String(ler(S, caminho) ?? "")}
      disabled={desab}
      onChange={(ev) => mudar(caminho, ev.target.value)}
    />
  );
  const remover = (rotulo: string, onClick: () => void) =>
    !desab ? (
      <button type="button" className="botao" aria-label={rotulo} onClick={onClick}>
        ×
      </button>
    ) : null;
  const soma = (a: number[]) => a.reduce((x, y) => x + (y || 0), 0);
  const curva = (caminho: string, rotulo: string) => {
    const a = ler(S, caminho) as number[];
    return (
      <div className={e.rolagem}>
        <table className={e.tabela}>
          <thead>
            <tr>
              {a.map((_, i) => (
                <th key={i}>Ano {i + 1}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {a.map((_, i) => (
                <td key={i}>{celula(`${caminho}.${i}`, "pct", 0, `${rotulo}, ano ${i + 1}`)}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    );
  };
  const grade = (...defs: PropsCampo[]) => <div className={e.grade}>{defs.map(f)}</div>;

  const M = S.macro;
  const telas = [
    // 0. Projeto
    <>
      <h2>Projeto</h2>
      <p className={e.lead}>
        Estudo de hotel, resort ou pousada que fica com o investidor para gerar renda, com a opção de vender multipropriedade e
        lotes ao redor. O modelo é anual e em valores nominais: tudo o que você digita está em reais de hoje e é corrigido pela
        inflação ano a ano.
      </p>
      {S.exemplo && !desab ? (
        <div className={e.faixa}>
          <span>
            Este estudo começou pelo <b>exemplo</b> do resort Fazenda Poço Velho (CE). Altere à vontade.
          </span>
        </div>
      ) : null}
      <div className={e.grade}>
        {(
          [
            ["nome", "Nome do empreendimento"],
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
      </div>
      <div className={e.secao}>
        <h3>Prazos</h3>
        <div className={e.grade}>
          {f({
            caminho: "macro.ano1",
            rotulo: "Ano 1 do estudo",
            tipo: "ano",
            dica: "O ano em que o projeto começa (compra do terreno, projetos).",
          })}
          {f({
            caminho: "macro.impl",
            rotulo: "Anos de implantação",
            tipo: "int",
            unidade: "anos",
            dica: "Projetos, licenças e obra, até abrir. De 2 a 5 anos.",
          })}
          <Saida rotulo="Abertura do hotel" valor={`ano ${M.impl + 1} (${M.ano1 + M.impl})`} />
          <Saida
            rotulo="Ano estabilizado"
            valor={`ano ${M.impl + 3} (${M.ano1 + M.impl + 2})`}
            dica="3º ano de operação: é o ano mostrado nos indicadores de operação."
          />
          <Saida
            rotulo="Horizonte do estudo"
            valor={`${M.impl + 10} anos (até ${M.ano1 + M.impl + 9})`}
            dica="Implantação + 10 anos de operação, com venda do hotel no fim."
          />
        </div>
      </div>
      <div className={e.secao}>
        <h3>Investidor e economia</h3>
        <Segmento
          rotulo="Quem investe"
          valor={M.moedaInv}
          desabilitado={desab}
          opcoes={[
            ["brl", "Investidor brasileiro (R$)"],
            ["usd", "Investidor estrangeiro (US$)"],
          ]}
          aoEscolher={(v) => mudar("macro.moedaInv", v)}
        />
        <div className={e.grade} style={{ marginTop: 12 }}>
          {f({
            caminho: "macro.ipca",
            rotulo: "Inflação Brasil (IPCA)",
            tipo: "pct",
            unidade: "% a.a.",
            dica: "Corrige diárias, custos e o investimento ano a ano.",
          })}
          {f({
            caminho: "macro.taxaDesc",
            rotulo: "Taxa mínima de atratividade (TMA)",
            tipo: "pct",
            unidade: "% a.a.",
            dica: `O retorno mínimo que o investidor aceita${usd ? ", em dólar" : ""}. Também é a taxa do VPL.`,
          })}
          {f({
            caminho: "macro.capRate",
            rotulo: "Cap rate de saída",
            tipo: "pct",
            unidade: "% a.a.",
            dica: "Valor de venda do hotel no último ano = NOI ÷ cap rate.",
          })}
          {f({
            caminho: "macro.irGC",
            rotulo: "IR sobre ganho de capital na venda",
            tipo: "pct",
            dica: "Sobre o ganho na venda do ativo ou das quotas.",
          })}
        </div>
        {usd ? (
          <div className={e.grade} style={{ marginTop: 14 }}>
            {f({ caminho: "macro.fx0", rotulo: "Câmbio hoje", tipo: "num", unidade: "R$ por US$" })}
            {f({ caminho: "macro.infUS", rotulo: "Inflação dos EUA", tipo: "pct", unidade: "% a.a." })}
            {f({
              caminho: "macro.desv",
              rotulo: "Desvalorização extra do real",
              tipo: "pct",
              unidade: "% a.a.",
              dica: "Além da diferença de inflação. 0% = câmbio pela paridade.",
            })}
            <Saida rotulo="Câmbio projetado no último ano" valor={r ? `${num(r.fx[r.H], 2)} R$/US$` : "—"} />
            {f({
              caminho: "macro.irRem",
              rotulo: "IR sobre dividendos remetidos ao exterior",
              tipo: "pct",
              dica: "Retido na remessa de lucros ao investidor estrangeiro.",
            })}
          </div>
        ) : null}
      </div>
      {!ex ? (
        <div className={e.secao}>
          <h3>Exemplo</h3>
          <p className={e.nota} style={{ marginTop: 0 }}>
            Veja o resort Fazenda Poço Velho (CE) preenchido, com o resultado, sem mexer nos números deste estudo.
          </p>
          <button type="button" className="botao" onClick={verExemplo}>
            Ver exemplo
          </button>
        </div>
      ) : null}
    </>,

    // 1. Hospedagem
    <>
      <h2>Hospedagem</h2>
      <p className={e.lead}>
        O programa de quartos. Cada tipologia tem a sua parte no total de chaves (mix), a área, o padrão de acabamento (fator
        sobre o CUB), o mobiliário e equipamentos (FF&amp;E) e a diária de hoje.
      </p>
      {grade(
        {
          caminho: "chaves",
          rotulo: "Total de chaves",
          tipo: "int",
          unidade: "UH",
          dica: "Unidades de hospedagem que o hotel vai operar.",
        },
        {
          caminho: "cub",
          rotulo: "CUB de referência",
          tipo: "money",
          dec: 0,
          dica: "R$/m² do CUB do estado (ex.: R8-N). O custo de obra é CUB × fator.",
        },
      )}
      <div className={e.rolagem} style={{ marginTop: 16 }}>
        <table className={e.tabela}>
          <thead>
            <tr>
              <th>Tipologia</th>
              <th>Mix %</th>
              <th>UH</th>
              <th>Área priv. (m²)</th>
              <th>Fator área bruta</th>
              <th>Fator × CUB</th>
              <th>FF&amp;E por UH (R$)</th>
              <th>Diária hoje (R$)</th>
              <th>Custo de obra</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {S.tip.map((t, i) => (
              <tr key={i}>
                <td>{texto(`tip.${i}.n`, `Tipologia ${i + 1}`)}</td>
                <td>{celula(`tip.${i}.mix`, "pct", 1, "Mix")}</td>
                <td>{num(d.tip[i]?.u)}</td>
                <td>{celula(`tip.${i}.a`, "num", 1, "Área privativa")}</td>
                <td>{celula(`tip.${i}.fab`, "num", 2, "Fator de área bruta")}</td>
                <td>{celula(`tip.${i}.fcub`, "num", 2, "Fator sobre o CUB")}</td>
                <td>{celula(`tip.${i}.ffe`, "money", 0, "FF&E por UH")}</td>
                <td>{celula(`tip.${i}.diaria`, "money", 0, "Diária-base")}</td>
                <td>{moeda(d.tip[i]?.obra)}</td>
                <td>
                  {S.tip.length > 1
                    ? remover(`Remover ${t.n}`, () =>
                        alterar((a) => ({
                          ...a,
                          tip: a.tip.filter((_, j) => j !== i),
                          mp: {
                            ...a.mp,
                            preco: a.mp.preco.filter((_, j) => j !== i),
                            pA: a.mp.pA.filter((_, j) => j !== i),
                            pB: a.mp.pB.filter((_, j) => j !== i),
                          },
                        })),
                      )
                    : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!desab && S.tip.length < 20 ? (
        <button
          type="button"
          className="botao"
          style={{ marginTop: 10 }}
          onClick={() =>
            alterar((a) => ({
              ...a,
              tip: [...a.tip, { n: `Tipologia ${a.tip.length + 1}`, mix: 0, a: 0, fab: 1.2, fcub: 2.2, ffe: 0, diaria: 0 }],
            }))
          }
        >
          + tipologia
        </button>
      ) : null}
      <p className={e.nota}>
        Fator de área bruta: quanto a área construída da unidade passa da privativa (paredes, varandas, circulação própria). Fator
        × CUB: 2,2 a 3,0 para hotelaria de alto padrão.
      </p>
      <div className={e.secao}>
        <h3>Conferência</h3>
        <div className={e.grade}>
          <Saida rotulo="Soma do mix" valor={pc(d.mix, 1)} dica="Precisa dar 100%." ruim={Math.abs(d.mix - 1) > 0.0005} />
          <Saida rotulo="Unidades pelo mix" valor={`${num(d.un)} UH`} />
          <Saida rotulo="Área bruta da hospedagem" valor={`${num(d.areaBruta)} m²`} />
          <Saida rotulo="Obra da hospedagem" valor={brl(d.obraUH)} />
          <Saida rotulo="FF&E das unidades" valor={brl(d.ffeUH)} />
          <Saida rotulo="Diária média ponderada (hoje)" valor={brl(d.diariaMedia)} />
        </div>
      </div>
    </>,

    // 2. Terreno e áreas comuns
    <>
      <h2>Terreno e áreas comuns</h2>
      <p className={e.lead}>
        O terreno, os ambientes de uso comum (recepção, restaurantes, lazer, apoio) e a infraestrutura externa.
      </p>
      <div className={e.secao}>
        <h3>Terreno</h3>
        <div className={e.grade}>
          {f({ caminho: "terreno.preco", rotulo: "Preço do terreno", tipo: "money", dec: 0, dica: "Valor fixo, sem correção." })}
          {f({ caminho: "terreno.parcelas", rotulo: "Nº de parcelas", tipo: "int" })}
          {f({ caminho: "terreno.intervalo", rotulo: "Intervalo entre parcelas", tipo: "int", unidade: "meses" })}
          {f({
            caminho: "terreno.edificavel",
            rotulo: "Área edificável",
            tipo: "num",
            unidade: "m²",
            dec: 0,
            dica: "O que a legislação ou o laudo permitem construir.",
          })}
          <Saida rotulo="Área construída total" valor={`${num(d.areaConst)} m²`} />
          <Saida
            rotulo="Uso da área edificável"
            valor={d.ocupTerreno > 0 ? pc(d.ocupTerreno, 1) : "—"}
            ruim={d.ocupTerreno > 1}
          />
        </div>
      </div>
      <div className={e.secao}>
        <h3>Áreas comuns, lazer e apoio</h3>
        <div className={e.rolagem}>
          <table className={e.tabela}>
            <thead>
              <tr>
                <th>Ambiente</th>
                <th>Área (m²)</th>
                <th>Fator × CUB</th>
                <th>Custo</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {S.comuns.map((c, i) => (
                <tr key={i}>
                  <td>{texto(`comuns.${i}.n`, "Ambiente")}</td>
                  <td>{celula(`comuns.${i}.area`, "num", 0, "Área")}</td>
                  <td>{celula(`comuns.${i}.fcub`, "num", 2, "Fator × CUB")}</td>
                  <td>{moeda((c.area || 0) * (c.fcub || 0) * S.cub)}</td>
                  <td>
                    {S.comuns.length > 1
                      ? remover(`Remover ${c.n}`, () => alterar((a) => ({ ...a, comuns: a.comuns.filter((_, j) => j !== i) })))
                      : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!desab && S.comuns.length < 40 ? (
          <button
            type="button"
            className="botao"
            style={{ marginTop: 10 }}
            onClick={() => alterar((a) => ({ ...a, comuns: [...a.comuns, { n: "Novo ambiente", area: 0, fcub: 2 }] }))}
          >
            + ambiente
          </button>
        ) : null}
      </div>
      <div className={e.secao}>
        <h3>Infraestrutura e amenidades externas</h3>
        <div className={e.rolagem}>
          <table className={e.tabela}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Valor (R$ de hoje)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {S.infra.map((c, i) => (
                <tr key={i}>
                  <td>{texto(`infra.${i}.n`, "Item")}</td>
                  <td>{celula(`infra.${i}.v`, "money", 0, "Valor")}</td>
                  <td>
                    {S.infra.length > 1
                      ? remover(`Remover ${c.n}`, () => alterar((a) => ({ ...a, infra: a.infra.filter((_, j) => j !== i) })))
                      : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!desab && S.infra.length < 40 ? (
          <button
            type="button"
            className="botao"
            style={{ marginTop: 10 }}
            onClick={() => alterar((a) => ({ ...a, infra: [...a.infra, { n: "Novo item", v: 0 }] }))}
          >
            + item
          </button>
        ) : null}
      </div>
      <div className={e.secao}>
        <h3>Conferência</h3>
        <div className={e.grade}>
          <Saida rotulo="Área comum" valor={`${num(d.areaComum)} m²`} />
          <Saida rotulo="Obra das áreas comuns" valor={brl(d.obraComum)} />
          <Saida rotulo="Infraestrutura" valor={brl(d.infra)} />
        </div>
      </div>
    </>,

    // 3. Investimento
    <>
      <h2>Investimento</h2>
      <p className={e.lead}>
        O que falta para fechar o investimento (CAPEX) e em que ano cada parte é paga. Os valores são de hoje; o estudo corrige
        cada ano pela inflação.
      </p>
      {grade(
        { caminho: "capex.ffeComum", rotulo: "FF&E das áreas comuns e cozinhas", tipo: "money", dec: 0 },
        {
          caminho: "capex.proj",
          rotulo: "Projetos, licenças e gerenciamento",
          tipo: "pct",
          dec: 1,
          dica: "% da obra (hospedagem + comuns + infraestrutura).",
        },
        {
          caminho: "capex.preAb",
          rotulo: "Pré-abertura por chave",
          tipo: "money",
          dec: 0,
          dica: "Contratação, treinamento, marketing de abertura.",
        },
        {
          caminho: "capex.taxaTec",
          rotulo: "Taxa técnica da bandeira por chave",
          tipo: "money",
          dec: 0,
          dica: "Zero se não houver bandeira.",
        },
        { caminho: "capex.cont", rotulo: "Contingência", tipo: "pct", dec: 1, dica: "% de obra + FF&E." },
      )}
      <div className={e.secao}>
        <h3>Cronograma de desembolso (% por ano)</h3>
        <div className={e.rolagem}>
          <table className={e.tabela}>
            <thead>
              <tr>
                <th>Item</th>
                {[1, 2, 3, 4, 5].map((y) => (
                  <th key={y}>Ano {y}</th>
                ))}
                <th>Soma</th>
              </tr>
            </thead>
            <tbody>
              {S.capex.crono.map((row, i) => (
                <tr key={i}>
                  <td className={e.esq}>{NOMES_CRONO[i]}</td>
                  {row.map((_, y) => (
                    <td key={y}>{celula(`capex.crono.${i}.${y}`, "pct", 0, `${NOMES_CRONO[i]}, ano ${y + 1}`)}</td>
                  ))}
                  <td>
                    <b style={Math.abs(soma(row) - 1) > 0.0005 ? { color: "var(--ruim)" } : undefined}>{pc(soma(row), 0)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={e.nota}>
          Cada linha precisa somar 100%. A abertura é no ano {M.impl + 1}: o desembolso deve terminar até o ano {M.impl}.
        </p>
      </div>
      <div className={e.secao}>
        <h3>Composição do investimento (R$ de hoje)</h3>
        <div className={e.duas}>
          <div className={e.parte}>
            <dl>
              {(
                [
                  ["Obra — hospedagem", d.cx.obraUH],
                  ["Obra — áreas comuns", d.cx.obraComum],
                  ["Infraestrutura e amenidades", d.cx.infra],
                  ["FF&E — unidades", d.cx.ffeUH],
                  ["FF&E — áreas comuns", d.cx.ffeComum],
                  ["Projetos, licenças e gerenciamento", d.cx.projetos],
                  ["Pré-abertura", d.cx.preAb],
                  ["Taxa técnica da bandeira", d.cx.taxaTec],
                  ["Contingência", d.cx.cont],
                ] as [string, number][]
              ).map(([a, v]) => (
                <div key={a} style={{ display: "contents" }}>
                  <dt>{a}</dt>
                  <dd>{brl(v)}</dd>
                </div>
              ))}
              <dt>
                <b>CAPEX total, sem terreno</b>
              </dt>
              <dd>
                <b>{brl(d.capex)}</b>
              </dd>
            </dl>
          </div>
          <div className={e.grade}>
            <Saida rotulo="CAPEX por chave" valor={S.chaves > 0 ? brl(d.capex / S.chaves) : "—"} />
            <Saida rotulo="Terreno + CAPEX (hoje)" valor={brl(d.capex + (S.terreno.preco || 0))} />
          </div>
        </div>
      </div>
    </>,

    // 4. Operação
    <>
      <h2>Operação</h2>
      <p className={e.lead}>
        Como o hotel opera depois de aberto. Dois cenários lado a lado: Base (conservador) e Superior (posicionamento mais forte).
        A ocupação sobe em rampa nos dois primeiros anos.
      </p>
      <div className={e.rolagem}>
        <table className={e.tabela}>
          <thead>
            <tr>
              <th>Premissa</th>
              <th>Base</th>
              <th>Superior</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["occ", "Ocupação estabilizada", "pct", 1],
                ["fat", "Fator sobre a diária-base", "num", 2],
                ["ab", "Alimentos e bebidas (% da hospedagem)", "pct", 1],
                ["out", "Outras receitas (% da hospedagem)", "pct", 1],
                ["custos", "Custos operacionais (% da receita bruta)", "pct", 1],
              ] as [string, string, TipoCampo, number][]
            ).map(([k, rot, tipo, dec]) => (
              <tr key={k}>
                <td className={e.esq}>{rot}</td>
                <td>{celula(`op.${k}.0`, tipo, dec, `${rot}, base`)}</td>
                <td>{celula(`op.${k}.1`, tipo, dec, `${rot}, superior`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={e.nota}>
        Custos operacionais: folha, alimentos, energia, manutenção, vendas e administração. 55% a 60% da receita equivale a uma
        margem operacional (GOP) de 35% a 40%.
      </p>
      <div className={e.secao}>
        <h3>Comum aos dois cenários</h3>
        {grade(
          { caminho: "op.ramp1", rotulo: "Ocupação no 1º ano", tipo: "pct", dec: 0, dica: "% da estabilizada." },
          { caminho: "op.ramp2", rotulo: "Ocupação no 2º ano", tipo: "pct", dec: 0, dica: "% da estabilizada." },
          { caminho: "op.dias", rotulo: "Dias vendidos por ano", tipo: "int" },
          {
            caminho: "op.b1",
            rotulo: "Taxa básica da bandeira",
            tipo: "pct",
            dec: 1,
            dica: "% da receita líquida. Zero sem bandeira.",
          },
          { caminho: "op.b2", rotulo: "Taxa de incentivo da bandeira", tipo: "pct", dec: 1, dica: "% do GOP." },
          { caminho: "op.ffe", rotulo: "Reserva de reposição de FF&E", tipo: "pct", dec: 1, dica: "% da receita líquida." },
          {
            caminho: "op.seg",
            rotulo: "Seguros, IPTU e custos do proprietário",
            tipo: "pct",
            dec: 2,
            dica: "% do investimento corrigido, ao ano.",
          },
          { caminho: "op.irpj", rotulo: "IRPJ + CSLL", tipo: "pct", dec: 1, dica: "Lucro real." },
          { caminho: "op.dep1", rotulo: "Depreciação de edificações e infra", tipo: "pct", unidade: "% a.a.", dec: 1 },
          { caminho: "op.dep2", rotulo: "Depreciação de FF&E", tipo: "pct", unidade: "% a.a.", dec: 1 },
        )}
      </div>
      <div className={e.secao}>
        <h3>Tributos sobre consumo (reforma tributária)</h3>
        {grade(
          { caminho: "trib.cbs", rotulo: "CBS — alíquota de referência", tipo: "pct", dec: 1 },
          { caminho: "trib.ibs", rotulo: "IBS — alíquota de referência", tipo: "pct", dec: 1 },
          { caminho: "trib.red", rotulo: "Redução da hotelaria", tipo: "pct", dec: 0 },
          { caminho: "trib.iss", rotulo: "ISS atual", tipo: "pct", dec: 1, dica: "Some ao longo da transição." },
          { caminho: "trib.ini", rotulo: "Primeiro ano da transição do IBS", tipo: "ano" },
          { caminho: "trib.pleno", rotulo: "Ano do IBS pleno", tipo: "ano" },
          { caminho: "trib.compras", rotulo: "Compras com crédito de IBS/CBS", tipo: "pct", dec: 0, dica: "% da receita bruta." },
          {
            caminho: "trib.credCapex",
            rotulo: "Crédito embutido no investimento",
            tipo: "pct",
            dec: 0,
            dica: "% do CAPEX pago, usado para abater o imposto.",
          },
        )}
        <p className={e.nota}>Confirme a tributação com o contador e os números de operação com uma operadora ou bandeira.</p>
      </div>
    </>,

    // 5. Multipropriedade
    <>
      <h2>Multipropriedade</h2>
      <p className={e.lead}>
        Venda de frações de tempo (cotas) das unidades, com clube de férias. O estudo compara dois formatos: <b>2A</b>, todas as
        unidades em cotas, e <b>2B</b>, híbrido: parte em cotas e parte mantida como hotel.
      </p>
      <Segmento
        rotulo="Analisar multipropriedade?"
        valor={S.mp.on ? "1" : "0"}
        desabilitado={desab}
        opcoes={[
          ["0", "Não"],
          ["1", "Sim — cenários 2A e 2B"],
        ]}
        aoEscolher={(v) => alterar((a) => ({ ...a, mp: { ...a.mp, on: v === "1" } }))}
      />
      {!S.mp.on ? (
        <p className={e.nota}>Desligada: o resultado mostra só o hotel de renda.</p>
      ) : (
        <>
          <div className={e.secao}>
            <h3>Cotas por tipologia</h3>
            <div className={e.grade} style={{ marginBottom: 12 }}>
              {f({ caminho: "mp.cotas", rotulo: "Cotas por unidade", tipo: "int", dica: "26 cotas = 2 semanas por ano cada." })}
            </div>
            <div className={e.rolagem}>
              <table className={e.tabela}>
                <thead>
                  <tr>
                    <th>Tipologia</th>
                    <th>UH</th>
                    <th>Preço da cota (hoje, R$)</th>
                    <th>% vendido 2A</th>
                    <th>% vendido 2B</th>
                  </tr>
                </thead>
                <tbody>
                  {S.tip.map((t, i) => (
                    <tr key={i}>
                      <td>{t.n}</td>
                      <td>{num(d.tip[i]?.u)}</td>
                      <td>{celula(`mp.preco.${i}`, "money", 0, `${t.n}: preço da cota`)}</td>
                      <td>{celula(`mp.pA.${i}`, "pct", 0, `${t.n}: % vendido 2A`)}</td>
                      <td>{celula(`mp.pB.${i}`, "pct", 0, `${t.n}: % vendido 2B`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={e.grade} style={{ marginTop: 12 }}>
              <Saida rotulo="Vendido em 2A" valor={r ? `${num(r.sc.c2a.vendidas)} UH · ${num(r.sc.c2a.cotas)} cotas` : "—"} />
              <Saida rotulo="Vendido em 2B" valor={r ? `${num(r.sc.c2b.vendidas)} UH · ${num(r.sc.c2b.cotas)} cotas` : "—"} />
            </div>
          </div>
          <div className={e.secao}>
            <h3>Venda e recebimento</h3>
            {grade(
              { caminho: "mp.com", rotulo: "Comissão de venda", tipo: "pct", dec: 1 },
              { caminho: "mp.mkt", rotulo: "Marketing e sala de vendas", tipo: "pct", dec: 1 },
              { caminho: "mp.dist", rotulo: "Distrato e inadimplência", tipo: "pct", dec: 1, dica: "% do recebido." },
              { caminho: "trib.ret", rotulo: "RET da multipropriedade", tipo: "pct", dec: 1, dica: "% do recebido." },
              { caminho: "mp.ent", rotulo: "Entrada", tipo: "pct", dec: 0 },
              { caminho: "mp.prazo", rotulo: "Prazo do saldo", tipo: "int", unidade: "anos" },
              { caminho: "mp.juros", rotulo: "Juros sobre o saldo", tipo: "pct", unidade: "% a.a. + IPCA", dec: 1 },
              {
                caminho: "mp.clube",
                rotulo: "Margem anual do clube por cota",
                tipo: "money",
                dec: 0,
                dica: "Taxa de manutenção líquida que fica com o operador.",
              },
            )}
          </div>
          <div className={e.secao}>
            <h3>Curva de vendas das cotas (% por ano)</h3>
            {curva("mp.curva", "Vendas das cotas")}
            <p className={e.nota}>
              Soma: <b>{pc(soma(S.mp.curva), 0)}</b> (precisa dar 100%).
            </p>
          </div>
        </>
      )}
    </>,

    // 6. Expansão
    <>
      <h2>Expansão</h2>
      <p className={e.lead}>
        Condomínio de lotes na área edificável que sobra fora do hotel, com acesso aos serviços e ao lazer. O terreno já está pago
        no investimento principal, então a venda dos lotes ajuda a pagar o hotel.
      </p>
      <Segmento
        rotulo="Incluir expansão de lotes?"
        valor={S.exp.on ? "1" : "0"}
        desabilitado={desab}
        opcoes={[
          ["0", "Não"],
          ["1", "Sim"],
        ]}
        aoEscolher={(v) =>
          alterar((a) => ({ ...a, exp: { ...a.exp, on: v === "1" }, sel: v === "1" ? { ...a.sel, exp: true } : a.sel }))
        }
      />
      {S.exp.on ? (
        <>
          <div className={e.secao}>
            <h3>Áreas</h3>
            <div className={e.grade}>
              {f({ caminho: "exp.areaResort", rotulo: "Área ocupada pelo hotel", tipo: "num", unidade: "m²", dec: 0 })}
              <Saida
                rotulo="Área bruta da expansão"
                valor={r ? `${num(r.exp.areaBruta)} m²` : "—"}
                dica="Área edificável − área do hotel."
              />
              {f({
                caminho: "exp.comuns",
                rotulo: "Vias, verdes e institucionais",
                tipo: "pct",
                dec: 0,
                dica: "% da área bruta.",
              })}
              <Saida rotulo="Área vendável" valor={r ? `${num(r.exp.areaVend)} m²` : "—"} />
            </div>
          </div>
          <div className={e.secao}>
            <h3>Lotes</h3>
            <div className={e.rolagem}>
              <table className={e.tabela}>
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th>Lote médio (m²)</th>
                    <th>Nº de lotes</th>
                    <th>Preço hoje (R$/m²)</th>
                  </tr>
                </thead>
                <tbody>
                  {S.exp.lotes.map((_, i) => (
                    <tr key={i}>
                      <td>{texto(`exp.lotes.${i}.n`, "Tipo")}</td>
                      <td>{celula(`exp.lotes.${i}.area`, "num", 0, "Lote médio")}</td>
                      <td>{celula(`exp.lotes.${i}.qtd`, "int", 0, "Nº de lotes")}</td>
                      <td>{celula(`exp.lotes.${i}.preco`, "money", 0, "Preço por m²")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={e.grade} style={{ marginTop: 12 }}>
              <Saida rotulo="Total de lotes" valor={r ? num(r.exp.lotes) : "—"} />
              <Saida rotulo="VGV dos lotes (hoje)" valor={r ? moeda(r.exp.vgv26) : "—"} />
            </div>
          </div>
          <div className={e.secao}>
            <h3>Urbanização e venda</h3>
            {grade(
              { caminho: "exp.urb", rotulo: "Urbanização", tipo: "money", dec: 0, dica: "R$/m² de área bruta." },
              { caminho: "exp.proj", rotulo: "Projetos e licenças", tipo: "pct", dec: 1, dica: "% da urbanização." },
              { caminho: "exp.cont", rotulo: "Contingência", tipo: "pct", dec: 1, dica: "% da urbanização." },
              { caminho: "exp.com", rotulo: "Comissão", tipo: "pct", dec: 1 },
              { caminho: "exp.mkt", rotulo: "Marketing e stand", tipo: "pct", dec: 1 },
              { caminho: "exp.ret", rotulo: "RET", tipo: "pct", dec: 1, dica: "% do recebido." },
              { caminho: "exp.dist", rotulo: "Distrato e inadimplência", tipo: "pct", dec: 1 },
              { caminho: "exp.ent", rotulo: "Entrada", tipo: "pct", dec: 0 },
              { caminho: "exp.prazo", rotulo: "Prazo do saldo", tipo: "int", unidade: "anos" },
              { caminho: "exp.juros", rotulo: "Juros sobre o saldo", tipo: "pct", unidade: "% a.a. + IPCA", dec: 1 },
            )}
          </div>
          <div className={e.secao}>
            <h3>Vendas de lotes (% por ano)</h3>
            {curva("exp.vendas", "Vendas de lotes")}
            <p className={e.nota}>
              Soma: <b>{pc(soma(S.exp.vendas), 0)}</b>.
            </p>
          </div>
          <div className={e.secao}>
            <h3>Obra de urbanização (% por ano)</h3>
            {curva("exp.obra", "Obra de urbanização")}
            <p className={e.nota}>
              Soma: <b>{pc(soma(S.exp.obra), 0)}</b>.
            </p>
          </div>
          <details className={e.secao}>
            <summary style={{ cursor: "pointer", fontWeight: 700 }}>
              Fase 2 (opcional): casas prontas e residências com marca
            </summary>
            <div style={{ marginTop: 12 }}>
              {grade(
                { caminho: "exp.casasPct", rotulo: "Lotes vendidos com casa pronta", tipo: "pct", dec: 0 },
                { caminho: "exp.casaArea.0", rotulo: "Casa no lote premium", tipo: "num", unidade: "m²", dec: 0 },
                { caminho: "exp.casaArea.1", rotulo: "Casa no lote padrão", tipo: "num", unidade: "m²", dec: 0 },
                { caminho: "exp.casaArea.2", rotulo: "Casa no lote compacto", tipo: "num", unidade: "m²", dec: 0 },
                {
                  caminho: "exp.casaPreco",
                  rotulo: "Preço da casa, sem o lote",
                  tipo: "money",
                  dec: 0,
                  dica: "R$/m² construído.",
                },
                { caminho: "exp.casaCusto", rotulo: "Custo de obra da casa", tipo: "money", dec: 0, dica: "R$/m²." },
                { caminho: "exp.casaProj", rotulo: "Projetos e contingência da casa", tipo: "pct", dec: 1 },
                { caminho: "exp.casaMkt", rotulo: "Marketing adicional da casa", tipo: "pct", dec: 1 },
              )}
            </div>
            <div style={{ marginTop: 14 }}>
              <Segmento
                rotulo="Trocar os lotes compactos por residências com marca?"
                valor={S.exp.resOn ? "1" : "0"}
                desabilitado={desab}
                opcoes={[
                  ["0", "Não"],
                  ["1", "Sim"],
                ]}
                aoEscolher={(v) => mudar("exp.resOn", v === "1" ? 1 : 0)}
              />
            </div>
            {S.exp.resOn ? (
              <>
                <div style={{ marginTop: 12 }}>
                  {grade(
                    { caminho: "exp.resN", rotulo: "Residências", tipo: "int", unidade: "un." },
                    { caminho: "exp.resArea", rotulo: "Área privativa média", tipo: "num", unidade: "m²", dec: 0 },
                    { caminho: "exp.resPreco", rotulo: "Preço", tipo: "money", dec: 0, dica: "R$/m² privativo." },
                    { caminho: "exp.resFator", rotulo: "Área construída ÷ privativa", tipo: "num", dec: 2 },
                    { caminho: "exp.resCusto", rotulo: "Custo de obra", tipo: "money", dec: 0, dica: "R$/m² construído." },
                    { caminho: "exp.resProj", rotulo: "Projetos e contingência", tipo: "pct", dec: 1 },
                    { caminho: "exp.resCom", rotulo: "Comissão", tipo: "pct", dec: 1 },
                    { caminho: "exp.resMkt", rotulo: "Marketing", tipo: "pct", dec: 1 },
                    { caminho: "exp.resTrib", rotulo: "Tributos sobre o recebido", tipo: "pct", dec: 1 },
                    { caminho: "exp.resDist", rotulo: "Distrato e inadimplência", tipo: "pct", dec: 1 },
                  )}
                </div>
                <p className={e.nota}>Vendas das residências (% por ano)</p>
                {curva("exp.resVendas", "Vendas das residências")}
                <p className={e.nota}>Obra das residências (% por ano)</p>
                {curva("exp.resObra", "Obra das residências")}
              </>
            ) : null}
          </details>
        </>
      ) : null}
    </>,

    // 7. Financiamento
    <>
      <h2>Financiamento</h2>
      <p className={e.lead}>
        Dívida de longo prazo para a implantação: um percentual do terreno + investimento, desembolsado ano a ano (uma tranche por
        ano), com carência e amortização. Deixe 0% para estudar só com capital próprio.
      </p>
      {grade({
        caminho: "div.pct",
        rotulo: "Parcela do terreno + investimento financiada",
        tipo: "pct",
        dec: 1,
        dica: "0% = sem dívida.",
      })}
      {S.div.pct > 0 ? (
        <>
          <div style={{ marginTop: 14 }}>
            <Segmento
              rotulo="Moeda da dívida"
              valor={S.div.moeda}
              desabilitado={desab}
              opcoes={[
                ["brl", "Reais"],
                ["usd", "Dólar"],
              ]}
              aoEscolher={(v) => mudar("div.moeda", v)}
            />
          </div>
          <div className={e.grade} style={{ marginTop: 12 }}>
            {f({
              caminho: "div.juros",
              rotulo: "Juros",
              tipo: "pct",
              unidade: "% a.a.",
              dica: S.div.moeda === "usd" ? "Em dólar." : "Em reais.",
            })}
            {f({
              caminho: "div.ultimo",
              rotulo: "Último ano de desembolso",
              tipo: "int",
              dica: "Normalmente o último ano da implantação.",
            })}
            {f({
              caminho: "div.car",
              rotulo: "Carência de cada tranche",
              tipo: "int",
              unidade: "anos",
              dica: "Contada do desembolso.",
            })}
            {f({
              caminho: "div.prazo",
              rotulo: "Amortização de cada tranche",
              tipo: "int",
              unidade: "anos",
              dica: "Após a carência. O saldo que sobrar é quitado na venda, no último ano.",
            })}
            <Segmento
              rotulo="Juros durante a obra"
              valor={S.div.cap ? "1" : "0"}
              desabilitado={desab}
              opcoes={[
                ["1", "Capitalizados"],
                ["0", "Pagos todo ano"],
              ]}
              aoEscolher={(v) => mudar("div.cap", v === "1" ? 1 : 0)}
            />
            {f({
              caminho: "div.sweep",
              rotulo: "Amortização extra com o caixa das vendas",
              tipo: "pct",
              dec: 0,
              dica: "Só nos cenários de multipropriedade (cash sweep).",
            })}
            {f({ caminho: "div.fee", rotulo: "Taxa de captação", tipo: "pct", dec: 1, dica: "% do valor desembolsado." })}
            {f({
              caminho: "div.gu",
              rotulo: "IR sobre juros remetidos (gross-up)",
              tipo: "pct",
              dec: 1,
              dica: "Quando o credor é estrangeiro. 0% se nacional.",
            })}
            <Saida
              rotulo="Dívida contratada (renda base)"
              valor={r ? moeda(r.sc.c1b.div.contratada, S.div.moeda === "usd") : "—"}
            />
          </div>
        </>
      ) : null}
    </>,

    // 8. Resultado
    <ResultadoHotel key="res" S={S} an={an} escolher={escolher} irPara={irPara} />,
  ];

  const ok = !bloqueado && r != null;
  const at = ok ? ativo(S, r) : null;
  const vd = veredito(S, an);
  const selo = bloqueado
    ? { c: "warn" as const, h: `${pend.filter((x) => x.sev === "imp").length} pendência(s)` }
    : { c: vd.c, h: vd.h };
  const desligada = (i: number) => (i === 5 && !S.mp.on) || (i === 6 && !S.exp.on) || (i === 7 && !(S.div.pct > 0));

  return (
    <div className={e.raiz}>
      <CabecalhoEstudo
        estudoId={estudoId}
        empreendimentoId={empreendimentoId}
        empreendimentoNome={empreendimentoNome}
        tipoRotulo="Hotel"
        titulo={meu.nome}
        travado={travado}
        travadoEm={travadoEm}
        leitura={leitura}
        ehAdmin={ehAdmin}
        salvamento={salvamento}
        textoTravado="Os números estão congelados para consulta. Use os botões de cenário para ver como o resultado muda. Para testar outras premissas, use Duplicar."
      />
      {ex ? (
        <div className={e.faixa} role="status">
          <span>
            Você está vendo o <b>exemplo do resort Fazenda Poço Velho</b>, só para consulta. Os números do seu estudo continuam
            guardados.
            {erroExemplo ? <b className={e.salvoErro}> {erroExemplo}</b> : null}
          </span>
          <span className={e.novo}>
            <button type="button" className="botao botao-primario" onClick={() => setEx(null)}>
              Voltar ao meu estudo
            </button>
            <button type="button" className="botao" disabled={criando} onClick={novoComExemplo}>
              {criando ? "Criando…" : "Criar estudo novo com este exemplo"}
            </button>
          </span>
        </div>
      ) : null}

      <div className={e.layout}>
        <nav className={e.etapas} aria-label="Etapas do estudo">
          {ETAPAS.map((nome, i) => {
            const imp = pend.filter((x) => x.st === i && x.sev === "imp").length;
            const off = desligada(i);
            const classe =
              i === RESULTADO ? (bloqueado ? e.pontoAtencao : e.pontoOk) : off ? e.ponto : imp ? e.pontoAtencao : e.pontoOk;
            const marca = i === RESULTADO ? (bloqueado ? "!" : "✓") : off ? "–" : imp ? "!" : "✓";
            return (
              <div key={nome} style={{ display: "contents" }}>
                {i === RESULTADO ? <div className={e.separador} /> : null}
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
          {etapa < RESULTADO ? (
            <div className={e.navegacao}>
              <button type="button" className="botao" disabled={etapa === 0} onClick={() => irPara(etapa - 1)}>
                ← Voltar
              </button>
              <button type="button" className="botao botao-primario" onClick={() => irPara(etapa + 1)}>
                {etapa === RESULTADO - 1 ? "Ver resultado" : "Continuar"} →
              </button>
            </div>
          ) : null}
        </main>
      </div>

      <BarraIndicadores
        itens={[
          ["Investimento (hoje)", moeda(d.capex + (S.terreno.preco || 0)), false],
          ["Por chave", S.chaves > 0 ? moeda(d.capex / S.chaves) : "—", false],
          ["NOI estabilizado", at ? moeda(at.sc.noiEstab) : "—", false],
          ["TIR do projeto", at ? pc(at.ind.tirProj, 1) : "—", false],
          [
            `TIR investidor${usd ? " US$" : ""}`,
            at ? pc(at.ind.tir, 1) : "—",
            Boolean(at && at.ind.tir != null && at.ind.tir < M.taxaDesc),
          ],
          ["Múltiplo", at ? vezes(at.ind.mult) : "—", false],
        ]}
        selo={selo}
        botao={{
          rotulo: etapa === RESULTADO ? "Ajustar premissas" : "Ver resultado",
          aoClicar: () => irPara(etapa === RESULTADO ? 0 : RESULTADO),
        }}
      />
    </div>
  );
}
