-- Conversa com o Victor (uma só por membro) e candidatura ao Hub de Negócios.
--   * O membro pode agendar UMA conversa. Ao abrir a agenda, fica registrado e o botão some.
--     O admin pode liberar de novo (ex.: o membro abriu a agenda e não concluiu).
--   * O membro que quer ser parceiro marca a candidatura logo no início do dossiê. Para ele,
--     a conversa é a entrevista de candidatura.
-- O membro não escreve nessas colunas direto: só pelas funções abaixo.

alter table public.dossies
  add column conversa_agendada_em timestamptz,
  add column candidatura_hub_em timestamptz;

comment on column public.dossies.conversa_agendada_em is 'Quando o membro abriu a agenda para a conversa (uma por membro).';
comment on column public.dossies.candidatura_hub_em is 'Quando o membro se candidatou a parceiro do Hub de Negócios.';

create function public.registrar_conversa_agendada()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.dossies set conversa_agendada_em = now()
  where membro_id = auth.uid() and conversa_agendada_em is null;
$$;

create function public.candidatar_ao_hub()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.dossies set candidatura_hub_em = now()
  where membro_id = auth.uid() and candidatura_hub_em is null;
$$;

create function public.liberar_nova_conversa(alvo uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_admin() then
    raise exception 'Só o admin libera uma nova conversa.';
  end if;
  update public.dossies set conversa_agendada_em = null where membro_id = alvo;
end;
$$;

revoke all on function public.registrar_conversa_agendada() from public, anon;
revoke all on function public.candidatar_ao_hub() from public, anon;
revoke all on function public.liberar_nova_conversa(uuid) from public, anon;
grant execute on function public.registrar_conversa_agendada() to authenticated;
grant execute on function public.candidatar_ao_hub() to authenticated;
grant execute on function public.liberar_nova_conversa(uuid) to authenticated;
