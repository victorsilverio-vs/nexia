import type { Metadata } from "next";
import { ETAPAS } from "@/lib/empreendimentos/do-dossie";
import { AVISO_MODELO, BUCKET_BIBLIOTECA, nomeParaBaixar, porCategoria, type Modelo } from "@/lib/biblioteca/modelos";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../paginas.module.css";
import b from "./biblioteca.module.css";
import { tiposSemModelo } from "@/lib/biblioteca/tipos";
import { EditarModelo, ModelosQueFaltam, NovoModelo } from "./admin";

export const metadata: Metadata = { title: "Biblioteca" };

export default async function PaginaBiblioteca() {
  const usuario = await exigirUsuarioComTermo(["admin", "equipe", "membro"]);
  const admin = usuario.papel === "admin";
  const supabase = await criarClienteServidor();
  // O RLS devolve ao membro só os modelos publicados da etapa dele; à equipe e ao admin, todos.
  const { data } = await supabase
    .from("biblioteca_modelos")
    .select("id, titulo, descricao, categoria, etapa_minima, arquivo, nome_arquivo, publicado, tipo, atualizado_em");
  const modelos = (data ?? []) as Modelo[];

  const links = new Map<number, string>();
  await Promise.all(
    modelos.map(async (m) => {
      const { data: l } = await supabase.storage
        .from(BUCKET_BIBLIOTECA)
        .createSignedUrl(m.arquivo, 60 * 60, { download: nomeParaBaixar(m.titulo, m.arquivo) });
      if (l?.signedUrl) links.set(m.id, l.signedUrl);
    }),
  );
  const categorias = [...new Set(modelos.map((m) => m.categoria))].sort((a, c) => a.localeCompare(c, "pt-BR"));

  return (
    <>
      <h1 className={estilos.titulo}>Biblioteca</h1>
      <p>Modelos de contrato e documentos para usar no seu empreendimento.</p>
      <p className={b.aviso}>{AVISO_MODELO}</p>

      {admin ? (
        <>
          <ModelosQueFaltam faltam={tiposSemModelo(modelos)} categorias={categorias} />
          <NovoModelo categorias={categorias} />
        </>
      ) : null}

      {modelos.length === 0 ? (
        <p className={estilos.vazio}>
          {usuario.papel === "membro"
            ? "Ainda não há modelos para a sua etapa. Novos modelos aparecem conforme o seu empreendimento avança."
            : "Nenhum modelo ainda."}
        </p>
      ) : (
        porCategoria(modelos).map(([categoria, lista]) => (
          <section key={categoria}>
            <h2 className={b.categoria}>{categoria}</h2>
            <ul className={b.lista}>
              {lista.map((m) => (
                <li key={m.id} className="cartao">
                  <div className={b.modelo}>
                    <div className={b.texto}>
                      <h3>{m.titulo}</h3>
                      {m.descricao ? <p>{m.descricao}</p> : null}
                      {usuario.papel !== "membro" ? (
                        <p className={b.detalhe}>
                          {m.publicado ? "Publicado" : "Não publicado"} · membros veem a partir da etapa {m.etapa_minima} (
                          {ETAPAS[m.etapa_minima - 1]})
                        </p>
                      ) : null}
                    </div>
                    {links.get(m.id) ? (
                      <a className="botao botao-primario" href={links.get(m.id)}>
                        Baixar
                      </a>
                    ) : null}
                  </div>
                  {admin ? <EditarModelo modelo={m} categorias={categorias} /> : null}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {usuario.papel === "membro" ? (
        <p className={b.detalhe} style={{ marginTop: 24 }}>
          Novos modelos aparecem conforme o seu empreendimento avança nas etapas.
        </p>
      ) : null}
    </>
  );
}
