"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BuscaPessoa } from "@/components/busca-pessoa/busca-pessoa";
import { SERVICOS_VS } from "@/lib/negocios/regras";
import { registrarNegocio, type Resultado } from "../acoes";
import n from "../negocios.module.css";

export type Pessoa = { id: string; nome: string; tipo?: "membro" | "parceiro" | "vs" };

type Props = {
  tipo: "indiquei" | "equipe";
  prestadores: Pessoa[];
  indicadores: Pessoa[];
  sugestoes: string[];
  /** Membros que podem ser o cliente da indicação (só nomes). */
  membros: Pessoa[];
  prestadorInicial: string;
  /** Vem do botão da lista: "Indicar cliente externo" ou "Indicar um membro". */
  clienteInicial: "externo" | "membro" | "";
  hoje: string;
};

export function FormularioNovo({
  tipo,
  prestadores,
  indicadores,
  sugestoes,
  membros,
  prestadorInicial,
  clienteInicial,
  hoje,
}: Props) {
  const [cliente, setCliente] = useState<"externo" | "membro" | "">(clienteInicial);
  const [estado, enviar, pendente] = useActionState<Resultado | null, FormData>(registrarNegocio.bind(null, tipo), null);
  const router = useRouter();
  const [para, setPara] = useState<"membro" | "parceiro" | "vs" | "">(
    prestadores.find((p) => p.id === prestadorInicial)?.tipo ?? "",
  );
  const vs = prestadores.find((p) => p.tipo === "vs");
  const opcoesPara: ("membro" | "parceiro" | "vs")[] = vs ? ["membro", "parceiro", "vs"] : ["membro", "parceiro"];
  const listaServicos = para === "vs" ? SERVICOS_VS : sugestoes;
  const erros = estado && !estado.ok ? (estado.erros ?? {}) : {};

  useEffect(() => {
    if (estado?.ok && estado.id) router.push(`/negocios/${estado.id}`);
  }, [estado, router]);

  const erro = (c: string) => (erros[c] ? <span className={n.erro}>{erros[c]}</span> : null);

  return (
    <form action={enviar} className={n.cartao}>
      {clienteInicial ? (
        // Veio de um dos botões ("Indicar cliente externo" / "Indicar um membro"): não pergunta de novo.
        <input type="hidden" name="cliente_tipo" value={clienteInicial} />
      ) : null}
      <fieldset className={n.campo} hidden={clienteInicial === "externo"}>
        {clienteInicial ? null : (
          <>
            <legend>Quem é o cliente?</legend>
            <div className={n.escolhaTipo}>
              {(["externo", "membro"] as const).map((t) => (
                <label key={t}>
                  <input
                    type="radio"
                    name="cliente_tipo"
                    value={t}
                    checked={cliente === t}
                    onChange={() => setCliente(t)}
                    required
                  />
                  {t === "externo" ? "Uma pessoa ou empresa de fora" : "Um membro da NEXIA"}
                </label>
              ))}
            </div>
          </>
        )}
        {cliente === "membro" ? (
          <span className={n.dica}>
            {tipo === "equipe"
              ? "Indicação da VS: o contato do membro vai direto para quem vai atender."
              : "O membro recebe um aviso e aceita antes de o contato dele ir para quem vai atender."}
          </span>
        ) : null}
      </fieldset>
      {cliente === "membro" ? (
        <label className={n.campo}>
          Qual membro?
          <BuscaPessoa name="cliente_membro" opcoes={membros} modo="id" required />
          {erro("cliente_membro")}
        </label>
      ) : null}

      {tipo === "indiquei" ? (
        <>
          <fieldset className={n.campo}>
            <legend>A indicação é para</legend>
            <div className={n.escolhaTipo}>
              {opcoesPara.map((t) => (
                <label key={t}>
                  <input type="radio" name="para" value={t} checked={para === t} onChange={() => setPara(t)} required />
                  {t === "membro"
                    ? "Um membro"
                    : t === "parceiro"
                      ? "Um parceiro do Hub"
                      : "A VS (estudos, projetos, business plan)"}
                </label>
              ))}
            </div>
            <span className={n.dica}>
              {para === "vs"
                ? "A VS Desenvolvimento Imobiliário atende o cliente. Você recebe 10% de cada pagamento que ele fizer."
                : para === "parceiro"
                  ? "Aparecem os parceiros com perfil publicado no Hub."
                  : para === "membro"
                    ? "Aparecem os membros que já enviaram o dossiê."
                    : "Escolha para ver os nomes."}
            </span>
          </fieldset>
          {para === "vs" && vs ? (
            <input type="hidden" name="prestador" value={vs.id} />
          ) : para ? (
            <label className={n.campo}>
              {para === "membro" ? "Qual membro?" : "Qual parceiro?"}
              <BuscaPessoa
                key={para}
                name="prestador"
                opcoes={prestadores.filter((p) => p.tipo === para)}
                modo="id"
                idInicial={prestadorInicial}
                required
              />
              {erro("prestador")}
            </label>
          ) : null}
        </>
      ) : tipo === "equipe" ? (
        <label className={n.campo}>
          Prestador (quem vai atender o cliente)
          <BuscaPessoa name="prestador" opcoes={prestadores} modo="id" idInicial={prestadorInicial} required />
          {erro("prestador")}
        </label>
      ) : null}

      {tipo === "equipe" ? (
        <>
          <label className={n.campo}>
            Quem indicou
            <span className={n.dica}>Em branco: Equipe NEXIA (VS).</span>
            <BuscaPessoa name="indicador" opcoes={indicadores} modo="id" placeholder="Equipe NEXIA (VS)" />
            {erro("indicador")}
          </label>
          <label className={n.campo}>
            Data da indicação
            <input type="date" name="indicado_em" defaultValue={hoje} max={hoje} required />
            {erro("indicado_em")}
          </label>
        </>
      ) : null}

      {cliente !== "membro" ? (
        <>
          <label className={n.campo}>
            Cliente (nome da pessoa ou empresa)
            <input name="cliente_nome" maxLength={200} required />
            {erro("cliente_nome")}
          </label>
          <label className={n.campo}>
            Contato do cliente
            <span className={n.dica}>WhatsApp ou e-mail. Fica visível só para o prestador, quem indicou e a equipe.</span>
            <input name="cliente_contato" maxLength={200} />
          </label>
        </>
      ) : null}
      <label className={n.campo}>
        Serviço
        {tipo !== "indiquei" && listaServicos.length ? (
          <span className={n.dica}>Use o nome do serviço como está no seu acordo comercial.</span>
        ) : null}
        <input name="servico" maxLength={200} required list={listaServicos.length ? "servicos-matriz" : undefined} />
        {listaServicos.length ? (
          <datalist id="servicos-matriz">
            {listaServicos.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        ) : null}
        {erro("servico")}
      </label>

      <label className={n.campo}>
        Observações (opcional)
        <textarea name="descricao" rows={3} maxLength={2000} />
      </label>

      {estado && !estado.ok ? (
        <p className={n.erro} role="alert">
          {estado.erro}
        </p>
      ) : null}
      <div className={n.linhaBotoes}>
        <button type="submit" className="botao botao-primario" disabled={pendente}>
          {pendente ? "Registrando…" : "Registrar"}
        </button>
      </div>
    </form>
  );
}
