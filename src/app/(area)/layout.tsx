import Link from "next/link";
import { redirect } from "next/navigation";
import { bloqueado, type Acesso } from "@/lib/assinatura/acesso";
import { meuAcesso } from "@/lib/assinatura/servidor";
import { Marca } from "@/components/marca";
import { menuPara, ROTULO_PAPEL } from "@/lib/auth/papeis";
import { exigirUsuario } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import estilos from "./area.module.css";

/** Moldura das telas logadas: cabeçalho, menu por papel e sair. */
export default async function LayoutArea({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  let cupula = false;
  let acordos = false;
  if (usuario.papel === "membro" || usuario.papel === "parceiro") {
    const supabase = await criarClienteServidor();
    const [{ data }, { count }] = await Promise.all([
      usuario.papel === "membro"
        ? supabase.from("membros_cupula").select("perfil_id").eq("perfil_id", usuario.id).maybeSingle()
        : Promise.resolve({ data: null }),
      // O RLS só devolve os acordos da própria pessoa já enviados.
      supabase.from("acordos_comerciais").select("id", { count: "exact", head: true }).eq("perfil_id", usuario.id),
    ]);
    cupula = Boolean(data);
    acordos = Boolean(count);
  }
  const menu = menuPara(usuario.papel, { cupula, acordos });
  // Assinatura em atraso há mais de 5 dias ou cancelada há mais de 30: só a página de aviso abre.
  const assinante = usuario.papel === "membro" || usuario.papel === "parceiro";
  const acesso: Acesso = assinante ? await meuAcesso() : { tipo: "liberado" };
  if (bloqueado(acesso)) redirect("/acesso");

  return (
    <div className={estilos.moldura}>
      <header className={estilos.cabecalho}>
        <div className={estilos.faixa}>
          <Link href="/" aria-label="Início" className={estilos.logo}>
            <Marca escuro />
          </Link>
          <div className={estilos.usuario}>
            <span className={estilos.nomeUsuario}>{usuario.nome || usuario.email}</span>
            <span className="etiqueta">{ROTULO_PAPEL[usuario.papel]}</span>
            <form action="/sair" method="post">
              <button type="submit" className={estilos.sair}>
                Sair
              </button>
            </form>
          </div>
        </div>
        {menu.length > 1 ? (
          <nav aria-label="Principal" className={estilos.menu}>
            <ul className={estilos.menuItens}>
              {menu.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.rotulo}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>
      <main className={estilos.conteudo}>
        {acesso.tipo === "atraso" ? (
          <p className={estilos.alerta} role="status">
            Sua mensalidade está em aberto. Para não perder o acesso, pague até {dataBR(acesso.suspendeEm, -1)}. O boleto ou Pix
            está no e-mail do Asaas; dúvidas, fale com a equipe NEXIA.
          </p>
        ) : acesso.tipo === "cancelada" ? (
          <p className={estilos.alerta} role="status">
            Sua assinatura foi cancelada. Você pode baixar seus documentos e estudos até {dataBR(acesso.ate)}.
          </p>
        ) : null}
        {children}
      </main>
      {usuario.papel === "membro" || usuario.papel === "parceiro" ? (
        <footer className={estilos.rodape}>
          <Link href="/cancelar">Pedido de cancelamento</Link>
        </footer>
      ) : null}
    </div>
  );
}

/** Data em Brasília; `ajusteDias` -1 mostra o último dia antes do instante dado. */
function dataBR(d: Date, ajusteDias = 0) {
  return new Date(d.getTime() + ajusteDias * 86_400_000).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
