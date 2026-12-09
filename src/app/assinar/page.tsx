import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { faixaVigente, ofertaVigente } from "@/lib/assinatura/agenda";
import { podeCadastrarMembros } from "@/lib/auth/papeis";
import { obterUsuarioAtual } from "@/lib/auth/sessao";
import estilos from "./assinar.module.css";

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
    texto: "Profissionais e membros do ecossistema, apresentados quando o seu projeto precisa deles.",
  },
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
              <p className={estilos.sub}>
                A NEXIA é a plataforma de assessoria em desenvolvimento imobiliário do Ecossistema VS, com olhar de sócio, do
                terreno ao resultado.
              </p>
            </div>

            <div className={estilos.cartaoPreco}>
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
                    Total de {moeda(faixa.valorTotal!)} pelos 3 primeiros meses. Depois, {moeda(497)} por mês, sem fidelidade.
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
