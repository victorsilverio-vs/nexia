-- Indique e ganhe: a indicação pelo link não pode se perder.
--
--   * Caso real (Board de dez/2026): a pessoa preencheu o link pessoal e pagou minutos depois com o mesmo e-mail,
--     mas a indicação ficou "não ligada". O servidor liga na hora do pagamento; se essa ligação falhar, nada
--     tentava de novo. Agora a rotina de hora em hora liga as pendentes (mesma regra: e-mail informado no link
--     antes de a conta existir, conta de membro ou parceiro, ninguém registrado como quem indicou).
--   * Quem indica passa a ver também quem abriu o link e ainda não pagou ("aguardando pagamento").
--   * A ficha (equipe/admin) mostra os indicados de cada pessoa, com a situação de cada um.

/** Liga as indicações pelo link que ficaram pendentes (só o servidor). Devolve quantas ligou. */
create function public.ligar_indicacoes_pendentes()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  ligadas integer := 0;
  r record;
begin
  for r in
    select ip.email, ip.indicador_id, p.id as perfil_id
      from public.indicacoes_pendentes ip
      join public.perfis p on lower(p.email) = ip.email
     where ip.usado_em is null
       and p.id <> ip.indicador_id
       and p.papel in ('membro', 'parceiro')
       and public.papel_de(ip.indicador_id) in ('membro', 'parceiro')
       -- A evidência é o e-mail digitado no link antes de a conta existir.
       and ip.criado_em <= p.criado_em
       and not exists (select 1 from public.indicacoes_assinatura i where i.indicado_id = p.id)
  loop
    insert into public.indicacoes_assinatura (indicado_id, indicador_id, origem)
    values (r.perfil_id, r.indicador_id, 'link')
    on conflict (indicado_id) do nothing;
    update public.indicacoes_pendentes set usado_em = now(), perfil_id = r.perfil_id where email = r.email;
    ligadas := ligadas + 1;
  end loop;
  return ligadas;
end;
$$;

revoke all on function public.ligar_indicacoes_pendentes() from public, anon, authenticated;
grant execute on function public.ligar_indicacoes_pendentes() to service_role;

/** Quem abriu o meu link e ainda não pagou: só o primeiro nome e a data. */
create function public.minhas_indicacoes_aguardando()
returns table (nome text, desde timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select split_part(coalesce(nullif(trim(ip.nome), ''), 'Pessoa indicada'), ' ', 1), ip.criado_em
    from public.indicacoes_pendentes ip
   where ip.indicador_id = auth.uid() and ip.usado_em is null
   order by ip.criado_em
   limit 100
$$;

revoke all on function public.minhas_indicacoes_aguardando() from public, anon;
grant execute on function public.minhas_indicacoes_aguardando() to authenticated;

/**
 * Indicados de uma pessoa, para a ficha (só equipe/admin): os ligados, com a situação para o desconto,
 * e os que abriram o link e ainda não pagaram.
 */
create function public.indicados_de(p_perfil uuid)
returns table (perfil_id uuid, nome text, papel text, origem text, desde timestamptz, situacao text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, coalesce(nullif(trim(p.nome), ''), p.email), p.papel::text, i.origem, i.registrado_em,
         case when public.indicacao_conta(i.indicado_id) then 'contando' else 'sem_pagamento_em_dia' end
    from public.indicacoes_assinatura i
    join public.perfis p on p.id = i.indicado_id
   where i.indicador_id = p_perfil and public.eh_equipe_ou_admin()
  union all
  select null, coalesce(nullif(trim(ip.nome), ''), ip.email), null, 'link', ip.criado_em, 'aguardando_pagamento'
    from public.indicacoes_pendentes ip
   where ip.indicador_id = p_perfil and ip.usado_em is null and public.eh_equipe_ou_admin()
  order by 5
$$;

revoke all on function public.indicados_de(uuid) from public, anon;
grant execute on function public.indicados_de(uuid) to authenticated;
