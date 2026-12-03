-- Salas dos encontros recorrentes (Live NEXIA, Board NEXIA, Conselho da Cúpula) e membros da Cúpula.
--
--   * O admin edita nome, quando e link de cada sala na plataforma (os links não ficam no código).
--   * Live e Board: todos os usuários logados leem. Conselho: só membros da Cúpula, equipe e admin.
--   * Quem é da Cúpula: o admin marca na ficha do membro.

create table public.membros_cupula (
  perfil_id    uuid primary key references public.perfis (id) on delete cascade,
  incluido_em  timestamptz not null default now(),
  incluido_por uuid references public.perfis (id) on delete set null default auth.uid()
);

comment on table public.membros_cupula is 'Quem participa da Cúpula (vê o Conselho da Cúpula). Só o admin altera.';

alter table public.membros_cupula enable row level security;
revoke all on public.membros_cupula from anon, authenticated;
grant select, insert, delete on public.membros_cupula to authenticated;
grant select, insert, update, delete on public.membros_cupula to service_role;

create policy "cupula: o próprio, equipe e admin leem"
  on public.membros_cupula for select to authenticated
  using (perfil_id = auth.uid() or public.eh_equipe_ou_admin());
create policy "cupula: admin inclui"
  on public.membros_cupula for insert to authenticated
  with check (public.eh_admin());
create policy "cupula: admin retira"
  on public.membros_cupula for delete to authenticated
  using (public.eh_admin());

create function public.eh_cupula()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.membros_cupula where perfil_id = auth.uid());
$$;

revoke all on function public.eh_cupula() from public, anon;
grant execute on function public.eh_cupula() to authenticated;

create table public.salas_encontro (
  tipo           text primary key check (tipo in ('live', 'board', 'conselho')),
  nome           text not null check (length(nome) between 1 and 80),
  quando         text not null default '' check (length(quando) <= 200),
  link           text check (link is null or (link ~* '^https://' and length(link) <= 500)),
  ordem          integer not null default 0,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id) on delete set null
);

comment on table public.salas_encontro is 'Encontros recorrentes com o link da sala. Conselho só para a Cúpula.';

insert into public.salas_encontro (tipo, nome, quando, ordem) values
  ('live', 'Live NEXIA', 'Quartas, às 18h. Casos reais e aulas.', 1),
  ('board', 'Board NEXIA', 'Segundas, das 15h às 18h, a cada 15 dias. Acompanhamento dos planos.', 2),
  ('conselho', 'Conselho da Cúpula', 'Quintas, das 17h às 18h30. Encontro fechado da Cúpula.', 3);

alter table public.salas_encontro enable row level security;
revoke all on public.salas_encontro from anon, authenticated;
grant select on public.salas_encontro to authenticated;
grant update (nome, quando, link) on public.salas_encontro to authenticated;
grant select, insert, update, delete on public.salas_encontro to service_role;

create policy "salas: logados leem; conselho só a Cúpula"
  on public.salas_encontro for select to authenticated
  using (tipo <> 'conselho' or public.eh_cupula() or public.eh_equipe_ou_admin());
create policy "salas: admin altera"
  on public.salas_encontro for update to authenticated
  using (public.eh_admin()) with check (public.eh_admin());

create function public.salas_encontro_carimbar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.atualizado_por := auth.uid();
  end if;
  return new;
end;
$$;

create trigger salas_encontro_carimbar
  before update on public.salas_encontro
  for each row execute function public.salas_encontro_carimbar();
