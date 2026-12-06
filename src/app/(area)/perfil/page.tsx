import type { Metadata } from "next";
import { CartaoParceiro } from "@/components/parceiros/cartao";
import estilosParceiros from "@/components/parceiros/parceiros.module.css";
import { deLinha, perfilCompleto, type LinhaParceiro } from "@/lib/parceiros/perfil";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirUsuarioComTermo } from "@/lib/termos/servidor";
import estilos from "../paginas.module.css";
import { FormularioPerfilParceiro } from "./formulario";
import { LogoParceiro } from "./logo";
import { linksDasLogos } from "@/lib/parceiros/logos";

export const metadata: Metadata = { title: "Meu perfil no Hub" };

export default async function PaginaPerfil() {
  const usuario = await exigirUsuarioComTermo(["parceiro"]);

  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("parceiros").select("*").eq("perfil_id", usuario.id).maybeSingle();
  const linha = data as LinhaParceiro | null;
  const logoUrl = linha ? ((await linksDasLogos(supabase, [linha])).get(linha.perfil_id) ?? null) : null;

  return (
    <>
      <h1 className={estilos.titulo}>Meu perfil no Hub</h1>
      <p className={estilosParceiros.status}>
        {linha?.visivel ? (
          <span className="etiqueta">Visível para os membros</span>
        ) : perfilCompleto(linha) ? (
          <span>Perfil completo. A equipe NEXIA revisa e publica no Hub em breve.</span>
        ) : (
          <span>Preencha o perfil: é ele que os membros veem no Hub de Parceiros. Depois a equipe NEXIA revisa e publica.</span>
        )}
      </p>
      <LogoParceiro perfilId={usuario.id} url={logoUrl} />
      <FormularioPerfilParceiro inicial={deLinha(linha)} />
      {linha ? (
        <>
          <h2 className={estilos.titulo}>Como os membros veem</h2>
          <CartaoParceiro p={linha} logoUrl={logoUrl} />
        </>
      ) : null}
    </>
  );
}
