"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { registrarNegocio, type Resultado } from "../acoes";
import n from "../negocios.module.css";

export type Pessoa = { id: string; nome: string };

type Props = {
  tipo: "recebi" | "indiquei" | "equipe";
  prestadores: Pessoa[];
  indicadores: Pessoa[];
  sugestoes: string[];
  prestadorInicial: string;
  hoje: string;
};

export function FormularioNovo({ tipo, prestadores, indicadores, sugestoes, prestadorInicial, hoje }: Props) {
  const [estado, enviar, pendente] = useActionState<Resultado | null, FormData>(registrarNegocio.bind(null, tipo), null);
  const router = useRouter();
  const erros = estado && !estado.ok ? (estado.erros ?? {}) : {};

  useEffect(() => {
    if (estado?.ok && estado.id) router.push(`/negocios/${estado.id}`);
  }, [estado, router]);

  const erro = (c: string) => (erros[c] ? <span className={n.erro}>{erros[c]}</span> : null);

  return (
    <form action={enviar} className={n.cartao}>
      {tipo !== "recebi" ? (
        <label className={n.campo}>
          {tipo === "indiquei" ? "Para quem é a indicação?" : "Prestador (quem vai atender o cliente)"}
          <select name="prestador" defaultValue={prestadorInicial} required>
            <option value="">Escolha…</option>
            {prestadores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
          {erro("prestador")}
        </label>
      ) : null}

      {tipo === "equipe" ? (
        <>
          <label className={n.campo}>
            Quem indicou
            <select name="indicador" defaultValue="">
              <option value="">Equipe NEXIA (VS)</option>
              {indicadores.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
            {erro("indicador")}
          </label>
          <label className={n.campo}>
            Data da indicação
            <input type="date" name="indicado_em" defaultValue={hoje} max={hoje} required />
            {erro("indicado_em")}
          </label>
        </>
      ) : null}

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
      <label className={n.campo}>
        Serviço
        {sugestoes.length ? <span className={n.dica}>Use o nome do serviço como está no seu acordo comercial.</span> : null}
        <input name="servico" maxLength={200} required list={sugestoes.length ? "servicos-matriz" : undefined} />
        {sugestoes.length ? (
          <datalist id="servicos-matriz">
            {sugestoes.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        ) : null}
        {erro("servico")}
      </label>

      {tipo === "recebi" ? (
        <label className={n.campo}>
          Quem indicou o cliente?
          <span className={n.dica}>Nome do membro ou parceiro, ou “equipe NEXIA”, “live de quarta”… A equipe confere.</span>
          <input name="indicador_informado" maxLength={200} required />
          {erro("indicador_informado")}
        </label>
      ) : null}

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
