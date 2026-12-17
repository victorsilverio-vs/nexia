"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import {
  apagarEstudoMercado,
  decidirEstudoMercado,
  enviarEstudoMercado,
  salvarEstudoMercado,
  sugerirConclusao,
} from "@/app/(area)/empreendimentos/[id]/mercado/acoes";
import {
  SECAO,
  demandaPorTipologia,
  diferencaParaMediana,
  estoque,
  perguntas,
  validarProduto,
  pagamentoTipico,
  pendencias,
  precoM2,
  resumoDaOferta,
  somaPagamento,
  fechaCem,
  velocidadeMensal,
  vendido,
  type Estatistica,
} from "@/lib/mercado/calculo";
import {
  COMPRAS,
  ESTAGIOS,
  MAX_CONCORRENTES,
  MAX_PRODUTOS,
  MODOS,
  PADROES,
  PROJETO,
  SITUACAO_TERRENO,
  TIPOLOGIAS_MERCADO,
  USOS,
  concorrenteVazio,
  novoId,
  produtoPensadoVazio,
  recomendacaoVazia,
  type Concorrente,
  type EstudoMercado,
  type ProdutoPensado,
  type Recomendacao,
} from "@/lib/mercado/estudo";
import { brl, num, pc } from "@/lib/viabilidade/formato";
import { Saida } from "@/components/viabilidade/campos";
import { useSalvamento } from "@/components/viabilidade/estudo-base";
import e from "@/components/viabilidade/viabilidade.module.css";
import m from "./mercado.module.css";
import { NumCampo, SelCampo, TextoCampo } from "./campos-mercado";
import { AnexosPartida, EstudosContratados, PainelTarefas, pedirIA, useTarefasIA } from "./ia-mercado";
import { TelaAnalise } from "./analise-mercado";
import { trazerAnalise } from "@/lib/mercado/ia-aplicar";
import type { ResultadoAnalise } from "@/lib/mercado/ia-analise";

export type StatusMercado = "em_elaboracao" | "enviado" | "devolvido" | "aprovado";

type Props = {
  estudoId: string;
  empreendimentoId: string;
  empreendimentoNome: string;
  inicial: EstudoMercado;
  status: StatusMercado;
  parecer: string | null;
  enviadoEm: string | null;
  decididoEm: string | null;
  ehAdmin: boolean;
  /** Só leitura: quem participa mas não é o dono do empreendimento. */
  leitura?: boolean;
  hoje: string;
  /** Tipologias do cadastro do empreendimento (rótulos), para orientar o ponto de partida. */
  cadastroTipologias?: string[];
  /** A IA está configurada no servidor (sem ela, tudo segue à mão). */
  iaDisponivel?: boolean;
  /** Para onde volta o link do topo (a pesquisa preliminar volta para a lista, não para o empreendimento). */
  voltar?: { href: string; rotulo: string };
};

const ETAPAS = [
  "Ponto de partida",
  "Análise da IA",
  "Região e público",
  "Concorrentes",
  "Preço",
  "Como paga",
  "Demanda",
  "Respostas",
  "Conclusão",
  "Enviar",
];
const RESPOSTAS = SECAO.respostas;

const dataBR = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "");
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

const opcoesDe = (o: Record<string, string>, vazio = "Escolha…"): [string, string][] => [["", vazio], ...Object.entries(o)];

const faixa = (s: Estatistica | null | undefined, f: (v: number) => string) =>
  s ? (s.n > 1 ? `${f(s.min)} a ${f(s.max)}` : f(s.min)) : "—";

// ---------- editor ----------

export function EditorMercado({
  estudoId,
  empreendimentoId,
  empreendimentoNome,
  inicial,
  status,
  parecer,
  enviadoEm,
  decididoEm,
  ehAdmin,
  leitura = false,
  hoje,
  cadastroTipologias = [],
  iaDisponivel = false,
  voltar,
}: Props) {
  const router = useRouter();
  const [S, setS] = useState<EstudoMercado>(inicial);
  const [etapa, setEtapa] = useState(status === "aprovado" || (status === "enviado" && !ehAdmin) ? RESPOSTAS : 0);
  const [aberto, setAberto] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const [textoParecer, setTextoParecer] = useState(parecer ?? "");
  const painel = useRef<HTMLElement>(null);

  // Editável: em elaboração ou devolvido; enviado, só o admin ajusta. Aprovado, ninguém.
  const editavel = !leitura && (status === "em_elaboracao" || status === "devolvido" || (ehAdmin && status === "enviado"));
  const desab = !editavel;
  const salvamento = useSalvamento(estudoId, S, inicial, !editavel, salvarEstudoMercado);
  const salvandoAlgo = salvamento.pendente || salvamento.salvando;
  const tarefas = useTarefasIA(estudoId);
  const [pedindo, setPedindo] = useState(false);
  const rodandoTarefa = (tipo: string, alvo: string | null = null) =>
    tarefas.tarefas.some((t) => t.status === "rodando" && t.tipo === tipo && (alvo === null || t.alvo === alvo));
  const pedirAIA = async (
    tipo: "ler_estudo" | "buscar_concorrentes" | "analisar_mercado",
    alvo: string | null,
    aviso: string,
  ) => {
    setMsg(null);
    setPedindo(true);
    const erro = await pedirIA(estudoId, tipo, alvo, S, tarefas);
    setPedindo(false);
    setMsg(erro ? { ok: false, t: erro } : { ok: true, t: aviso });
  };

  // A análise da IA chega direto: quem edita traz para o estudo assim que fica pronta.
  const aplicadas = useRef(new Set<string>());
  const { tarefas: listaTarefas, encerrar } = tarefas;
  useEffect(() => {
    if (!editavel) return;
    const pronta = listaTarefas.find(
      (t) => t.tipo === "analisar_mercado" && t.status === "pronta" && !aplicadas.current.has(t.id),
    );
    if (!pronta) return;
    aplicadas.current.add(pronta.id);
    const r = pronta.resultado as ResultadoAnalise | null;
    if (r && typeof r === "object" && "analise" in r) {
      setS((s) => trazerAnalise(s, r, hoje));
      setMsg({ ok: true, t: "A análise da IA chegou. Veja em Análise da IA." });
    }
    void encerrar(pronta.id);
  }, [listaTarefas, editavel, encerrar, hoje]);

  const calc = useMemo(() => {
    const oferta = resumoDaOferta(S.concorrentes, hoje);
    return {
      oferta,
      est: estoque(S.concorrentes),
      pag: pagamentoTipico(S.concorrentes),
      pend: pendencias(S),
      perguntas: perguntas(S, hoje),
      demanda: demandaPorTipologia(S.concorrentes, hoje),
    };
  }, [S, hoje]);
  const graves = calc.pend.filter((p) => p.grave);

  const irPara = (i: number) => {
    setEtapa(Math.min(ETAPAS.length - 1, Math.max(0, i)));
    painel.current?.scrollIntoView({ block: "start" });
  };
  const muda = (f: (s: EstudoMercado) => EstudoMercado) => {
    if (!desab) setS(f);
  };
  const mudaConc = (id: string, f: (c: Concorrente) => Concorrente) =>
    muda((s) => ({ ...s, concorrentes: s.concorrentes.map((c) => (c.id === id ? f(c) : c)) }));
  const mudaProd = (id: string, f: (p: Recomendacao) => Recomendacao) =>
    muda((s) => ({ ...s, conclusao: { ...s.conclusao, produtos: s.conclusao.produtos.map((p) => (p.id === id ? f(p) : p)) } }));
  const mudaPensado = (id: string, f: (p: ProdutoPensado) => ProdutoPensado) =>
    muda((s) => ({ ...s, partida: { ...s.partida, produtos: s.partida.produtos.map((p) => (p.id === id ? f(p) : p)) } }));
  const mudaPartida = <K extends keyof EstudoMercado["partida"]>(k: K, v: EstudoMercado["partida"][K]) =>
    muda((s) => ({ ...s, partida: { ...s.partida, [k]: v } }));
  const mudaPag = (k: keyof EstudoMercado["conclusao"]["pagamento"], v: number | null) =>
    muda((s) => ({ ...s, conclusao: { ...s.conclusao, pagamento: { ...s.conclusao.pagamento, [k]: v } } }));

  const executar = (fn: () => Promise<{ ok: boolean; erro?: string }>, ok: string, confirmar?: string, depois?: () => void) => {
    if (confirmar && !window.confirm(confirmar)) return;
    setMsg(null);
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) setMsg({ ok: false, t: r.erro ?? "Não deu certo. Tente de novo." });
      else {
        setMsg({ ok: true, t: ok });
        if (depois) depois();
        else router.refresh();
      }
    });
  };

  const situacao: Record<StatusMercado, ReactNode> = {
    em_elaboracao: (
      <>
        <b>Em elaboração.</b> Preencha as telas e, na última, envie para o Victor aprovar a conclusão.
      </>
    ),
    enviado: (
      <>
        <b>Enviado ao Victor em {dataBR(enviadoEm)}.</b>{" "}
        {ehAdmin
          ? "Revise, ajuste se precisar e decida na tela Enviar."
          : "Aguarde a aprovação. Enquanto isso, o estudo fica só para consulta."}
      </>
    ),
    devolvido: (
      <>
        <b>Devolvido para ajustes em {dataBR(decididoEm)}.</b> Corrija e envie de novo.
      </>
    ),
    aprovado: (
      <>
        <b>Aprovado pelo Victor em {dataBR(decididoEm)}.</b> O preço e a forma de pagamento já podem ser levados para a
        viabilidade e para o business plan. Para mudar, só o Victor reabre.
      </>
    ),
  };

  // ---------- telas ----------

  const telaPartida = (
    <>
      <h2>Ponto de partida</h2>
      <p className={e.lead}>
        Conte o que você já sabe: onde, que produto imagina, por quanto pensa vender, o que ouviu de corretores. Nada aqui é
        obrigatório além da cidade. Com isso, a IA pesquisa a região e responde: confirma ou corrige o seu preço, mostra o que tem
        procura e aponta produtos que você talvez não tenha pensado.
      </p>
      <div className={e.secao}>
        <div className={e.grade}>
          <TextoCampo
            rotulo="Cidade"
            valor={S.regiao.cidade}
            max={120}
            aoMudar={(v) => muda((s) => ({ ...s, regiao: { ...s.regiao, cidade: v } }))}
            desab={desab}
          />
          <TextoCampo
            rotulo="Bairro ou região"
            valor={S.regiao.bairro}
            max={120}
            aoMudar={(v) => muda((s) => ({ ...s, regiao: { ...s.regiao, bairro: v } }))}
            desab={desab}
          />
        </div>
      </div>
      {cadastroTipologias.length ? (
        <p className={e.nota}>No cadastro do empreendimento: {cadastroTipologias.join(", ")}.</p>
      ) : null}
      <div className={e.secao}>
        <div className={e.grade}>
          <SelCampo
            rotulo="O que você quer do estudo"
            valor={S.partida.modo}
            opcoes={opcoesDe(MODOS)}
            aoMudar={(v) => mudaPartida("modo", v as EstudoMercado["partida"]["modo"])}
            desab={desab}
          />
          <SelCampo
            rotulo="Terreno"
            valor={S.partida.terreno}
            opcoes={opcoesDe(SITUACAO_TERRENO)}
            aoMudar={(v) => mudaPartida("terreno", v as EstudoMercado["partida"]["terreno"])}
            desab={desab}
          />
          <SelCampo
            rotulo="Padrão visado"
            valor={S.partida.padrao}
            opcoes={opcoesDe(PADROES, "Ainda não sei")}
            aoMudar={(v) => mudaPartida("padrao", v as EstudoMercado["partida"]["padrao"])}
            desab={desab}
          />
          <SelCampo
            rotulo="Projeto"
            valor={S.partida.projeto}
            opcoes={opcoesDe(PROJETO)}
            aoMudar={(v) => mudaPartida("projeto", v as EstudoMercado["partida"]["projeto"])}
            desab={desab}
          />
          <TextoCampo
            rotulo="O que você imagina"
            linhas={4}
            max={4000}
            valor={S.partida.descricao}
            aoMudar={(v) => mudaPartida("descricao", v)}
            desab={desab}
            dica="Para quem, diferenciais (lazer, acabamento, vista, vagas), referências que admira. Quanto mais claro, mais afinada a pesquisa."
          />
          <TextoCampo
            rotulo="O que você já ouviu de corretores e do mercado"
            linhas={3}
            max={6000}
            valor={S.demanda.texto}
            aoMudar={(v) => muda((s) => ({ ...s, demanda: { texto: v } }))}
            desab={desab}
            dica="O que está vendendo, a que preço, o que o comprador pede. Vale o que você viu em anúncios também."
          />
        </div>
      </div>
      <AnexosPartida
        estudoId={estudoId}
        anexos={S.partida.anexos}
        aoMudar={(f) => muda((s) => ({ ...s, partida: { ...s.partida, anexos: f(s.partida.anexos) } }))}
        desab={desab}
      />
      {S.partida.modo === "validar" ? (
        <div className={e.secao}>
          <h3>Produto que você quer validar</h3>
          {S.partida.produtos.length ? null : <p className={m.vazio}>Adicione o produto que tem em mente.</p>}
          {S.partida.produtos.map((p) => (
            <div key={p.id} className={m.produto}>
              <SelCampo
                rotulo="Tipologia"
                valor={p.tipologia}
                opcoes={opcoesDe(TIPOLOGIAS_MERCADO)}
                aoMudar={(v) => mudaPensado(p.id, (x) => ({ ...x, tipologia: v as ProdutoPensado["tipologia"] }))}
                desab={desab}
              />
              <NumCampo
                rotulo="Área privativa"
                unidade="m²"
                dec={2}
                valor={p.area}
                aoMudar={(v) => mudaPensado(p.id, (x) => ({ ...x, area: v }))}
                desab={desab}
              />
              <NumCampo
                rotulo="R$/m² pretendido"
                tipo="money"
                dec={0}
                valor={p.precoM2}
                aoMudar={(v) => mudaPensado(p.id, (x) => ({ ...x, precoM2: v }))}
                desab={desab}
                dica="Se não souber, deixe em branco: o estudo mostra o preço do mercado."
              />
              <NumCampo
                rotulo="Unidades (opcional)"
                tipo="int"
                valor={p.unidades}
                aoMudar={(v) => mudaPensado(p.id, (x) => ({ ...x, unidades: v }))}
                desab={desab}
              />
              {!desab ? (
                <button
                  type="button"
                  className="botao"
                  onClick={() =>
                    muda((s) => ({ ...s, partida: { ...s.partida, produtos: s.partida.produtos.filter((x) => x.id !== p.id) } }))
                  }
                >
                  Remover
                </button>
              ) : null}
            </div>
          ))}
          {!desab ? (
            <div className={m.acoes}>
              <button
                type="button"
                className="botao"
                disabled={S.partida.produtos.length >= MAX_PRODUTOS}
                onClick={() =>
                  muda((s) => ({ ...s, partida: { ...s.partida, produtos: [...s.partida.produtos, produtoPensadoVazio()] } }))
                }
              >
                + Produto
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );

  const telaRegiao = (
    <>
      <h2>Região e público</h2>
      <p className={e.lead}>
        Onde fica o terreno e para quem você quer vender. Dado de população e renda sempre com fonte e data (IBGE, prefeitura,
        pesquisa própria).
      </p>
      <EstudosContratados
        estudoId={estudoId}
        externos={S.externos}
        aoMudar={(f) => muda((s) => ({ ...s, externos: f(s.externos) }))}
        desab={desab}
        iaDisponivel={iaDisponivel}
        lendo={(id) => pedindo || rodandoTarefa("ler_estudo", id)}
        aoPedirLeitura={(id) =>
          void pedirAIA(
            "ler_estudo",
            id,
            "A IA começou a ler o estudo. O resultado aparece no topo desta página em 1 a 3 minutos.",
          )
        }
      />
      <div className={e.secao}>
        <h3>Região</h3>
        <div className={e.grade}>
          <TextoCampo rotulo="Nome do estudo" valor={S.nome} aoMudar={(v) => muda((s) => ({ ...s, nome: v }))} desab={desab} />
          <TextoCampo
            rotulo="Cidade"
            valor={S.regiao.cidade}
            max={120}
            aoMudar={(v) => muda((s) => ({ ...s, regiao: { ...s.regiao, cidade: v } }))}
            desab={desab}
          />
          <TextoCampo
            rotulo="Bairro ou região"
            valor={S.regiao.bairro}
            max={120}
            aoMudar={(v) => muda((s) => ({ ...s, regiao: { ...s.regiao, bairro: v } }))}
            desab={desab}
          />
          <NumCampo
            rotulo="Raio da pesquisa"
            valor={S.regiao.raioKm}
            unidade="km"
            dec={1}
            aoMudar={(v) => muda((s) => ({ ...s, regiao: { ...s.regiao, raioKm: v } }))}
            desab={desab}
            dica="Até onde vão os concorrentes que você vai comparar."
          />
          <TextoCampo
            rotulo="Localização do terreno"
            linhas={3}
            max={4000}
            valor={S.regiao.localizacao}
            aoMudar={(v) => muda((s) => ({ ...s, regiao: { ...s.regiao, localizacao: v } }))}
            desab={desab}
            dica="Rua, acesso, vizinhança, vista, o que valoriza e o que atrapalha."
          />
          <TextoCampo
            rotulo="Infraestrutura e serviços por perto"
            linhas={3}
            max={4000}
            valor={S.regiao.infraestrutura}
            aoMudar={(v) => muda((s) => ({ ...s, regiao: { ...s.regiao, infraestrutura: v } }))}
            desab={desab}
            dica="Escolas, comércio, saúde, transporte, praia, polos de emprego."
          />
          <TextoCampo
            rotulo="População, renda e crescimento"
            linhas={3}
            max={4000}
            valor={S.regiao.socioeconomico}
            aoMudar={(v) => muda((s) => ({ ...s, regiao: { ...s.regiao, socioeconomico: v } }))}
            desab={desab}
            dica="Com fonte e data. Ex.: População 45 mil (IBGE, Censo 2022)."
          />
        </div>
      </div>
      <div className={e.secao}>
        <h3>Público-alvo</h3>
        <div className={e.grade}>
          <TextoCampo
            rotulo="Quem é o comprador"
            linhas={3}
            max={4000}
            valor={S.publico.perfil}
            aoMudar={(v) => muda((s) => ({ ...s, publico: { ...s.publico, perfil: v } }))}
            desab={desab}
            dica="Idade, família, de onde vem, por que compraria aqui."
          />
          <TextoCampo
            rotulo="Faixa de renda familiar"
            valor={S.publico.renda}
            aoMudar={(v) => muda((s) => ({ ...s, publico: { ...s.publico, renda: v } }))}
            desab={desab}
          />
          <SelCampo
            rotulo="Uso principal"
            valor={S.publico.uso}
            opcoes={opcoesDe(USOS)}
            aoMudar={(v) => muda((s) => ({ ...s, publico: { ...s.publico, uso: v as EstudoMercado["publico"]["uso"] } }))}
            desab={desab}
          />
          <SelCampo
            rotulo="Como costuma comprar"
            valor={S.publico.compra}
            opcoes={opcoesDe(COMPRAS)}
            aoMudar={(v) => muda((s) => ({ ...s, publico: { ...s.publico, compra: v as EstudoMercado["publico"]["compra"] } }))}
            desab={desab}
          />
        </div>
      </div>
    </>
  );

  const telaConcorrentes = (
    <>
      <h2>Concorrentes</h2>
      <p className={e.lead}>
        Um cartão por produto concorrente (se o mesmo prédio tem 2 e 3 quartos, faça um cartão para cada). Preço de tabela, área
        privativa e, se conseguir, quantas unidades já venderam. Anote sempre de onde veio a informação e quando.
      </p>
      <div className={m.concorrentes}>
        {S.concorrentes.length ? null : (
          <p className={m.vazio}>Nenhum concorrente ainda. O mínimo para enviar são 3 com área e preço.</p>
        )}
        {S.concorrentes.map((c, i) => {
          const m2 = precoM2(c);
          const vel = velocidadeMensal(c, hoje);
          return (
            <details
              key={c.id}
              className={m.concorrente}
              open={aberto === c.id}
              onToggle={(ev) => {
                const abriu = (ev.currentTarget as HTMLDetailsElement).open;
                if (abriu) setAberto(c.id);
                else if (aberto === c.id) setAberto(null);
              }}
            >
              <summary>
                <b>{c.nome || `Concorrente ${i + 1}`}</b>
                {c.sugeridoPorIA ? (
                  <span className={c.conferido ? m.seloOk : m.seloIA}>
                    {c.conferido ? "IA · conferido" : "Sugerido pela IA · a conferir"}
                  </span>
                ) : null}
                <small>{c.tipologia ? TIPOLOGIAS_MERCADO[c.tipologia] : "sem tipologia"}</small>
                <small>{m2 ? `${brl(m2)}/m²` : "sem preço/m²"}</small>
                {vel !== null ? <small>vende {pc(vel)} ao mês</small> : null}
              </summary>
              <div className={m.corpo}>
                {c.sugeridoPorIA ? (
                  <div className={m.avisoIA}>
                    <p>
                      A IA achou este concorrente na internet. Confira na fonte (e, se puder, no plantão ou com um corretor) área,
                      preço e estágio. {c.conferido ? "Já conta no cálculo." : "Ele só entra no cálculo depois de conferido."}
                    </p>
                    {/^https?:\/\//.test(c.fonte) ? (
                      <a href={c.fonte} target="_blank" rel="noopener noreferrer nofollow">
                        Abrir a fonte
                      </a>
                    ) : null}
                    <label className={m.conferi}>
                      <input
                        type="checkbox"
                        checked={c.conferido}
                        disabled={desab}
                        onChange={(ev) => {
                          const v = ev.currentTarget.checked;
                          mudaConc(c.id, (x) => ({ ...x, conferido: v }));
                        }}
                      />
                      Conferi os dados
                    </label>
                  </div>
                ) : null}
                <div className={e.grade}>
                  <TextoCampo
                    rotulo="Empreendimento"
                    valor={c.nome}
                    max={120}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, nome: v }))}
                    desab={desab}
                  />
                  <TextoCampo
                    rotulo="Incorporadora"
                    valor={c.incorporadora}
                    max={120}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, incorporadora: v }))}
                    desab={desab}
                  />
                  <TextoCampo
                    rotulo="Bairro"
                    valor={c.bairro}
                    max={120}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, bairro: v }))}
                    desab={desab}
                  />
                  <NumCampo
                    rotulo="Distância do terreno"
                    valor={c.distancia}
                    unidade="km"
                    dec={1}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, distancia: v }))}
                    desab={desab}
                  />
                  <SelCampo
                    rotulo="Tipologia"
                    valor={c.tipologia}
                    opcoes={opcoesDe(TIPOLOGIAS_MERCADO)}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, tipologia: v as Concorrente["tipologia"] }))}
                    desab={desab}
                  />
                  <NumCampo
                    rotulo="Área privativa"
                    valor={c.area}
                    unidade="m²"
                    dec={2}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, area: v }))}
                    desab={desab}
                  />
                  <NumCampo
                    rotulo="Preço de tabela"
                    tipo="money"
                    dec={0}
                    valor={c.preco}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, preco: v }))}
                    desab={desab}
                  />
                  <Saida rotulo="Preço por m² (calculado)" valor={m2 ? brl(m2) : "—"} />
                  <SelCampo
                    rotulo="Estágio"
                    valor={c.estagio}
                    opcoes={opcoesDe(ESTAGIOS)}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, estagio: v as Concorrente["estagio"] }))}
                    desab={desab}
                  />
                  <TextoCampo
                    rotulo="Mês do lançamento"
                    tipo="month"
                    valor={c.lancamento}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, lancamento: v }))}
                    desab={desab}
                  />
                  <NumCampo
                    rotulo="Unidades no total"
                    tipo="int"
                    valor={c.unidades}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, unidades: v }))}
                    desab={desab}
                  />
                  <NumCampo
                    rotulo="Unidades vendidas"
                    tipo="int"
                    valor={c.vendidas}
                    aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, vendidas: v }))}
                    desab={desab}
                  />
                  <Saida
                    rotulo="Vendido / velocidade (calculado)"
                    valor={`${pc(vendido(c), 0)} · ${vel !== null ? `${pc(vel)} ao mês` : "—"}`}
                  />
                </div>
                <div className={e.secao}>
                  <h3>Forma de pagamento</h3>
                  <div className={e.grade}>
                    {(
                      [
                        ["entrada", "Entrada"],
                        ["mensais", "Mensais (soma)"],
                        ["reforcos", "Reforços / balões"],
                        ["chaves", "Chaves / financiamento"],
                      ] as const
                    ).map(([k, r]) => (
                      <NumCampo
                        key={k}
                        rotulo={r}
                        tipo="pct"
                        dec={1}
                        valor={c.pagamento[k]}
                        aoMudar={(v) =>
                          mudaConc(c.id, (x) => ({
                            ...x,
                            pagamento: { ...x.pagamento, [k]: v === null ? null : Math.min(1, v) },
                          }))
                        }
                        desab={desab}
                      />
                    ))}
                    <NumCampo
                      rotulo="Nº de mensais"
                      tipo="int"
                      valor={c.pagamento.nMensais}
                      aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, pagamento: { ...x.pagamento, nMensais: v } }))}
                      desab={desab}
                    />
                  </div>
                </div>
                <div className={e.secao}>
                  <h3>Fonte</h3>
                  <div className={e.grade}>
                    <TextoCampo
                      rotulo="De onde veio"
                      valor={c.fonte}
                      aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, fonte: v }))}
                      desab={desab}
                      dica="Plantão, site, corretor, portal."
                    />
                    <TextoCampo
                      rotulo="Data da pesquisa"
                      tipo="date"
                      valor={c.pesquisadoEm}
                      aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, pesquisadoEm: v }))}
                      desab={desab}
                    />
                    <TextoCampo
                      rotulo="Observações"
                      linhas={2}
                      max={1000}
                      valor={c.obs}
                      aoMudar={(v) => mudaConc(c.id, (x) => ({ ...x, obs: v }))}
                      desab={desab}
                      dica="Diferenciais, acabamento, lazer, vagas, condições especiais."
                    />
                  </div>
                </div>
                {!desab ? (
                  <div className={m.acoes}>
                    <button
                      type="button"
                      className="botao"
                      disabled={S.concorrentes.length >= MAX_CONCORRENTES}
                      onClick={() => {
                        const copia = { ...c, id: novoId(), tipologia: "" as const, area: null, preco: null };
                        muda((s) => ({ ...s, concorrentes: [...s.concorrentes, copia] }));
                        setAberto(copia.id);
                      }}
                    >
                      Outra tipologia deste empreendimento
                    </button>
                    <button
                      type="button"
                      className="botao"
                      onClick={() => {
                        if (window.confirm("Tirar este concorrente do estudo?"))
                          muda((s) => ({ ...s, concorrentes: s.concorrentes.filter((x) => x.id !== c.id) }));
                      }}
                    >
                      Remover
                    </button>
                  </div>
                ) : null}
              </div>
            </details>
          );
        })}
      </div>
      {!desab ? (
        <div className={m.acoes}>
          <button
            type="button"
            className="botao botao-primario"
            disabled={S.concorrentes.length >= MAX_CONCORRENTES}
            onClick={() => {
              const novo = { ...concorrenteVazio(), pesquisadoEm: hoje };
              muda((s) => ({ ...s, concorrentes: [...s.concorrentes, novo] }));
              setAberto(novo.id);
            }}
          >
            + Concorrente
          </button>
          {iaDisponivel ? (
            <button
              type="button"
              className="botao"
              disabled={pedindo || rodandoTarefa("buscar_concorrentes") || !S.regiao.cidade.trim()}
              title={S.regiao.cidade.trim() ? undefined : "Preencha a cidade na tela Região e público."}
              onClick={() =>
                void pedirAIA(
                  "buscar_concorrentes",
                  null,
                  "A IA começou a pesquisar na internet. Leva de 2 a 5 minutos; o resultado aparece no topo desta página.",
                )
              }
            >
              {rodandoTarefa("buscar_concorrentes") ? "A IA está pesquisando…" : "Buscar concorrentes na internet (IA)"}
            </button>
          ) : null}
        </div>
      ) : null}
      {iaDisponivel && !desab ? (
        <p className={e.nota}>
          A IA procura em sites de incorporadoras, portais e notícias e traz cada concorrente com o link de onde veio. Tudo chega
          marcado &quot;a conferir&quot; e fica fora do cálculo até você conferir.
        </p>
      ) : null}
    </>
  );

  const { porTipologia, geral } = calc.oferta;
  const telaPreco = (
    <>
      <h2>Preço</h2>
      <p className={e.lead}>
        Calculado a partir dos concorrentes. A mediana é o preço do meio: não se deixa puxar por um concorrente muito caro ou
        muito barato.
      </p>
      {porTipologia.length ? (
        <div className={e.rolagem}>
          <table className={e.tabela}>
            <thead>
              <tr>
                <th>Tipologia</th>
                <th>Amostras</th>
                <th>Área média</th>
                <th>Ticket médio</th>
                <th>R$/m² mediana</th>
                <th>R$/m² faixa</th>
                <th>Vendas/mês</th>
                <th>Velocidade</th>
              </tr>
            </thead>
            <tbody>
              {[...porTipologia, geral].map((r) => (
                <tr key={r.rotulo} style={r.tipologia ? undefined : { fontWeight: 700 }}>
                  <td>{r.rotulo}</td>
                  <td>{r.n}</td>
                  <td>{r.area ? `${num(r.area.media, 1)} m²` : "—"}</td>
                  <td>{brl(r.preco?.media)}</td>
                  <td>{brl(r.precoM2?.mediana)}</td>
                  <td>{faixa(r.precoM2, brl)}</td>
                  <td>{r.vendasMes ? num(r.vendasMes.media, 1) : "—"}</td>
                  <td>{r.velocidade ? `${pc(r.velocidade.media)} a.m.` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={m.vazio}>Cadastre concorrentes com tipologia, área e preço para ver os números.</p>
      )}
      <p className={e.nota}>
        Velocidade = unidades vendidas ÷ meses desde o lançamento ÷ total de unidades. Sem vendidas ou sem mês de lançamento, o
        concorrente fica de fora dessa conta.
      </p>
      {S.concorrentes.length ? (
        <div className={e.secao}>
          <h3>Concorrente a concorrente</h3>
          <div className={e.rolagem}>
            <table className={e.tabela}>
              <thead>
                <tr>
                  <th>Empreendimento</th>
                  <th>Tipologia</th>
                  <th>Área</th>
                  <th>Preço</th>
                  <th>R$/m²</th>
                  <th>Vendido</th>
                  <th>Velocidade</th>
                </tr>
              </thead>
              <tbody>
                {S.concorrentes.map((c, i) => (
                  <tr key={c.id}>
                    <td>{c.nome || `Concorrente ${i + 1}`}</td>
                    <td>{c.tipologia ? TIPOLOGIAS_MERCADO[c.tipologia] : "—"}</td>
                    <td>{c.area ? `${num(c.area, 1)} m²` : "—"}</td>
                    <td>{brl(c.preco)}</td>
                    <td>{brl(precoM2(c))}</td>
                    <td>{pc(vendido(c), 0)}</td>
                    <td>{pc(velocidadeMensal(c, hoje))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </>
  );

  const pg = calc.pag;
  const telaPagamento = (
    <>
      <h2>Como paga</h2>
      <p className={e.lead}>
        Como os concorrentes vendem: quanto de entrada, quanto em mensais durante a obra, reforços e quanto fica para as chaves
        (financiamento ou quitação).
      </p>
      <div className={e.grade}>
        <Saida
          rotulo="Entrada (média)"
          valor={pc(pg.entrada?.media)}
          dica={pg.entrada ? `${pg.entrada.n} amostra(s), ${faixa(pg.entrada, (v) => pc(v, 0))}` : undefined}
        />
        <Saida
          rotulo="Mensais (média)"
          valor={pc(pg.mensais?.media)}
          dica={pg.mensais ? `${pg.mensais.n} amostra(s), ${faixa(pg.mensais, (v) => pc(v, 0))}` : undefined}
        />
        <Saida
          rotulo="Reforços (média)"
          valor={pc(pg.reforcos?.media)}
          dica={pg.reforcos ? `${pg.reforcos.n} amostra(s)` : undefined}
        />
        <Saida
          rotulo="Chaves (média)"
          valor={pc(pg.chaves?.media)}
          dica={pg.chaves ? `${pg.chaves.n} amostra(s), ${faixa(pg.chaves, (v) => pc(v, 0))}` : undefined}
        />
        <Saida rotulo="Nº de mensais (mediana)" valor={pg.nMensais ? num(pg.nMensais.mediana) : "—"} />
      </div>
      <p className={e.nota}>
        Cada média considera só quem informou aquela parte. A forma recomendada para o seu produto vai na Conclusão.
      </p>
      {S.concorrentes.some((c) => c.pagamento.entrada !== null || c.pagamento.chaves !== null) ? (
        <div className={e.secao}>
          <h3>Concorrente a concorrente</h3>
          <div className={e.rolagem}>
            <table className={e.tabela}>
              <thead>
                <tr>
                  <th>Empreendimento</th>
                  <th>Entrada</th>
                  <th>Mensais</th>
                  <th>Nº</th>
                  <th>Reforços</th>
                  <th>Chaves</th>
                  <th>Soma</th>
                </tr>
              </thead>
              <tbody>
                {S.concorrentes.map((c, i) => {
                  const soma = somaPagamento(c.pagamento);
                  return (
                    <tr key={c.id}>
                      <td>{c.nome || `Concorrente ${i + 1}`}</td>
                      <td>{pc(c.pagamento.entrada, 0)}</td>
                      <td>{pc(c.pagamento.mensais, 0)}</td>
                      <td>{num(c.pagamento.nMensais)}</td>
                      <td>{pc(c.pagamento.reforcos, 0)}</td>
                      <td>{pc(c.pagamento.chaves, 0)}</td>
                      <td className={soma && !fechaCem(soma) ? m.erro : undefined}>{soma ? pc(soma, 0) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </>
  );

  const telaDemanda = (
    <>
      <h2>Demanda</h2>
      <p className={e.lead}>
        O que o mercado diz: converse com corretores, imobiliárias e plantões. Quem está procurando, o que pede, o que não
        encontra, quanto tempo leva para vender.
      </p>
      <div className={e.grade}>
        <Saida
          rotulo="Estoque pesquisado (calculado)"
          valor={calc.est ? `${num(calc.est.disponiveis)} à venda` : "—"}
          dica={calc.est ? `${num(calc.est.unidades)} unidades no total, ${pc(calc.est.vendido, 0)} vendido.` : undefined}
        />
        <Saida rotulo="Velocidade média (calculada)" valor={geral.velocidade ? `${pc(geral.velocidade.media)} ao mês` : "—"} />
        <Saida rotulo="Vendas por mês por empreendimento" valor={geral.vendasMes ? num(geral.vendasMes.media, 1) : "—"} />
        <TextoCampo
          rotulo="O que corretores e plantões dizem"
          linhas={8}
          max={6000}
          valor={S.demanda.texto}
          aoMudar={(v) => muda((s) => ({ ...s, demanda: { texto: v } }))}
          desab={desab}
          dica="Anote quem disse e quando. Ex.: Corretor da imobiliária X (10/11): procura forte por 2 quartos até R$ 600 mil."
        />
      </div>
    </>
  );

  const cp = S.conclusao.pagamento;
  const somaRec = somaPagamento(cp);
  const lider = calc.demanda.find((d) => d.mesesDeEstoque !== null);
  const validacoes = S.partida.produtos
    .filter((p) => p.tipologia && p.area)
    .map((p) => validarProduto(p, calc.oferta.porTipologia));
  const levarParaConclusao = (produtos: Recomendacao[]) =>
    muda((s) => ({ ...s, conclusao: { ...s.conclusao, produtos: produtos.slice(0, MAX_PRODUTOS) } }));
  const telaRespostas = (
    <>
      <h2>Respostas</h2>
      <p className={e.lead}>
        As perguntas que todo estudo de mercado precisa responder. A resposta sai do cálculo dos concorrentes que você pesquisou;
        enquanto eles não bastam, aparece a resposta da análise da IA, marcada.
      </p>
      <ol className={m.perguntas}>
        {calc.perguntas.map((q) => (
          <li key={q.id} className={q.resposta ? m.respondida : m.aberta}>
            <b>{q.pergunta}</b>
            {q.daIA ? <span className={m.seloResposta}>Análise da IA</span> : null}
            {q.resposta ? (
              <p>{q.resposta}</p>
            ) : (
              <p>
                Falta: {q.falta}{" "}
                <button type="button" className={e.botaoTexto} onClick={() => irPara(q.secao)}>
                  ir para {ETAPAS[q.secao]}
                </button>{" "}
                ou{" "}
                <button type="button" className={e.botaoTexto} onClick={() => irPara(SECAO.analise)}>
                  peça a análise da IA
                </button>
              </p>
            )}
          </li>
        ))}
      </ol>
      {calc.demanda.length ? (
        <div className={e.secao}>
          <h3>Demanda por produto</h3>
          <div className={e.rolagem}>
            <table className={e.tabela}>
              <thead>
                <tr>
                  <th>Tipologia</th>
                  <th>Concorrentes</th>
                  <th>Vendas/mês (soma)</th>
                  <th>Estoque à venda</th>
                  <th>Meses de estoque</th>
                  <th>VSO mensal</th>
                </tr>
              </thead>
              <tbody>
                {calc.demanda.map((d) => (
                  <tr key={d.tipologia}>
                    <td>{d.rotulo}</td>
                    <td>{d.n}</td>
                    <td>{d.absorcao !== null ? num(d.absorcao, 1) : "—"}</td>
                    <td>{d.disponiveis !== null ? num(d.disponiveis, 0) : "—"}</td>
                    <td>{d.mesesDeEstoque !== null ? num(d.mesesDeEstoque, 1) : "—"}</td>
                    <td>{d.vso !== null ? pc(d.vso) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={e.nota}>
            Meses de estoque = unidades à venda ÷ unidades vendidas por mês. Quanto menos meses, mais procura em relação à oferta.
            VSO (vendas sobre oferta) = vendas do mês ÷ (estoque + vendas do mês).
          </p>
        </div>
      ) : null}
      {S.partida.modo === "validar" && validacoes.length ? (
        <div className={e.secao}>
          <h3>Seu produto diante do mercado</h3>
          <div className={e.rolagem}>
            <table className={e.tabela}>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Área no mercado</th>
                  <th>R$/m² mediana</th>
                  <th>Seu R$/m²</th>
                  <th>Unidade</th>
                  <th>Ticket no mercado</th>
                </tr>
              </thead>
              <tbody>
                {validacoes.map((v) => (
                  <tr key={v.produto.id}>
                    <td>
                      {TIPOLOGIAS_MERCADO[v.produto.tipologia as keyof typeof TIPOLOGIAS_MERCADO]} · {num(v.produto.area, 1)} m²
                    </td>
                    <td>
                      {faixa(v.resumo?.area, (x) => `${num(x, 0)} m²`)}
                      {v.area && v.area !== "dentro" ? <b> ({v.area})</b> : null}
                    </td>
                    <td>{brl(v.resumo?.precoM2?.mediana)}</td>
                    <td>
                      {v.produto.precoM2 ? brl(v.produto.precoM2) : "—"}
                      {v.diferenca !== null ? ` (${v.diferenca >= 0 ? "+" : "−"}${pc(Math.abs(v.diferenca))})` : ""}
                    </td>
                    <td>{brl(v.ticket)}</td>
                    <td>
                      {faixa(v.resumo?.preco, (x) => brl(x))}
                      {v.ticketNaFaixa === false ? <b> (fora)</b> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!desab ? (
            <div className={m.acoes}>
              <button
                type="button"
                className="botao"
                onClick={() =>
                  levarParaConclusao(
                    validacoes.map((v) => ({
                      id: novoId(),
                      tipologia: v.produto.tipologia,
                      area: v.produto.area,
                      precoM2: v.precoM2 !== null ? Math.round(v.precoM2) : null,
                      unidades: v.produto.unidades,
                    })),
                  )
                }
              >
                Levar este produto para a conclusão
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {S.partida.modo === "descobrir" && lider && !desab ? (
        <div className={m.acoes}>
          <button
            type="button"
            className="botao"
            onClick={() => {
              const r = calc.oferta.porTipologia.find((x) => x.tipologia === lider.tipologia);
              levarParaConclusao([
                {
                  id: novoId(),
                  tipologia: lider.tipologia,
                  area: r?.area ? Math.round(r.area.mediana * 100) / 100 : null,
                  precoM2: r?.precoM2 ? Math.round(r.precoM2.mediana) : null,
                  unidades: null,
                },
              ]);
            }}
          >
            Levar {lider.rotulo} (mais procurado) para a conclusão
          </button>
        </div>
      ) : null}
    </>
  );

  const telaConclusao = (
    <>
      <h2>Conclusão</h2>
      <p className={e.lead}>
        Que produto faz sentido lançar aqui, a que preço e como vender. É esta parte que o Victor aprova e que depois vai para a
        viabilidade e o business plan.
      </p>
      <div className={e.secao}>
        <h3>Produto recomendado</h3>
        {S.conclusao.produtos.length ? null : <p className={m.vazio}>Adicione ao menos um produto.</p>}
        {S.conclusao.produtos.map((p) => {
          const ref = porTipologia.find((r) => r.tipologia === p.tipologia);
          const dif = diferencaParaMediana(p.precoM2, ref);
          return (
            <div key={p.id} className={m.produto}>
              <SelCampo
                rotulo="Tipologia"
                valor={p.tipologia}
                opcoes={opcoesDe(TIPOLOGIAS_MERCADO)}
                aoMudar={(v) => mudaProd(p.id, (x) => ({ ...x, tipologia: v as Recomendacao["tipologia"] }))}
                desab={desab}
              />
              <NumCampo
                rotulo="Área privativa"
                unidade="m²"
                dec={2}
                valor={p.area}
                aoMudar={(v) => mudaProd(p.id, (x) => ({ ...x, area: v }))}
                desab={desab}
              />
              <NumCampo
                rotulo="Preço por m²"
                tipo="money"
                dec={0}
                valor={p.precoM2}
                aoMudar={(v) => mudaProd(p.id, (x) => ({ ...x, precoM2: v }))}
                desab={desab}
              />
              <NumCampo
                rotulo="Unidades (opcional)"
                tipo="int"
                valor={p.unidades}
                aoMudar={(v) => mudaProd(p.id, (x) => ({ ...x, unidades: v }))}
                desab={desab}
              />
              <Saida
                rotulo="Ticket (calculado)"
                valor={p.area && p.precoM2 ? brl(p.area * p.precoM2) : "—"}
                dica={
                  dif !== null
                    ? `${dif >= 0 ? "+" : "−"}${pc(Math.abs(dif))} em relação à mediana pesquisada (${brl(ref?.precoM2?.mediana)}/m²).`
                    : p.tipologia
                      ? "Sem concorrente desta tipologia para comparar."
                      : undefined
                }
              />
              {!desab ? (
                <button
                  type="button"
                  className="botao"
                  onClick={() =>
                    muda((s) => ({
                      ...s,
                      conclusao: { ...s.conclusao, produtos: s.conclusao.produtos.filter((x) => x.id !== p.id) },
                    }))
                  }
                >
                  Remover
                </button>
              ) : null}
            </div>
          );
        })}
        {!desab ? (
          <div className={m.acoes}>
            <button
              type="button"
              className="botao"
              disabled={S.conclusao.produtos.length >= MAX_PRODUTOS}
              onClick={() =>
                muda((s) => ({ ...s, conclusao: { ...s.conclusao, produtos: [...s.conclusao.produtos, recomendacaoVazia()] } }))
              }
            >
              + Produto
            </button>
          </div>
        ) : null}
      </div>
      <div className={e.secao}>
        <h3>Forma de pagamento recomendada</h3>
        <div className={e.grade}>
          {(
            [
              ["entrada", "Entrada"],
              ["mensais", "Mensais (soma)"],
              ["reforcos", "Reforços / balões"],
              ["chaves", "Chaves / financiamento"],
              ["pos", "Pós-chaves"],
            ] as const
          ).map(([k, r]) => (
            <NumCampo
              key={k}
              rotulo={r}
              tipo="pct"
              dec={1}
              valor={cp[k]}
              aoMudar={(v) => mudaPag(k, v === null ? null : Math.min(1, v))}
              desab={desab}
            />
          ))}
          <NumCampo rotulo="Nº de mensais" tipo="int" valor={cp.nMensais} aoMudar={(v) => mudaPag("nMensais", v)} desab={desab} />
          <Saida
            rotulo="Soma"
            valor={pc(somaRec, 1)}
            ruim={!fechaCem(somaRec)}
            dica={fechaCem(somaRec) ? undefined : "Precisa fechar 100%."}
          />
        </div>
        {!desab && pg.entrada && pg.chaves ? (
          <button
            type="button"
            className={e.botaoTexto}
            onClick={() => {
              const base = {
                entrada: pg.entrada?.media ?? 0,
                mensais: pg.mensais?.media ?? 0,
                reforcos: pg.reforcos?.media ?? 0,
                chaves: pg.chaves?.media ?? 0,
              };
              const soma = base.entrada + base.mensais + base.reforcos + base.chaves;
              // Usa as médias, acertando as chaves para fechar 100%.
              muda((s) => ({
                ...s,
                conclusao: {
                  ...s.conclusao,
                  pagamento: {
                    ...base,
                    chaves: Math.max(0, base.chaves + 1 - soma),
                    pos: 0,
                    nMensais: pg.nMensais ? Math.round(pg.nMensais.mediana) : null,
                  },
                },
              }));
            }}
          >
            Começar pelas médias dos concorrentes
          </button>
        ) : null}
      </div>
      <div className={e.secao}>
        <h3>Velocidade e conclusão</h3>
        <div className={e.grade}>
          <NumCampo
            rotulo="Vendas esperadas"
            unidade="unid./mês"
            dec={1}
            valor={S.conclusao.velocidade}
            aoMudar={(v) => muda((s) => ({ ...s, conclusao: { ...s.conclusao, velocidade: v } }))}
            desab={desab}
            dica={geral.vendasMes ? `Concorrentes vendem em média ${num(geral.vendasMes.media, 1)} por mês.` : undefined}
          />
          <TextoCampo
            rotulo="Conclusão"
            linhas={7}
            max={6000}
            valor={S.conclusao.texto}
            aoMudar={(v) => muda((s) => ({ ...s, conclusao: { ...s.conclusao, texto: v } }))}
            desab={desab}
            dica="O que a pesquisa mostra e por que este produto, este preço e esta forma de pagamento."
          />
          <TextoCampo
            rotulo="Riscos e o que ainda falta confirmar"
            linhas={4}
            max={4000}
            valor={S.conclusao.riscos}
            aoMudar={(v) => muda((s) => ({ ...s, conclusao: { ...s.conclusao, riscos: v } }))}
            desab={desab}
          />
        </div>
        {ehAdmin && editavel ? (
          <div className={m.acoes}>
            <button
              type="button"
              className="botao"
              disabled={ocupado}
              onClick={() => {
                if (S.conclusao.texto.trim() && !window.confirm("Trocar o texto da conclusão pela sugestão da IA?")) return;
                setMsg(null);
                iniciar(async () => {
                  const r = await sugerirConclusao(estudoId, S);
                  if (r.ok) {
                    setS((s) => ({ ...s, conclusao: { ...s.conclusao, texto: r.texto } }));
                    setMsg({ ok: true, t: "Sugestão da IA colocada na conclusão. Revise antes de aprovar." });
                  } else setMsg({ ok: false, t: r.erro });
                });
              }}
            >
              {ocupado ? "Pedindo…" : "Sugerir conclusão (IA)"}
            </button>
            <span className={e.dica}>
              Só você vê este botão. A IA usa os números do estudo e da análise, e diz o que é estimativa.
            </span>
          </div>
        ) : null}
      </div>
    </>
  );

  const telaEnviar = (
    <>
      <h2>Enviar</h2>
      <p className={e.lead}>
        O Victor revisa e aprova a conclusão. Depois de aprovado, o estudo alimenta a viabilidade e o business plan.
      </p>
      {calc.pend.length ? (
        <ul className={e.pendencias}>
          {calc.pend.map((p) => (
            <li key={p.texto} className={p.grave ? m.grave : m.leve}>
              <span>
                {p.texto}{" "}
                <button type="button" className={e.botaoTexto} onClick={() => irPara(p.secao)}>
                  ir para {ETAPAS[p.secao]}
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={m.ok}>Tudo preenchido.</p>
      )}
      <p className={e.nota}>● impede o envio · ○ recomendado, mas não impede</p>

      {(status === "em_elaboracao" || status === "devolvido") && !ehAdmin && !leitura ? (
        <div className={m.acoes}>
          <button
            type="button"
            className="botao botao-primario"
            disabled={ocupado || salvandoAlgo || graves.length > 0}
            onClick={() =>
              executar(
                () => enviarEstudoMercado(estudoId),
                "Enviado. O Victor vai revisar e você recebe um e-mail com a decisão.",
                "Enviar para o Victor? Até ele decidir, o estudo fica só para consulta.",
              )
            }
          >
            {salvandoAlgo ? "Salvando…" : "Enviar para o Victor"}
          </button>
        </div>
      ) : null}

      {ehAdmin ? (
        <div className={e.secao}>
          <h3>Decisão do Victor</h3>
          {status === "aprovado" ? (
            <button
              type="button"
              className="botao"
              disabled={ocupado}
              onClick={() =>
                executar(
                  () => decidirEstudoMercado(estudoId, "em_elaboracao", ""),
                  "Reaberto. Quem participa volta a editar.",
                  "Reabrir o estudo? Ele deixa de valer como aprovado até você aprovar de novo.",
                )
              }
            >
              Reabrir para edição
            </button>
          ) : (
            <>
              <TextoCampo
                rotulo="Parecer (o membro vê)"
                linhas={4}
                max={4000}
                valor={textoParecer}
                aoMudar={setTextoParecer}
                desab={ocupado}
                dica="Para devolver, é obrigatório: diga o que ajustar."
              />
              <div className={m.acoes}>
                <button
                  type="button"
                  className="botao botao-primario"
                  disabled={ocupado || salvandoAlgo || graves.length > 0}
                  onClick={() =>
                    executar(
                      () => decidirEstudoMercado(estudoId, "aprovado", textoParecer),
                      "Aprovado. Quem enviou recebe um e-mail.",
                      "Aprovar o estudo? Ele fica congelado e passa a alimentar a viabilidade e o business plan.",
                    )
                  }
                >
                  Aprovar
                </button>
                {status === "enviado" ? (
                  <button
                    type="button"
                    className="botao"
                    disabled={ocupado || salvandoAlgo || !textoParecer.trim()}
                    onClick={() =>
                      executar(
                        () => decidirEstudoMercado(estudoId, "devolvido", textoParecer),
                        "Devolvido. Quem enviou recebe um e-mail.",
                      )
                    }
                  >
                    Devolver com ajustes
                  </button>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : null}
    </>
  );

  const telaAnalise = (
    <TelaAnalise
      S={S}
      muda={muda}
      desab={desab}
      iaDisponivel={iaDisponivel}
      rodando={pedindo || rodandoTarefa("analisar_mercado")}
      pedir={() =>
        void pedirAIA(
          "analisar_mercado",
          null,
          "A IA começou a pesquisar. A análise aparece em Análise da IA em 2 a 5 minutos; pode continuar preenchendo.",
        )
      }
      irParaConclusao={() => irPara(SECAO.conclusao)}
    />
  );

  const telas = [
    telaPartida,
    telaAnalise,
    telaRegiao,
    telaConcorrentes,
    telaPreco,
    telaPagamento,
    telaDemanda,
    telaRespostas,
    telaConclusao,
    telaEnviar,
  ];
  const contagem = (i: number) => calc.pend.filter((p) => p.secao === i && p.grave).length;

  return (
    <div className={e.raiz}>
      <Link href={voltar?.href ?? `/empreendimentos/${empreendimentoId}`} className={e.botaoTexto} style={{ fontSize: 14 }}>
        ← {voltar?.rotulo ?? empreendimentoNome}
      </Link>
      <div className={e.topo}>
        <div>
          <div className={e.marca}>Estudo de mercado</div>
          <h1 className={e.titulo}>{S.nome || "Estudo sem nome"}</h1>
        </div>
        <div className={e.acoesTopo}>
          {editavel ? (
            salvamento.erro ? (
              <span className={e.salvoErro} role="status">
                {salvamento.erro}
              </span>
            ) : (
              <span className={e.salvo} role="status">
                {salvandoAlgo ? "Salvando…" : salvamento.salvoEm ? `Salvo às ${hora(salvamento.salvoEm)}` : "Salvo"}
              </span>
            )
          ) : null}
          {editavel ? (
            <button
              type="button"
              className="botao"
              disabled={ocupado}
              onClick={() =>
                executar(
                  () => apagarEstudoMercado(estudoId),
                  "Apagado.",
                  "Apagar este estudo de mercado? Não dá para desfazer.",
                  () => router.push(voltar?.href ?? `/empreendimentos/${empreendimentoId}`),
                )
              }
            >
              Apagar
            </button>
          ) : null}
        </div>
      </div>

      <div className={m.situacao}>
        {situacao[status]}
        {parecer && status !== "em_elaboracao" ? <p>Parecer do Victor: {parecer}</p> : null}
      </div>
      {msg ? (
        <p className={msg.ok ? m.ok : m.erro} role={msg.ok ? "status" : "alert"}>
          {msg.t}
        </p>
      ) : null}

      <PainelTarefas estudo={S} tarefas={tarefas} desab={desab} aoTrazer={muda} hoje={hoje} />

      <div className={e.layout}>
        <nav className={e.etapas} aria-label="Etapas do estudo">
          {ETAPAS.map((nome, i) => {
            const n = contagem(i);
            const ultima = i === ETAPAS.length - 1;
            return (
              <div key={nome} style={{ display: "contents" }}>
                {ultima ? <div className={e.separador} /> : null}
                <button
                  type="button"
                  className={e.etapa}
                  aria-current={i === etapa ? "step" : undefined}
                  onClick={() => irPara(i)}
                >
                  <span className={n ? e.pontoAtencao : ultima ? (graves.length ? e.pontoAtencao : e.pontoOk) : e.ponto}>
                    {n ? "!" : ultima ? (graves.length ? "!" : "✓") : String(i + 1)}
                  </span>
                  <span>
                    {nome}
                    {n ? <small className={e.contagem}> ({n})</small> : null}
                  </span>
                </button>
              </div>
            );
          })}
        </nav>
        <main className={e.painel} ref={painel}>
          {telas[etapa]}
          {etapa < ETAPAS.length - 1 ? (
            <div className={e.navegacao}>
              <button type="button" className="botao" disabled={etapa === 0} onClick={() => irPara(etapa - 1)}>
                ← Voltar
              </button>
              <button type="button" className="botao botao-primario" onClick={() => irPara(etapa + 1)}>
                Continuar →
              </button>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
