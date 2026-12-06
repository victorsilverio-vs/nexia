-- Taxa de Negócio paga por Pix direto (decisão do Victor) e parceiro isento da Contribuição de Parceria.
--
--   * Cada membro, parceiro ou admin cadastra a própria chave Pix, só para receber comissões por indicação.
--     A chave da VS é a cadastrada pelo admin.
--   * Depois que a equipe confere o negócio fechado, o prestador vê a chave Pix e o valor de cada parte
--     (VS e quem indicou) e paga direto, por conta e ordem da VS, anexando o comprovante de cada Pix.
--   * Quem recebe confirma: a equipe confirma a parte da VS (e pode confirmar qualquer uma); quem indicou
--     confirma a dele. Comprovante e valores ficam registrados.
--   * A chave Pix de alguém só aparece para o prestador de um negócio conferido em que essa pessoa indicou,
--     e para a equipe/admin. Nunca para outros membros.
--   * Parceiro isento (link próprio de valor simbólico): não paga Contribuição de Parceria e não conta para o
--     desconto por indicação, como a permuta.

-- Chave Pix ---------------------------------------------------------------------------------------

create table public.chaves_pix (
  perfil_id     uuid primary key references public.perfis (id) on delete cascade,
  tipo          text not null check (tipo in ('cpf', 'cnpj', 'email', 'telefone', 'aleatoria')),
  chave         text not null check (length(trim(chave)) between 3 and 140),
  titular       text not null check (length(trim(titular)) between 2 and 120),
  atualizado_em timestamptz not null default now()
);

comment on table public.chaves_pix is 'Chave Pix para receber comissões por indicação (Taxa de Negócio). Dado sigiloso.';

alter table public.chaves_pix enable row level security;
revoke all on public.chaves_pix from anon, authenticated;
grant select, insert, update, delete on public.chaves_pix to authenticated;
grant select, insert, update, delete on public.chaves_pix to service_role;

create policy "chaves pix: o dono e a equipe/admin leem"
  on public.chaves_pix for select to authenticated
  using (perfil_id = auth.uid() or public.eh_equipe_ou_admin());

create policy "chaves pix: só o dono cadastra"
  on public.chaves_pix for insert to authenticated
  with check (perfil_id = auth.uid());

create policy "chaves pix: só o dono altera"
  on public.chaves_pix for update to authenticated
  using (perfil_id = auth.uid())
  with check (perfil_id = auth.uid());

create policy "chaves pix: só o dono apaga"
  on public.chaves_pix for delete to authenticated
  using (perfil_id = auth.uid());

create function public.chaves_pix_carimbar()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  new.chave := trim(new.chave);
  new.titular := trim(new.titular);
  return new;
end;
$$;

create trigger chaves_pix_carimbar
  before insert or update on public.chaves_pix
  for each row execute function public.chaves_pix_carimbar();

-- Pagamentos da Taxa de Negócio --------------------------------------------------------------------

create table public.negocios_pagamentos (
  id             uuid primary key default gen_random_uuid(),
  negocio_id     uuid not null references public.negocios (id) on delete cascade,
  destino        text not null check (destino in ('vs', 'indicador')),
  recebedor_id   uuid references public.perfis (id) on delete set null,
  valor          numeric(14, 2) not null check (valor > 0),
  pago_em        date not null,
  comprovante    text not null check (length(comprovante) <= 400),
  enviado_por    uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em      timestamptz not null default now(),
  confirmado_em  timestamptz,
  confirmado_por uuid references public.perfis (id) on delete set null
);

create index negocios_pagamentos_negocio_idx on public.negocios_pagamentos (negocio_id, criado_em);
create index negocios_pagamentos_recebedor_idx on public.negocios_pagamentos (recebedor_id) where recebedor_id is not null;
comment on table public.negocios_pagamentos is 'Pix da Taxa de Negócio pagos pelo prestador à VS e a quem indicou, com comprovante e confirmação.';

alter table public.negocios_pagamentos enable row level security;
revoke all on public.negocios_pagamentos from anon, authenticated;
grant select, delete on public.negocios_pagamentos to authenticated;
grant insert (negocio_id, destino, valor, pago_em, comprovante) on public.negocios_pagamentos to authenticated;
grant update (confirmado_em) on public.negocios_pagamentos to authenticated;
grant select, insert, update, delete on public.negocios_pagamentos to service_role;

create policy "pagamentos: equipe/admin, o prestador e quem recebe leem"
  on public.negocios_pagamentos for select to authenticated
  using (
    public.eh_equipe_ou_admin()
    or recebedor_id = auth.uid()
    or exists (select 1 from public.negocios n where n.id = negocio_id and n.prestador_id = auth.uid())
  );

create policy "pagamentos: o prestador registra o Pix de negócio conferido"
  on public.negocios_pagamentos for insert to authenticated
  with check (
    public.eh_equipe_ou_admin()
    or exists (
      select 1 from public.negocios n
      where n.id = negocio_id and n.prestador_id = auth.uid() and n.status = 'fechado' and n.conferido_em is not null
    )
  );

create policy "pagamentos: quem recebe ou a equipe/admin confirmam"
  on public.negocios_pagamentos for update to authenticated
  using (public.eh_equipe_ou_admin() or recebedor_id = auth.uid())
  with check (public.eh_equipe_ou_admin() or recebedor_id = auth.uid());

create policy "pagamentos: o prestador apaga o que ainda não foi confirmado; equipe/admin, qualquer um"
  on public.negocios_pagamentos for delete to authenticated
  using (
    public.eh_equipe_ou_admin()
    or (
      confirmado_em is null
      and exists (select 1 from public.negocios n where n.id = negocio_id and n.prestador_id = auth.uid())
    )
  );

/** Quem recebe pela VS: o admin mais antigo com chave Pix cadastrada. */
create function public.recebedor_vs()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.perfis p join public.chaves_pix c on c.perfil_id = p.id
   where p.papel::text = 'admin'
   order by p.criado_em
   limit 1
$$;

revoke all on function public.recebedor_vs() from public, anon;
grant execute on function public.recebedor_vs() to authenticated, service_role;

create function public.negocios_pagamentos_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  servidor boolean := current_user in ('postgres', 'service_role', 'supabase_admin');
  n record;
begin
  if tg_op = 'INSERT' then
    select prestador_id, indicador_id, parte_indicador_pct into n from public.negocios where id = new.negocio_id;
    new.criado_em := now();
    new.confirmado_em := null;
    new.confirmado_por := null;
    if not servidor then
      new.enviado_por := auth.uid();
    end if;
    if not starts_with(new.comprovante, n.prestador_id::text || '/') then
      raise exception 'comprovante fora da pasta do prestador' using errcode = '42501';
    end if;
    if new.destino = 'indicador' then
      if n.indicador_id is null or coalesce(n.parte_indicador_pct, 0) <= 0 then
        raise exception 'este negócio não tem parte de quem indicou' using errcode = '23514';
      end if;
      new.recebedor_id := n.indicador_id;
    else
      new.recebedor_id := public.recebedor_vs();
    end if;
    if new.pago_em > (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'data do Pix no futuro' using errcode = '23514';
    end if;
  else
    if new.negocio_id is distinct from old.negocio_id or new.destino is distinct from old.destino
       or new.recebedor_id is distinct from old.recebedor_id or new.valor is distinct from old.valor
       or new.pago_em is distinct from old.pago_em or new.comprovante is distinct from old.comprovante
       or new.enviado_por is distinct from old.enviado_por or new.criado_em is distinct from old.criado_em then
      raise exception 'o Pix registrado não muda; apague e registre de novo' using errcode = '42501';
    end if;
    if new.confirmado_em is not null and old.confirmado_em is null then
      new.confirmado_em := now();
      new.confirmado_por := auth.uid();
    elsif new.confirmado_em is null then
      new.confirmado_por := null;
    else
      new.confirmado_em := old.confirmado_em;
      new.confirmado_por := old.confirmado_por;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.negocios_pagamentos_proteger() from public, anon, authenticated;

create trigger negocios_pagamentos_proteger
  before insert or update on public.negocios_pagamentos
  for each row execute function public.negocios_pagamentos_proteger();

/**
 * Para onde vai o Pix de cada parte de um negócio: titular, tipo e chave. Só o prestador de negócio conferido
 * e a equipe/admin consultam; sem chave cadastrada, a linha vem com chave nula.
 */
create function public.pix_do_negocio(p_negocio uuid)
returns table (destino text, recebedor_id uuid, titular text, tipo text, chave text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  n record;
  vs uuid := public.recebedor_vs();
begin
  select prestador_id, indicador_id, parte_indicador_pct, status, conferido_em into n from public.negocios where id = p_negocio;
  if n is null then
    return;
  end if;
  if not public.eh_equipe_ou_admin()
     and not (n.prestador_id = auth.uid() and n.status = 'fechado' and n.conferido_em is not null) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  return query
    select 'vs'::text, vs, c.titular, c.tipo, c.chave
      from (select 1) x left join public.chaves_pix c on c.perfil_id = vs;
  if n.indicador_id is not null and coalesce(n.parte_indicador_pct, 0) > 0 then
    return query
      select 'indicador'::text, n.indicador_id, c.titular, c.tipo, c.chave
        from (select 1) x left join public.chaves_pix c on c.perfil_id = n.indicador_id;
  end if;
end;
$$;

revoke all on function public.pix_do_negocio(uuid) from public, anon;
grant execute on function public.pix_do_negocio(uuid) to authenticated;

-- Quem recebeu o Pix vê o comprovante (pasta do prestador, bucket "negocios").
create policy "negocios: quem recebeu o Pix vê o comprovante"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'negocios'
    and exists (
      select 1 from public.negocios_pagamentos g where g.comprovante = name and g.recebedor_id = auth.uid()
    )
  );

-- Parceiro isento: como a permuta, não conta para o desconto por indicação ---------------------------

create or replace function public.indicacao_conta(p_indicado uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assinaturas a
    join public.perfis p on p.id = a.membro_id
    where a.membro_id = p_indicado
      and a.status = 'ativa'
      and a.origem not in ('Parceiro permuta', 'Parceiro isento')
      and (p.papel <> 'parceiro' or exists (select 1 from public.parceiros x where x.perfil_id = p.id and x.visivel))
  )
$$;
