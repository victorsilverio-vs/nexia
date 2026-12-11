import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { faixaVigente, ofertaVigente } from "@/lib/assinatura/agenda";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import estilos from "./assinar.module.css";
import { TelasDaPlataforma } from "./telas";

// Sempre calculada na hora: preço, prazo e link mudam sozinhos conforme a agenda.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Assinar a NEXIA",
  description: "Assessoria em desenvolvimento imobiliário do Ecossistema VS, com olhar de sócio, do terreno ao resultado.",
};

const moeda = (v: number) =>
  v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
    maximumFractionDigits: 2,
  });

const diaEmSP = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** "hoje, 23h59" quando a condição acaba no mesmo dia; senão "quarta-feira, 09/12, 23h59". */
function quando(fim: Date, agora: Date): string {
  const ultimoMinuto = new Date(fim.getTime() - 60_000);
  if (diaEmSP(ultimoMinuto) === diaEmSP(agora)) return "hoje, 23h59";
  const dia = ultimoMinuto.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "numeric",
    month: "numeric",
  });
  return `${dia}, 23h59`;
}

const RECEBE = [
  {
    titulo: "Diagnóstico e plano com Victor",
    texto: "Plano de ação personalizado nas 7 etapas, a partir do seu dossiê, revisado e aprovado pelo Victor.",
  },
  { titulo: "Acompanhamento coletivo", texto: "Board quinzenal de acompanhamento e live semanal com estudos de caso." },
  {
    titulo: "Ferramentas",
    texto: "Estudo de mercado, viabilidade com 27 cenários e business plan, com números do motor de cálculo da VS.",
  },
  {
    titulo: "Hub de parceiros e conexões",
    texto:
      "Profissionais e membros do ecossistema, apresentados quando o seu projeto precisa deles. No Hub de parceiros, você encontra advogado, topografia, crédito e construtora selecionados pela equipe, com condição especial para membros.",
  },
  {
    titulo: "Encontro NEXIA anual",
    texto: "Membros, parceiros e investidores do ecossistema, juntos num só lugar. O 1º será em 2027, em Brasília ou São Paulo.",
  },
];

const ETAPAS = [
  "Oportunidades e terrenos",
  "Mercado e produto",
  "Viabilidade e estruturação",
  "Capital e investimentos",
  "Projetos e aprovações",
  "Comercialização",
  "Construção e execução",
];

const NUMEROS = [
  { valor: "20+", texto: "anos no mercado imobiliário" },
  { valor: "200+", texto: "projetos em 9 estados" },
  { valor: "R$ 150 mi+", texto: "de VGV estruturado em 2026" },
  { valor: "5", texto: "negócios fechados com parceiros" },
  { valor: "6", texto: "empreendimentos fechados em parceria, em estruturação" },
];

/** Admin e equipe podem ver a página como ela estará numa data: /assinar?previa=2026-12-09T21:00:00-03:00 */
async function dataDaPrevia(previa: string | undefined): Promise<Date | null> {
  if (!previa || previa.length > 40) return null;
  const data = previa === "agora" ? new Date() : new Date(previa);
  if (Number.isNaN(data.getTime())) return null;
  const usuario = await obterUsuarioAtual().catch(() => null);
  return usuario && podeCadastrarMembros(usuario.papel) ? data : null;
}

export default async function PaginaAssinar({ searchParams }: { searchParams: Promise<{ previa?: string }> }) {
  const { previa } = await searchParams;
  const dataPrevia = await dataDaPrevia(previa);
  const agora = dataPrevia ?? new Date();
  const oferta = ofertaVigente(agora);
  if (!oferta) {
    if (dataPrevia) {
      return <p className={estilos.faixaPrevia}>Prévia: nessa data, quem abre /assinar vai direto para o grupo do WhatsApp.</p>;
    }
    redirect(faixaVigente(agora).destino);
  }

  const { faixa, parcela, terminaEm, proxima } = oferta;
  const lancamento = faixa.ciclo === "lancamento_3m";
  const desconto = faixa.rotulo.match(/(\d+)%/)?.[1];
  const duvidas = [
    {
      pergunta: "É um curso?",
      resposta: "Não. Tem aulas curtas, mas o centro é o seu plano de ação, acompanhado por Victor e pelo grupo.",
    },
    {
      pergunta: "Preciso já ter um terreno?",
      resposta: "Não. O plano começa de onde você está, seja na ideia, com um terreno em vista ou com projeto em andamento.",
    },
    {
      pergunta: "Tem fidelidade?",
      resposta: lancamento
        ? `A condição de lançamento vale para os 3 primeiros meses. Depois, ${moeda(497)} por mês, sem fidelidade.`
        : "Não. A assinatura é mensal e você cancela quando quiser.",
    },
    {
      pergunta: "Como são os encontros?",
      resposta: "Online, pelo Zoom: live às quartas, 18h, e board quinzenal. As gravações ficam disponíveis na plataforma.",
    },
    {
      pergunta: "Vai ter evento presencial?",
      resposta: "Sim. Em 2027 acontece o 1º Encontro NEXIA, em Brasília ou São Paulo. A data sai em breve.",
    },
  ];

  return (
    <div className={estilos.pagina}>
      {dataPrevia ? (
        <p className={estilos.faixaPrevia}>
          Prévia de como a página fica em{" "}
          {dataPrevia.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}. Só
          admin e equipe veem esta faixa.
        </p>
      ) : null}
      <header className={estilos.topo}>
        <div className={estilos.wrap}>
          <a href="https://www.nexiavs.com.br" className={estilos.marca}>
            NEXIA <span>by Ecossistema VS™</span>
          </a>
        </div>
      </header>

      <main>
        <section className={estilos.hero}>
          <div className={`${estilos.wrap} ${estilos.heroGrade}`}>
            <div>
              <p className={estilos.olho}>
                {lancamento ? `Condição de lançamento · ${desconto}% de desconto` : "Assinatura NEXIA"}
              </p>
              <h1>Você não precisa incorporar sozinho.</h1>
            </div>

            <div className={estilos.heroDetalhes}>
              <p className={estilos.sub}>
                A NEXIA é a plataforma de assessoria em desenvolvimento imobiliário do Ecossistema VS, com olhar de sócio, do
                terreno ao resultado.
              </p>
              <ul className={estilos.entrega}>
                <li>Reunião individual com Victor e plano de ação nas 7 etapas</li>
                <li>Viabilidade com 27 cenários, estudo de mercado e business plan</li>
                <li>Live toda quarta e board quinzenal de acompanhamento</li>
              </ul>
              <p className={estilos.credencial}>
                Conduzida por Victor Silvério: 20+ anos no mercado imobiliário e 200+ projetos em 9 estados.
              </p>
            </div>

            <div className={`${estilos.cartaoPreco} ${estilos.heroCartao}`}>
              {lancamento ? (
                <>
                  <p className={estilos.chamadaDesconto}>Hoje você entra com {desconto}% de desconto</p>
                  <p className={estilos.precoCheio}>
                    <s>3x de {moeda(497)}</s>
                  </p>
                  <p className={estilos.preco}>
                    3x de <strong>{moeda(parcela)}</strong>
                  </p>
                  <p className={estilos.total}>
                    <strong>Total de {moeda(faixa.valorTotal!)}</strong> pelos 3 primeiros meses. Depois, {moeda(497)} por mês,
                    sem fidelidade.
                  </p>
                </>
              ) : (
                <>
                  <p className={estilos.rotuloPreco}>Assinatura mensal</p>
                  <p className={estilos.preco}>
                    <strong>{moeda(parcela)}</strong> por mês
                  </p>
                  <p className={estilos.depois}>Sem fidelidade.</p>
                </>
              )}

              <a href={faixa.destino} className={estilos.botao} rel="noopener">
                Garantir minha vaga
              </a>
              <p className={estilos.garantia}>
                <strong>Garantia de 7 dias:</strong> se não for para você, devolvemos o valor, sem perguntas.
              </p>

              {terminaEm ? (
                <p className={estilos.prazo}>
                  <strong>Só até {quando(terminaEm, agora)}.</strong>
                  {proxima ? (
                    <>
                      {" "}
                      Amanhã o valor sobe para{" "}
                      <strong>{proxima.parcela === 497 ? `${moeda(497)} por mês` : `3x de ${moeda(proxima.parcela)}`}</strong>.
                    </>
                  ) : null}
                </p>
              ) : null}
              <p className={estilos.seguro}>Pagamento seguro pelo Asaas.</p>
            </div>
          </div>
        </section>

        <section className={estilos.secao}>
          <div className={estilos.wrap}>
            <p className={estilos.olhoEscuro}>Por dentro da plataforma</p>
            <h2 className={estilos.tituloSecao}>Veja o que você vai encontrar.</h2>
            <p className={estilos.linhaSecao}>As telas usam um empreendimento de exemplo.</p>
            <TelasDaPlataforma />
          </div>
        </section>

        <section className={`${estilos.secao} ${estilos.secaoClara} ${estilos.secaoCurta}`}>
          <div className={estilos.wrap}>
            <p className={estilos.olhoEscuro}>As 7 etapas</p>
            <ol className={estilos.etapas}>
              {ETAPAS.map((e, i) => (
                <li key={e}>
                  <span>{i + 1}</span>
                  {e}
                </li>
              ))}
            </ol>
            <p className={estilos.linhaEtapas}>Você entra na etapa em que está, com ou sem terreno.</p>
          </div>
        </section>

        <section className={estilos.secao}>
          <div className={estilos.wrap}>
            <p className={estilos.olhoEscuro}>O que você recebe</p>
            <div className={estilos.grade}>
              {RECEBE.map((r) => (
                <div key={r.titulo} className={estilos.item}>
                  <h2>{r.titulo}</h2>
                  <p>{r.texto}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={estilos.faixaSociedade}>
          <div className={estilos.wrap}>
            <p>
              <strong>A VS só entra como sócia em projeto validado.</strong> Só projeto validado pode vir a receber capital da VS
              Capital. Não é promessa, é critério: a gente faz negócio com quem está dentro da plataforma, andando etapa por
              etapa.
            </p>
          </div>
        </section>

        <section className={estilos.quemConduz}>
          <div className={estilos.wrap}>
            <p className={estilos.olho}>Quem conduz</p>
            <h2>Victor Silvério</h2>
            <p className={estilos.cargo}>Arquiteto e incorporador.</p>
            <ul className={estilos.numeros}>
              {NUMEROS.map((n) => (
                <li key={n.valor}>
                  <strong>{n.valor}</strong>
                  <span>{n.texto}</span>
                </li>
              ))}
            </ul>
            <p className={estilos.estados}>VS sócia de empreendimentos em SC, RS, RJ, MG, GO e ES.</p>
          </div>
        </section>

        <section className={`${estilos.secao} ${estilos.secaoClara}`}>
          <div className={estilos.wrap}>
            <p className={estilos.olhoEscuro}>Depois do pagamento</p>
            <ol className={estilos.passos}>
              <li>
                <strong>Acesso na hora.</strong> Você recebe no e-mail informado no pagamento o link para entrar na plataforma.
              </li>
              <li>
                <strong>Dossiê.</strong> Preenche a sua ficha: experiência, terreno, capital, o que oferece e o que procura.
              </li>
              <li>
                <strong>Reunião com Victor.</strong> Diagnóstico individual. Você sai com o seu plano de ação pronto na
                plataforma.
              </li>
            </ol>
            <a href={faixa.destino} className={`${estilos.botao} ${estilos.botaoAuto}`} rel="noopener">
              Garantir minha vaga
            </a>
          </div>
        </section>

        <section className={estilos.secao}>
          <div className={estilos.wrap}>
            <p className={estilos.olhoEscuro}>Dúvidas</p>
            <div className={estilos.duvidas}>
              {duvidas.map((d) => (
                <details key={d.pergunta}>
                  <summary>{d.pergunta}</summary>
                  <p>{d.resposta}</p>
                </details>
              ))}
              <details>
                <summary>E se eu tiver dúvida antes de assinar?</summary>
                <p>
                  Fale com a gente no WhatsApp:{" "}
                  <a href="https://wa.me/5561998076095" rel="noopener">
                    (61) 99807-6095
                  </a>
                </p>
              </details>
            </div>
          </div>
        </section>

        <section className={estilos.fechamento}>
          <div className={estilos.wrap}>
            <h2>Não é curso: é o seu empreendimento, acompanhado toda semana.</h2>
            <a href={faixa.destino} className={`${estilos.botao} ${estilos.botaoAuto}`} rel="noopener">
              Garantir minha vaga
            </a>
            {terminaEm ? <p className={estilos.prazoFechamento}>Condição válida só até {quando(terminaEm, agora)}.</p> : null}
          </div>
        </section>
      </main>

      <footer className={estilos.rodape}>
        <div className={`${estilos.wrap} ${estilos.rodapeLinha}`}>
          <span>© 2026 by Ecossistema VS</span>
          <span>
            <a href="mailto:contato@ecossistemavs.com.br">contato@ecossistemavs.com.br</a> · (61) 99807-6095
          </span>
        </div>
      </footer>
    </div>
  );
}
