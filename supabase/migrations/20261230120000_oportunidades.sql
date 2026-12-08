-- Oportunidades (decisões do Victor): vitrine curada de negócios do desenvolvimento imobiliário, não classificado.
--
--   * Membros e parceiros publicam até 3 oportunidades ativas cada, em 4 tipos fixos: terreno, busca de investidor,
--     busca de sócio/incorporador e unidades ou empreendimento em bloco. Os campos de cada tipo são conferidos no código.
--   * Toda oportunidade passa pelo admin antes de aparecer (aprovar, pedir ajuste ou recusar).
--   * Aprovada, fica primeiro na preferência da VS (só equipe/admin veem) e depois abre para membros e parceiros,
--     por 90 dias; o autor pode renovar ou encerrar.
--   * Endereço exato, link do mapa e anexos (matrícula, fotos) ficam à parte: só o autor, equipe/admin e quem teve o
--     interesse aceito pelo autor veem. Na vitrine aparecem só cidade e bairro, e o autor não é identificado.
--   * "Tenho interesse" fica registrado; o autor aceita ou recusa. Aceito, os dois recebem o contato um do outro.

create table public.oportunidades (
  id               uuid primary key default gen_random_uuid(),
  autor_id         uuid not null references public.perfis (id) on delete cascade default auth.uid(),
  tipo             text not null check (tipo in ('terreno', 'investidor', 'socio', 'venda_bloco')),
  titulo           text not null check (length(trim(titulo)) between 5 and 120),
  resumo           text not null check (length(trim(resumo)) between 20 and 2000),
  uf               text not null check (uf ~ '^[A-Z]{2}$'),
  cidade           text not null check (length(trim(cidade)) between 2 and 80),
  bairro           text check (length(bairro) <= 80),
  dados            jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and length(dados::text) <= 8000),
  status           text not null default 'em_analise'
                   check (status in ('em_analise', 'pedido_ajuste', 'publicada', 'recusada', 'encerrada')),
  nota_admin       text check (length(nota_admin) <= 1000),
  preferencia_ate  timestamptz,
  expira_em        timestamptz,
  criada_em        timestamptz not null default now(),
  atualizada_em    timestamptz not null default now(),
  decidida_por     uuid references public.perfis (id) on delete set null,
  decidida_em      timestamptz,
  check (status <> 'publicada' or (preferencia_ate is not null and expira_em is not null))
);

create index oportunidades_vitrine_idx on public.oportunidades (status, expira_em);
create index oportunidades_autor_idx on public.oportunidades (autor_id);
comment on table public.oportunidades is 'Oportunidades de negócio de membros e parceiros, curadas pelo admin (vitrine sem contato direto).';

/** Dados que só o autor, a equipe/admin e quem teve o interesse aceito veem. */
create table public.oportunidades_privado (
  oportunidade_id  uuid primary key references public.oportunidades (id) on delete cascade,
  endereco         text check (length(endereco) <= 300),
  link_mapa        text check (link_mapa is null or (link_mapa ~ '^https://' and length(link_mapa) <= 500)),
  anexos           jsonb not null default '[]'::jsonb check (jsonb_typeof(anexos) = 'array' and jsonb_array_length(anexos) <= 12)
);

create table public.oportunidades_interesses (
  id               uuid primary key default gen_random_uuid(),
  oportunidade_id  uuid not null references public.oportunidades (id) on delete cascade,
  interessado_id   uuid not null references public.perfis (id) on delete cascade default auth.uid(),
  mensagem         text not null check (length(trim(mensagem)) between 10 and 1000),
  status           text not null default 'enviado' check (status in ('enviado', 'aceito', 'recusado')),
  criado_em        timestamptz not null default now(),
  respondido_em    timestamptz,
  unique (oportunidade_id, interessado_id)
);

create index oportunidades_interesses_op_idx on public.oportunidades_interesses (oportunidade_id);

-- Funções de apoio (security definer: leem as tabelas sem passar pelo RLS, para não haver recursão) -----

/** A oportunidade está aberta na vitrine (aprovada, passada a preferência da VS e dentro dos 90 dias)? */
create function public.oportunidade_na_vitrine(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.oportunidades o
    where o.id = p_id and o.status = 'publicada' and o.preferencia_ate <= now() and o.expira_em > now()
  )
$$;

/** O usuário logado é o autor da oportunidade? */
create function public.eh_autor_da_oportunidade(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.oportunidades o where o.id = p_id and o.autor_id = auth.uid())
$$;

/** O usuário logado teve o interesse aceito pelo autor? */
create function public.interesse_aceito(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.oportunidades_interesses i
    where i.oportunidade_id = p_id and i.interessado_id = auth.uid() and i.status = 'aceito'
  )
$$;

/** O usuário logado já demonstrou interesse (para continuar vendo a oportunidade depois que ela sai da vitrine)? */
create function public.demonstrou_interesse(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.oportunidades_interesses i where i.oportunidade_id = p_id and i.interessado_id = auth.uid()
  )
$$;

revoke all on function public.oportunidade_na_vitrine(uuid) from public, anon;
revoke all on function public.eh_autor_da_oportunidade(uuid) from public, anon;
revoke all on function public.interesse_aceito(uuid) from public, anon;
revoke all on function public.demonstrou_interesse(uuid) from public, anon;
grant execute on function public.oportunidade_na_vitrine(uuid) to authenticated, service_role;
grant execute on function public.eh_autor_da_oportunidade(uuid) to authenticated, service_role;
grant execute on function public.interesse_aceito(uuid) to authenticated, service_role;
grant execute on function public.demonstrou_interesse(uuid) to authenticated, service_role;

-- Oportunidades --------------------------------------------------------------------------------------

alter table public.oportunidades enable row level security;
revoke all on public.oportunidades from anon, authenticated;
grant select on public.oportunidades to authenticated;
grant insert (autor_id, tipo, titulo, resumo, uf, cidade, bairro, dados) on public.oportunidades to authenticated;
grant update (titulo, resumo, uf, cidade, bairro, dados, status, nota_admin, preferencia_ate, expira_em, atualizada_em)
  on public.oportunidades to authenticated;
grant select, insert, update, delete on public.oportunidades to service_role;

create policy "oportunidades: autor e equipe/admin veem; membros e parceiros veem as da vitrine e as em que se interessaram"
  on public.oportunidades for select to authenticated
  using (
    autor_id = auth.uid()
    or public.eh_equipe_ou_admin()
    or (
      coalesce(public.papel_de(auth.uid()), '') in ('membro', 'parceiro')
      and (public.oportunidade_na_vitrine(id) or public.demonstrou_interesse(id))
    )
  );

create policy "oportunidades: membro ou parceiro publica para si"
  on public.oportunidades for insert to authenticated
  with check (autor_id = auth.uid() and coalesce(public.papel_de(auth.uid()), '') in ('membro', 'parceiro'));

create policy "oportunidades: o autor altera as próprias; o admin decide"
  on public.oportunidades for update to authenticated
  using (autor_id = auth.uid() or public.eh_admin())
  with check (autor_id = auth.uid() or public.eh_admin());

create function public.oportunidades_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  ativas int;
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    select count(*) into ativas from public.oportunidades o
    where o.autor_id = new.autor_id
      and (o.status in ('em_analise', 'pedido_ajuste') or (o.status = 'publicada' and o.expira_em > now()));
    if ativas >= 3 then
      raise exception 'Limite de 3 oportunidades ativas. Encerre uma para abrir outra.' using errcode = '23514';
    end if;
    new.status := 'em_analise';
    new.nota_admin := null;
    new.preferencia_ate := null;
    new.expira_em := null;
    new.criada_em := now();
    new.atualizada_em := now();
    new.decidida_por := null;
    new.decidida_em := null;
    return new;
  end if;

  if new.autor_id is distinct from old.autor_id or new.tipo is distinct from old.tipo or new.criada_em is distinct from old.criada_em then
    raise exception 'Autor, tipo e data de criação não mudam.' using errcode = '42501';
  end if;

  if public.eh_admin() and old.autor_id <> auth.uid() then
    -- O admin decide: não mexe no conteúdo do autor.
    if new.titulo is distinct from old.titulo or new.resumo is distinct from old.resumo or new.uf is distinct from old.uf
       or new.cidade is distinct from old.cidade or new.bairro is distinct from old.bairro or new.dados is distinct from old.dados then
      raise exception 'O conteúdo da oportunidade é do autor: peça o ajuste.' using errcode = '42501';
    end if;
    if new.status is distinct from old.status then
      new.decidida_por := auth.uid();
      new.decidida_em := now();
    end if;
    return new;
  end if;

  -- O autor: edita enquanto está em análise ou com ajuste pedido (e volta para análise);
  -- depois de publicada, só renova (mais 90 dias) ou encerra.
  new.nota_admin := old.nota_admin;
  new.decidida_por := old.decidida_por;
  new.decidida_em := old.decidida_em;
  new.preferencia_ate := old.preferencia_ate;
  if new.status = 'encerrada' and old.status <> 'encerrada' then
    new.titulo := old.titulo; new.resumo := old.resumo; new.uf := old.uf; new.cidade := old.cidade;
    new.bairro := old.bairro; new.dados := old.dados; new.expira_em := old.expira_em;
    return new;
  end if;
  if old.status in ('em_analise', 'pedido_ajuste') then
    new.status := 'em_analise';
    new.expira_em := old.expira_em;
    new.atualizada_em := now();
    return new;
  end if;
  if old.status = 'publicada' and new.status = 'publicada' then
    if new.titulo is distinct from old.titulo or new.resumo is distinct from old.resumo or new.uf is distinct from old.uf
       or new.cidade is distinct from old.cidade or new.bairro is distinct from old.bairro or new.dados is distinct from old.dados then
      raise exception 'Oportunidade publicada não muda: encerre e abra outra.' using errcode = '42501';
    end if;
    if new.expira_em is distinct from old.expira_em then
      new.expira_em := now() + interval '90 days';
    end if;
    return new;
  end if;
  raise exception 'Esta oportunidade não pode mais ser alterada.' using errcode = '42501';
end;
$$;

revoke all on function public.oportunidades_proteger() from public, anon, authenticated;

create trigger oportunidades_proteger
  before insert or update on public.oportunidades
  for each row execute function public.oportunidades_proteger();

-- Dados privados ------------------------------------------------------------------------------------

alter table public.oportunidades_privado enable row level security;
revoke all on public.oportunidades_privado from anon, authenticated;
grant select on public.oportunidades_privado to authenticated;
grant insert (oportunidade_id, endereco, link_mapa, anexos), update (endereco, link_mapa, anexos)
  on public.oportunidades_privado to authenticated;
grant select, insert, update, delete on public.oportunidades_privado to service_role;

create policy "oportunidades privado: autor, equipe/admin e interesse aceito veem"
  on public.oportunidades_privado for select to authenticated
  using (
    public.eh_autor_da_oportunidade(oportunidade_id)
    or public.eh_equipe_ou_admin()
    or public.interesse_aceito(oportunidade_id)
  );

create policy "oportunidades privado: só o autor grava, enquanto a oportunidade pode ser editada"
  on public.oportunidades_privado for insert to authenticated
  with check (
    public.eh_autor_da_oportunidade(oportunidade_id)
    and exists (select 1 from public.oportunidades o where o.id = oportunidade_id and o.status in ('em_analise', 'pedido_ajuste'))
  );

create policy "oportunidades privado: só o autor altera, enquanto a oportunidade pode ser editada"
  on public.oportunidades_privado for update to authenticated
  using (
    public.eh_autor_da_oportunidade(oportunidade_id)
    and exists (select 1 from public.oportunidades o where o.id = oportunidade_id and o.status in ('em_analise', 'pedido_ajuste'))
  )
  with check (public.eh_autor_da_oportunidade(oportunidade_id));

-- Interesses -----------------------------------------------------------------------------------------

alter table public.oportunidades_interesses enable row level security;
revoke all on public.oportunidades_interesses from anon, authenticated;
grant select on public.oportunidades_interesses to authenticated;
grant insert (oportunidade_id, interessado_id, mensagem) on public.oportunidades_interesses to authenticated;
grant update (status) on public.oportunidades_interesses to authenticated;
grant select, insert, update, delete on public.oportunidades_interesses to service_role;

create policy "interesses: o interessado, o autor da oportunidade e equipe/admin veem"
  on public.oportunidades_interesses for select to authenticated
  using (
    interessado_id = auth.uid()
    or public.eh_autor_da_oportunidade(oportunidade_id)
    or public.eh_equipe_ou_admin()
  );

-- O admin pode se interessar durante a preferência da VS; os demais, só com a oportunidade na vitrine.
create policy "interesses: quem vê a oportunidade se interessa (não o próprio autor)"
  on public.oportunidades_interesses for insert to authenticated
  with check (
    interessado_id = auth.uid()
    and not public.eh_autor_da_oportunidade(oportunidade_id)
    and (
      public.oportunidade_na_vitrine(oportunidade_id)
      or (
        public.eh_admin()
        and exists (
          select 1 from public.oportunidades o
          where o.id = oportunidade_id and o.status = 'publicada' and o.expira_em > now()
        )
      )
    )
  );

create policy "interesses: só o autor da oportunidade responde"
  on public.oportunidades_interesses for update to authenticated
  using (public.eh_autor_da_oportunidade(oportunidade_id) and status = 'enviado')
  with check (public.eh_autor_da_oportunidade(oportunidade_id) and status in ('aceito', 'recusado'));

create function public.oportunidades_interesses_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'enviado';
    new.criado_em := now();
    new.respondido_em := null;
    return new;
  end if;
  if new.oportunidade_id is distinct from old.oportunidade_id or new.interessado_id is distinct from old.interessado_id
     or new.mensagem is distinct from old.mensagem or new.criado_em is distinct from old.criado_em then
    raise exception 'O interesse registrado não muda.' using errcode = '42501';
  end if;
  new.respondido_em := now();
  return new;
end;
$$;

revoke all on function public.oportunidades_interesses_proteger() from public, anon, authenticated;

create trigger oportunidades_interesses_proteger
  before insert or update on public.oportunidades_interesses
  for each row execute function public.oportunidades_interesses_proteger();

-- Anexos (matrícula, fotos): bucket privado, pasta = id da oportunidade -----------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('oportunidades', 'oportunidades', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "oportunidades: o autor envia anexos na pasta da oportunidade"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'oportunidades'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.eh_autor_da_oportunidade(((storage.foldername(name))[1])::uuid)
  );

create policy "oportunidades: o autor apaga anexos da própria oportunidade"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'oportunidades'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.eh_autor_da_oportunidade(((storage.foldername(name))[1])::uuid)
  );

create policy "oportunidades: anexos para o autor, equipe/admin e interesse aceito"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'oportunidades'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and (
      public.eh_equipe_ou_admin()
      or public.eh_autor_da_oportunidade(((storage.foldername(name))[1])::uuid)
      or public.interesse_aceito(((storage.foldername(name))[1])::uuid)
    )
  );
