-- O membro que foi indicado como cliente acompanha o andamento depois de aceitar (só o passo, sem valores).

drop function public.indicacoes_como_cliente();

create function public.indicacoes_como_cliente()
returns table (
  id uuid,
  servico text,
  indicado_em date,
  aceite text,
  indicador text,
  prestador text,
  status text
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.servico, n.indicado_em, n.cliente_aceite,
         coalesce(nullif(trim(pi.nome), ''), 'Equipe NEXIA'),
         case when n.prestador_id = public.perfil_vs() then 'VS Desenvolvimento Imobiliário'
              else coalesce(nullif(trim(pa.nome_publico), ''), nullif(trim(pp.nome), ''), 'Prestador') end,
         case when n.cliente_aceite = 'aceito' then n.status::text end
    from public.negocios n
    left join public.perfis pi on pi.id = n.indicador_id
    left join public.perfis pp on pp.id = n.prestador_id
    left join public.parceiros pa on pa.perfil_id = n.prestador_id
   where n.cliente_membro_id = auth.uid()
   order by n.criado_em desc
   limit 50
$$;

revoke all on function public.indicacoes_como_cliente() from public, anon;
grant execute on function public.indicacoes_como_cliente() to authenticated;
