import type { Metadata } from "next";
import { MENSALIDADE } from "@/lib/assinatura/virada";
import { DESCONTO_POR_AMIGO, percentualDesconto, valorMensal } from "@/lib/indicacoes/desconto";
import { origemDoSite } from "@/lib/site";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../paginas.module.css";
import c from "./indicar.module.css";
import { BotoesLink } from "./copiar";

export const metadata: Metadata = { title: "Indique e ganhe" };

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

type Indicacao = { nome: string; parceiro: boolean; contando: boolean; desde: string };
type MeuDesconto = { amigos: number; restante: number | null; valor_mensal: number | null; ciclo: string | null };

/** Link pessoal de indicação, quem já entrou por ele e quanto de desconto isso dá hoje. */
export default async function PaginaIndicar() {
  await exigirUsuarioComTermo(["membro", "parceiro"]);
  const supabase = await criarClienteServidor();
  const [{ data: codigo }, { data: lista }, { data: desconto }, { data: espera }] = await Promise.all([
    supabase.rpc("meu_codigo_indicacao"),
    supabase.rpc("minhas_indicacoes"),
    supabase.rpc("meu_desconto_indicacao"),
    supabase.rpc("minhas_indicacoes_aguardando"),
  ]);
  const aguardando = (espera ?? []) as { nome: string; desde: string }[];
  const url = codigo ? `${await origemDoSite()}/indicacao/${codigo}` : null;
  const indicacoes = (lista ?? []) as Indicacao[];
  const meu = ((desconto ?? []) as MeuDesconto[])[0];
  const amigos = meu?.amigos ?? 0;
  const restante = meu?.restante ?? 0;
  const pct = Math.round(percentualDesconto(amigos, restante) * 100);
  const valor = valorMensal(amigos, restante);
  const lancamento = meu?.ciclo === "lancamento_3m" && meu?.valor_mensal === null;

  return (
    <>
      <h1 className={estilos.titulo}>Indique e ganhe</h1>
      <p>
        Cada pessoa que entra na NEXIA pela sua indicação e está pagando vale {Math.round(DESCONTO_POR_AMIGO * 100)}% de desconto
        na sua mensalidade, enquanto ela continuar pagando. Os descontos se somam, sem teto, até zerar a sua mensalidade.
      </p>

      <section className="cartao" style={{ marginBottom: 16 }}>
        <h2>Seu link</h2>
        {url ? (
          <div className={c.link}>
            <code>{url}</code>
            <BotoesLink url={url} />
          </div>
        ) : (
          <p>Não conseguimos gerar o seu link agora. Recarregue a página em instantes.</p>
        )}
        <p style={{ color: "var(--cinza-700)", fontSize: "0.9rem" }}>
          Quem abre o link informa nome e e-mail e ganha 20% nas 3 mensalidades seguintes à entrada. A indicação vale quando a
          pessoa paga com o mesmo e-mail. Se ela entrar sem o link, peça à equipe NEXIA para registrar a indicação.
        </p>
      </section>

      <section className="cartao" style={{ marginBottom: 16 }}>
        <h2>Seu desconto hoje</h2>
        <div className={c.numeros}>
          <div>
            <strong>{amigos}</strong>
            <span>indicação(ões) pagando</span>
          </div>
          <div>
            <strong>{pct}%</strong>
            <span>de desconto na mensalidade</span>
          </div>
          <div>
            <strong>{moeda(valor)}</strong>
            <span>mensalidade com desconto (cheia: {moeda(MENSALIDADE)})</span>
          </div>
        </div>
        {restante > 0 ? (
          <p>
            Você entrou por indicação: os 20% valem em mais {restante} mensalidade(s), somados ao desconto das suas indicações.
          </p>
        ) : null}
        {lancamento ? (
          <p style={{ color: "var(--cinza-700)", fontSize: "0.9rem" }}>
            Você está nos 3 meses da condição de lançamento, já pagos. O desconto entra nas mensalidades seguintes.
          </p>
        ) : null}
      </section>

      <section className="cartao" style={{ marginBottom: 16 }}>
        <h2>Suas indicações</h2>
        {indicacoes.length || aguardando.length ? (
          <table className={c.tabela}>
            <thead>
              <tr>
                <th>Quem</th>
                <th>Desde</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {indicacoes.map((i, n) => (
                <tr key={n}>
                  <td>
                    {i.nome}
                    {i.parceiro ? " (parceiro)" : ""}
                  </td>
                  <td>{dia(i.desde)}</td>
                  <td>
                    {i.contando
                      ? "Pagando: conta para o desconto"
                      : i.parceiro
                        ? "Ainda não conta (aguardando aprovação ou pagamento)"
                        : "Ainda não conta (sem pagamento em dia)"}
                  </td>
                </tr>
              ))}
              {aguardando.map((i, n) => (
                <tr key={`a${n}`}>
                  <td>{i.nome}</td>
                  <td>{dia(i.desde)}</td>
                  <td>Abriu o seu link: aguardando o pagamento</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Ninguém entrou pela sua indicação ainda.</p>
        )}
      </section>

      <section className="cartao">
        <h2>Como funciona</h2>
        <ul className={c.regras}>
          <li>Vale para quem indica membros e parceiros. Parceiro indicado conta depois de aprovado no Hub.</li>
          <li>Conta enquanto a pessoa indicada estiver com a assinatura em dia. Se ela parar de pagar, o desconto dela sai.</li>
          <li>Parceria por permuta não conta.</li>
          <li>O desconto vale só na sua mensalidade: não vira crédito nem dinheiro.</li>
          <li>O ajuste aparece na próxima cobrança do Asaas, em até um dia.</li>
        </ul>
      </section>
    </>
  );
}
