import type { Metadata } from "next";
import { CartaoParceiro } from "@/components/parceiros/cartao";
import { linksDasLogos } from "@/lib/parceiros/logos";
import estilosParceiros from "@/components/parceiros/parceiros.module.css";
import { UFS } from "@/lib/dossie/perguntas";
import { SERVICOS_PARCEIRO, filtrarVitrine, type LinhaParceiro } from "@/lib/parceiros/perfil";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../paginas.module.css";

export const metadata: Metadata = { title: "Parceiros" };

/** Vitrine do Hub de Parceiros: só os perfis que a equipe publicou. */
export default async function PaginaParceiros({ searchParams }: { searchParams: Promise<{ servico?: string; uf?: string }> }) {
  const usuario = await exigirUsuarioComTermo();
  const ehEquipe = usuario.papel === "admin" || usuario.papel === "equipe";
  const { servico, uf } = await searchParams;
  const servicoValido = SERVICOS_PARCEIRO.some((s) => s.valor === servico) ? servico : undefined;
  const ufValida = (UFS as readonly string[]).includes(uf ?? "") ? uf : undefined;

  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("parceiros").select("*").eq("visivel", true).order("nome_publico");
  const todos = (data ?? []) as LinhaParceiro[];
  const lista = filtrarVitrine(todos, { servico: servicoValido, uf: ufValida });
  const logos = await linksDasLogos(supabase, lista);

  return (
    <>
      <h1 className={estilos.titulo}>Parceiros</h1>
      <p>
        Fornecedores selecionados pela equipe NEXIA, com condição especial para membros. Ao procurar um parceiro, diga que veio
        pela NEXIA.
      </p>
      {todos.length ? (
        <form className={estilosParceiros.filtros} method="get">
          <label>
            Serviço
            <select name="servico" defaultValue={servicoValido ?? ""}>
              <option value="">Todos</option>
              {SERVICOS_PARCEIRO.filter((s) => s.valor !== "outro").map((s) => (
                <option key={s.valor} value={s.valor}>
                  {s.rotulo}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select name="uf" defaultValue={ufValida ?? ""}>
              <option value="">Todos</option>
              {UFS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="botao">
            Filtrar
          </button>
        </form>
      ) : null}
      {lista.length ? (
        <ul className={estilosParceiros.vitrine}>
          {lista.map((p) => (
            <li key={p.perfil_id}>
              <CartaoParceiro p={p} indicar={!ehEquipe && p.perfil_id !== usuario.id} logoUrl={logos.get(p.perfil_id) ?? null} />
            </li>
          ))}
        </ul>
      ) : (
        <p className={estilos.vazio}>
          {todos.length ? "Nenhum parceiro com esse filtro." : "Os primeiros parceiros entram no Hub em breve."}
        </p>
      )}
    </>
  );
}
