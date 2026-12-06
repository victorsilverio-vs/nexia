"use client";

import { useActionState, useState, useTransition } from "react";
import { cancelarCondicao, lancarCondicao } from "@/app/(area)/equipe/acoes-condicoes";
import type { ResultadoSimples } from "@/app/(area)/equipe/acoes";
import { descreverCondicao, type Condicao } from "@/lib/assinatura/condicoes";
import estilos from "@/app/(area)/equipe/equipe.module.css";

export type CondicaoNaFicha = Condicao & { criado_em: string; criador: string | null };

const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

function situacao(c: CondicaoNaFicha, hoje: string): string {
  if (c.cancelada_em) return `cancelada em ${dia(c.cancelada_em)}`;
  if (c.tipo === "inicio_cobranca") {
    if (c.aplicada_em) return `mensalidade criada no Asaas em ${dia(c.aplicada_em)}`;
    return "aguardando (a mensalidade é criada no Asaas 10 dias antes do 1º vencimento)";
  }
  if (c.ate! < hoje) return "encerrada";
  return c.desde <= hoje ? "valendo" : "programada";
}

/** Condições da mensalidade (desconto, isenção, começar a cobrança) na ficha de membro ou parceiro. */
export function QuadroCondicoes({
  perfilId,
  condicoes,
  parceiro,
  admin,
  primeiroMes,
  semMensalidade,
}: {
  perfilId: string;
  condicoes: CondicaoNaFicha[];
  parceiro: boolean;
  admin: boolean;
  /** AAAA-MM do próximo vencimento (primeiro mês aceito). */
  primeiroMes: string;
  /** Sem mensalidade no Asaas (permuta, isento ou sem pagamento): sugere "começar a cobrança". */
  semMensalidade: boolean;
}) {
  const [estado, acao, salvando] = useActionState<ResultadoSimples | null, FormData>(lancarCondicao.bind(null, perfilId), null);
  const [tipo, setTipo] = useState(semMensalidade ? "inicio_cobranca" : "desconto");
  const [mes, setMes] = useState(primeiroMes);
  const [meses, setMeses] = useState("1");
  const [percentual, setPercentual] = useState("");
  const [valor, setValor] = useState("497,00");
  const [motivo, setMotivo] = useState("");
  const [cancelando, iniciar] = useTransition();
  const [msgCancelar, setMsgCancelar] = useState<ResultadoSimples | null>(null);
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const coisa = parceiro ? "Contribuição de Parceria" : "mensalidade";

  return (
    <div>
      {condicoes.length ? (
        <ul className={estilos.detalhe} style={{ paddingLeft: 18, margin: "0 0 12px" }}>
          {condicoes.map((c) => (
            <li key={c.id} style={{ marginBottom: 8 }}>
              <strong style={c.cancelada_em ? { textDecoration: "line-through" } : undefined}>
                {descreverCondicao(c, parceiro)}
              </strong>
              <br />
              {situacao(c, hoje)} · motivo: {c.motivo} · lançada em {dia(c.criado_em)}
              {c.criador ? ` por ${c.criador}` : ""}
              {c.erro && !c.aplicada_em && !c.cancelada_em ? <span className={estilos.erroCampo}> · {c.erro}</span> : null}
              {admin && !c.cancelada_em && !c.aplicada_em && (c.tipo === "inicio_cobranca" || c.ate! >= hoje) ? (
                <>
                  {" "}
                  <button
                    type="button"
                    className="botao"
                    disabled={cancelando}
                    onClick={() => {
                      if (!confirm("Cancelar esta condição? A pessoa não é avisada por e-mail.")) return;
                      iniciar(async () => setMsgCancelar(await cancelarCondicao(perfilId, c.id)));
                    }}
                  >
                    Cancelar
                  </button>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className={estilos.detalhe}>Nenhuma condição lançada. Vale o contrato e os descontos por indicação.</p>
      )}
      {msgCancelar ? (
        <p className={msgCancelar.ok ? estilos.mensagemOk : estilos.mensagemErro}>
          {msgCancelar.ok ? msgCancelar.mensagem : msgCancelar.erro}
        </p>
      ) : null}

      {admin ? (
        <form action={acao} className={estilos.formulario}>
          <label>
            Tipo
            <select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="desconto">Desconto por um período</option>
              <option value="isencao">Isenção por um período</option>
              <option value="inicio_cobranca">Começar a cobrança (quem está sem {coisa})</option>
            </select>
          </label>
          <label>
            {tipo === "inicio_cobranca" ? "Mês do 1º vencimento (dia 15)" : "A partir do vencimento de"}
            <input type="month" name="mes" value={mes} min={primeiroMes} onChange={(e) => setMes(e.target.value)} required />
          </label>
          {tipo === "inicio_cobranca" ? (
            <label>
              Valor mensal (R$)
              <input name="valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
            </label>
          ) : (
            <label>
              Quantos meses
              <input type="number" name="meses" min={1} max={24} value={meses} onChange={(e) => setMeses(e.target.value)} />
            </label>
          )}
          {tipo === "desconto" ? (
            <label>
              Desconto (%)
              <input
                name="percentual"
                inputMode="decimal"
                value={percentual}
                onChange={(e) => setPercentual(e.target.value)}
                placeholder="Ex.: 30"
              />
            </label>
          ) : null}
          <label>
            Motivo (anotação interna; não vai para a pessoa)
            <input
              name="motivo"
              value={motivo}
              maxLength={500}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: compensação pela comissão do negócio X"
            />
          </label>
          <p className={estilos.detalhe}>
            A pessoa recebe por e-mail o combinado (sem o motivo). Soma com o desconto por indicação. Mês isento ou zerado: a
            plataforma apaga a cobrança daquele mês no Asaas.
          </p>
          {estado ? (
            <p className={estado.ok ? estilos.mensagemOk : estilos.mensagemErro}>{estado.ok ? estado.mensagem : estado.erro}</p>
          ) : null}
          <button type="submit" className="botao" disabled={salvando}>
            {salvando ? "Registrando…" : "Registrar condição"}
          </button>
        </form>
      ) : null}
    </div>
  );
}
