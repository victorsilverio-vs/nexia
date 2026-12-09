import type { Metadata } from "next";
import { exigirUsuario } from "@/lib/auth/sessao";
import { carregarSalas, proximaDaSala } from "@/lib/encontros";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "../../paginas.module.css";
import estilosEnc from "./encontros.module.css";
import { FormularioSala } from "./formulario";

export const metadata: Metadata = { title: "Encontros" };

export default async function PaginaEncontros() {
  await exigirUsuario(["admin"]);
  const supabase = await criarClienteServidor();
  const [salas, { count }] = await Promise.all([
    carregarSalas(supabase),
    supabase.from("membros_cupula").select("perfil_id", { count: "exact", head: true }),
  ]);
  return (
    <>
      <h1 className={estilos.titulo}>Encontros</h1>
      <p>
        Dia, horário e link de cada encontro. Os membros veem na página inicial, com a próxima data e o botão para entrar na sala,
        e recebem lembrete por e-mail. Mudou o link? Cole o novo aqui e salve. Membros da Cúpula hoje: {count ?? 0} (marque na
        ficha de cada membro).
      </p>
      <div className={estilosEnc.lista}>
        {salas.map((s) => (
          <FormularioSala key={s.tipo} sala={s} proxima={proximaDaSala(s)} />
        ))}
      </div>
    </>
  );
}
