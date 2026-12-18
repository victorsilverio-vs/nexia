-- Etapa do membro definida pelo admin (decisão do Victor).
--
--   * O empreendimento continua com a sua etapa, que libera as ferramentas daquele empreendimento
--     (mercado, viabilidade, business plan). A equipe muda com um clique na página do empreendimento.
--   * O membro ganha uma etapa da jornada, que só o admin define com um clique na ficha dele. Ela libera o que
--     é do membro (biblioteca de modelos e o que vier por etapa). Sem etapa definida, vale a automática:
--     a etapa mais avançada dos empreendimentos de que participa (1 se não tiver).
--   * Valendo as duas, conta a maior: o admin adianta, nunca atrasa o que o empreendimento já liberou.

create table public.etapas_dos_membros (
  membro_id     uuid primary key references public.perfis (id) on delete cascade,
  etapa         smallint not null check (etapa between 1 and 7),
  definida_por  uuid references public.perfis (id) on delete set null,
  definida_em   timestamptz not null default now()
);

comment on table public.etapas_dos_membros is 'Etapa da jornada do membro, definida pelo admin. Sem linha, vale a etapa automática.';

alter table public.etapas_dos_membros enable row level security;
revoke all on public.etapas_dos_membros from anon, authenticated;
grant select on public.etapas_dos_membros to authenticated;
grant select, insert, update, delete on public.etapas_dos_membros to service_role;

create policy "etapa do membro: o próprio ou a equipe veem"
  on public.etapas_dos_membros for select to authenticated
  using (membro_id = auth.uid() or public.eh_equipe_ou_admin());

/** Admin define a etapa da jornada do membro (nula = volta para a automática). */
create function public.definir_etapa_do_membro(p_membro uuid, p_etapa smallint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.eh_admin() then
    raise exception 'Só o admin define a etapa do membro.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfis where id = p_membro and papel = 'membro') then
    raise exception 'Membro não encontrado.';
  end if;
  if p_etapa is null then
    delete from public.etapas_dos_membros where membro_id = p_membro;
    return;
  end if;
  if p_etapa not between 1 and 7 then
    raise exception 'Etapa inválida.';
  end if;
  insert into public.etapas_dos_membros (membro_id, etapa, definida_por)
  values (p_membro, p_etapa, auth.uid())
  on conflict (membro_id) do update set etapa = excluded.etapa, definida_por = excluded.definida_por, definida_em = now();
end;
$$;

revoke all on function public.definir_etapa_do_membro(uuid, smallint) from public, anon;
grant execute on function public.definir_etapa_do_membro(uuid, smallint) to authenticated;

/** Etapa do membro logado: a definida pelo admin ou a dos empreendimentos, a que for maior; 1 se nenhuma. */
create or replace function public.etapa_do_membro()
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    coalesce((select max(e.etapa_atual)
                from public.participacoes p
                join public.empreendimentos e on e.id = p.empreendimento_id
               where p.membro_id = auth.uid()), 1),
    coalesce((select m.etapa from public.etapas_dos_membros m where m.membro_id = auth.uid()), 1)
  )::smallint
$$;
