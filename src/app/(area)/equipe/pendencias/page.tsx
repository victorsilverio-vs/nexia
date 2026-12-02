import type { Metadata } from "next";
import { CartaoPendencia } from "@/components/pendencias/cartao";
import estilosP from "@/components/pendencias/pendencias.module.css";
import { exigirUsuario } from "@/lib/auth/sessao";
import { carregarPendencias } from "@/lib/pendencias";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";

export const metadata: Metadata = { title: "Pendências" };

export default async function PaginaPendenciasEquipe() {
  const usuario = await exigirUsuario(["admin", "equipe"]);
  const supabase = await criarClienteServidor();
  const [abertas, concluidas] = await Promise.all([
    carregarPendencias(supabase, { abertas: true, atribuidaA: usuario.id }),
    carregarPendencias(supabase, { abertas: false, atribuidaA: usuario.id, limite: 20 }),
  ]);

  return (
    <>
      <h1 className={estilos.titulo}>Pendências delegadas a você</h1>
      {abertas.length ? (
        <div className={estilosP.lista}>
          {abertas.map((p) => (
            <CartaoPendencia key={p.id} p={p} equipe={[]} podeDelegar={false} />
          ))}
        </div>
      ) : (
        <p className={estilos.vazio}>Nada delegado a você agora.</p>
      )}
      {concluidas.length ? (
        <>
          <h2 className={estilosP.subtitulo}>Concluídas recentemente</h2>
          <div className={estilosP.lista}>
            {concluidas.map((p) => (
              <CartaoPendencia key={p.id} p={p} equipe={[]} podeDelegar={false} />
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}
