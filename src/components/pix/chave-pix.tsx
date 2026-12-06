"use client";

import { useActionState, useState, useTransition } from "react";
import { apagarChavePix, salvarChavePix, type ResultadoPix } from "@/app/(area)/negocios/acoes-pix";
import { TIPOS_PIX, exibirChave, type ChavePix } from "@/lib/pagamentos/pix";
import n from "@/app/(area)/negocios/negocios.module.css";

/** Cadastro da chave Pix de quem recebe comissões por indicação. */
export function CartaoChavePix({ atual, admin = false }: { atual: ChavePix | null; admin?: boolean }) {
  const [editando, setEditando] = useState(!atual);
  const [estado, enviar, salvando] = useActionState<ResultadoPix | null, FormData>(async (a, fd) => {
    const r = await salvarChavePix(a, fd);
    if (r.ok) setEditando(false);
    return r;
  }, null);
  const [apagando, iniciar] = useTransition();
  const erros = estado && !estado.ok ? (estado.erros ?? {}) : {};
  const erro = (c: string) => (erros[c] ? <span className={n.erro}>{erros[c]}</span> : null);

  return (
    <section className={n.cartao}>
      <h2>{admin ? "Chave Pix da VS" : "Sua chave Pix para receber comissões"}</h2>
      <p className={n.dica}>
        {admin
          ? "Quem fecha negócio paga a parte da VS nesta chave. Use a conta da empresa."
          : "Quando um negócio que você indicou fechar, quem prestou o serviço paga a sua parte por Pix nesta chave e anexa o comprovante. Usamos estes dados só para isso: eles aparecem apenas para quem vai te pagar e para a equipe NEXIA."}
      </p>
      {!editando && atual ? (
        <>
          <p>
            <strong>{TIPOS_PIX[atual.tipo]}:</strong> {exibirChave(atual.tipo, atual.chave)} · titular {atual.titular}
          </p>
          <div className={n.linhaBotoes}>
            <button type="button" className="botao" onClick={() => setEditando(true)}>
              Trocar chave
            </button>
            <button
              type="button"
              className="botao"
              disabled={apagando}
              onClick={() => {
                if (window.confirm("Apagar sua chave Pix? Sem ela, ninguém consegue te pagar comissões."))
                  iniciar(() => void apagarChavePix());
              }}
            >
              Apagar
            </button>
          </div>
        </>
      ) : (
        <form action={enviar}>
          <label className={n.campo}>
            Tipo da chave
            <select name="tipo" defaultValue={atual?.tipo ?? ""}>
              <option value="">Escolha…</option>
              {Object.entries(TIPOS_PIX).map(([v, r]) => (
                <option key={v} value={v}>
                  {r}
                </option>
              ))}
            </select>
            {erro("tipo")}
          </label>
          <label className={n.campo}>
            Chave
            <input
              name="chave"
              defaultValue={atual ? exibirChave(atual.tipo, atual.chave) : ""}
              maxLength={140}
              autoComplete="off"
            />
            {erro("chave")}
          </label>
          <label className={n.campo}>
            Nome do titular da conta
            <input name="titular" defaultValue={atual?.titular ?? ""} maxLength={120} />
            {erro("titular")}
          </label>
          {estado && !estado.ok && !estado.erros ? (
            <p className={n.erro} role="alert">
              {estado.erro}
            </p>
          ) : null}
          <div className={n.linhaBotoes}>
            <button type="submit" className="botao botao-primario" disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar chave"}
            </button>
            {atual ? (
              <button type="button" className="botao" onClick={() => setEditando(false)}>
                Cancelar
              </button>
            ) : null}
          </div>
        </form>
      )}
    </section>
  );
}
