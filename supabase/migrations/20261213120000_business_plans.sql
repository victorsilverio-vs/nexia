-- Business plan do empreendimento: ferramenta do próprio membro.
--
-- Regras (decisão do Victor):
--   * O membro monta e baixa o business plan sozinho, sem passar pela Mesa. A IA só sugere texto, e quem
--     aceita é o próprio membro (exceção ao princípio "Victor aprova": aqui o conteúdo é do membro).
--   * Quem participa do empreendimento cria, edita e apaga. O admin também edita (completa na reunião).
--     A equipe só lê.
--   * O documento sai com a marca d'água "Elaborado na plataforma NEXIA · VS Desenvolvimento Imobiliário".
--     Só o admin retira (business plan completo contratado à parte).
--   * Os números de viabilidade NÃO ficam aqui: o business plan aponta para um estudo e o motor recalcula.
--   * Logomarca e imagem de referência de cores ficam no bucket privado "business-plan", na pasta do plano.

create table public.business_plans (
  id                uuid primary key default gen_random_uuid(),
  empreendimento_id uuid not null references public.empreendimentos (id) on delete cascade,
  estudo_id         uuid references public.estudos_viabilidade (id) on delete set null,
  nome              text not null check (char_length(nome) between 1 and 200),
  dados             jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 300000),
  sem_marca_dagua   boolean not null default false,
  criado_por        uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em         timestamptz not null default now(),
  atualizado_por    uuid references public.perfis (id) on delete set null,
  atualizado_em     timestamptz not null default now()
);

comment on table public.business_plans is 'Business plan montado pelo membro. Textos e identidade visual dele; números vêm do estudo de viabilidade pelo motor.';

create index business_plans_empreendimento_idx on public.business_plans (empreendimento_id, criado_em);

alter table public.business_plans enable row level security;

revoke all on public.business_plans from anon, authenticated;
grant select, delete on public.business_plans to authenticated;
grant insert (empreendimento_id, estudo_id, nome, dados) on public.business_plans to authenticated;
grant update (estudo_id, nome, dados, sem_marca_dagua) on public.business_plans to authenticated;
grant select, insert, update, delete on public.business_plans to service_role;

create policy "business plans: participante ou equipe/admin leem"
  on public.business_plans for select
  to authenticated
  using (public.participa_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin());

create policy "business plans: participante ou admin criam"
  on public.business_plans for insert
  to authenticated
  with check (public.participa_do_empreendimento(empreendimento_id) or public.eh_admin());

create policy "business plans: participante ou admin alteram"
  on public.business_plans for update
  to authenticated
  using (public.participa_do_empreendimento(empreendimento_id) or public.eh_admin())
  with check (public.participa_do_empreendimento(empreendimento_id) or public.eh_admin());

create policy "business plans: participante ou admin apagam"
  on public.business_plans for delete
  to authenticated
  using (public.participa_do_empreendimento(empreendimento_id) or public.eh_admin());

create function public.business_plans_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  servidor boolean := current_user in ('service_role', 'postgres', 'supabase_admin');
begin
  if tg_op = 'INSERT' then
    if not servidor then
      new.sem_marca_dagua := false;
      new.criado_por := auth.uid();
    end if;
  else
    if new.empreendimento_id <> old.empreendimento_id
       or new.criado_por is distinct from old.criado_por or new.criado_em <> old.criado_em then
      raise exception 'Empreendimento e autoria do business plan não mudam.';
    end if;
    if new.sem_marca_dagua <> old.sem_marca_dagua and not (servidor or public.eh_admin()) then
      raise exception 'Só o admin retira ou devolve a marca d''água.';
    end if;
  end if;

  -- O estudo de viabilidade precisa ser do mesmo empreendimento.
  if new.estudo_id is not null and not exists (
    select 1 from public.estudos_viabilidade e
    where e.id = new.estudo_id and e.empreendimento_id = new.empreendimento_id
  ) then
    raise exception 'O estudo de viabilidade precisa ser deste empreendimento.';
  end if;

  if tg_op = 'INSERT' or new.dados <> old.dados or new.nome <> old.nome or new.estudo_id is distinct from old.estudo_id then
    new.atualizado_em := now();
    new.atualizado_por := auth.uid();
  else
    new.atualizado_em := old.atualizado_em;
    new.atualizado_por := old.atualizado_por;
  end if;
  return new;
end;
$$;

create trigger business_plans_proteger
  before insert or update on public.business_plans
  for each row execute function public.business_plans_proteger();

-- Arquivos (logomarca e imagem de referência) -----------------------------------------------

/** Pasta = id do business plan. Texto que não for uuid não dá acesso a nada. */
create function public.business_plan_acesso(pasta text, escrever boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_plans bp
    where pasta ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and bp.id = pasta::uuid
      and (
        public.participa_do_empreendimento(bp.empreendimento_id)
        or public.eh_admin()
        or (not escrever and public.eh_equipe_ou_admin())
      )
  )
$$;

revoke all on function public.business_plan_acesso(text, boolean) from public, anon;
grant execute on function public.business_plan_acesso(text, boolean) to authenticated, service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('business-plan', 'business-plan', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "business-plan: participante ou admin enviam arquivos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'business-plan' and public.business_plan_acesso((storage.foldername(name))[1], true));

create policy "business-plan: participante ou equipe/admin leem arquivos"
  on storage.objects for select to authenticated
  using (bucket_id = 'business-plan' and public.business_plan_acesso((storage.foldername(name))[1], false));

create policy "business-plan: participante ou admin apagam arquivos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'business-plan' and public.business_plan_acesso((storage.foldername(name))[1], true));
