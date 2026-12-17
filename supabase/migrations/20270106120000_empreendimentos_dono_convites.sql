-- Empreendimentos: dono, convites com aceite, comentários e "só o dono altera".
--
-- Regra (Board): só quem criou o empreendimento (o dono) altera os estudos; os demais participantes, exceto
-- a equipe/admin, só veem e comentam. O dono convida pessoas da NEXIA (membros e parceiros publicados) e
-- remove participantes; o convidado aceita ou recusa. Quem entra vê só este empreendimento: nada do dossiê
-- do dono nem dos outros empreendimentos dele. Mudança nos dados principais continua pedindo aprovação
-- da equipe (pendência na Mesa).

-- 1. Dono ----------------------------------------------------------------------------------------------

alter table public.empreendimentos add column dono_id uuid references public.perfis (id) on delete set null;
comment on column public.empreendimentos.dono_id is 'Quem criou o empreendimento: o único participante que altera os estudos.';

-- Quem já existe: quem originou (dossiê ou pesquisa de cidade), se participa; se não, o primeiro titular;
-- se não houver titular, o primeiro participante. O admin pode trocar na página do empreendimento.
update public.empreendimentos e
   set dono_id = coalesce(
     (select p.membro_id from public.participacoes p where p.empreendimento_id = e.id and p.membro_id = e.origem_membro_id),
     (select p.membro_id from public.participacoes p where p.empreendimento_id = e.id and p.papel = 'titular'
       order by p.criado_em, p.membro_id limit 1),
     (select p.membro_id from public.participacoes p where p.empreendimento_id = e.id order by p.criado_em, p.membro_id limit 1)
   );

/** O primeiro titular de um empreendimento sem dono vira o dono. */
create function public.participacoes_definir_dono()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.papel = 'titular' then
    update public.empreendimentos set dono_id = new.membro_id where id = new.empreendimento_id and dono_id is null;
  end if;
  return null;
end;
$$;

revoke all on function public.participacoes_definir_dono() from public, anon, authenticated;

create trigger participacoes_definir_dono
  after insert on public.participacoes
  for each row execute function public.participacoes_definir_dono();

/** O dono precisa participar do empreendimento. */
create function public.empreendimentos_conferir_dono()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.dono_id is not null and new.dono_id is distinct from old.dono_id
     and not exists (select 1 from public.participacoes p where p.empreendimento_id = new.id and p.membro_id = new.dono_id) then
    raise exception 'O dono precisa participar do empreendimento.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.empreendimentos_conferir_dono() from public, anon, authenticated;

create trigger empreendimentos_conferir_dono
  before update of dono_id on public.empreendimentos
  for each row execute function public.empreendimentos_conferir_dono();

/** O usuário logado é o dono do empreendimento? */
create function public.eh_dono_do_empreendimento(p_empreendimento uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.empreendimentos e where e.id = p_empreendimento and e.dono_id = auth.uid())
$$;

revoke all on function public.eh_dono_do_empreendimento(uuid) from public, anon;
grant execute on function public.eh_dono_do_empreendimento(uuid) to authenticated, service_role;

/** Pode alterar a ferramenta: o dono, com a ferramenta liberada pela etapa (os demais participantes só leem). */
create function public.membro_pode_editar(p_empreendimento uuid, p_ferramenta text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.eh_dono_do_empreendimento(p_empreendimento) and public.membro_pode_usar(p_empreendimento, p_ferramenta)
$$;

revoke all on function public.membro_pode_editar(uuid, text) from public, anon;
grant execute on function public.membro_pode_editar(uuid, text) to authenticated, service_role;

-- 2. Só o dono altera os estudos (equipe/admin seguem como estão) ---------------------------------------

-- Nas políticas de criar, alterar e apagar dos estudos e do business plan, "pode usar" vira "pode editar".
-- A leitura continua para todos os participantes.
do $$
declare
  r record;
  sql text;
begin
  for r in
    select tablename, policyname, cmd, qual, with_check
      from pg_policies
     where schemaname = 'public'
       and tablename in ('estudos_viabilidade', 'estudos_mercado', 'business_plans')
       and cmd in ('INSERT', 'UPDATE', 'DELETE')
  loop
    sql := format('alter policy %I on public.%I', r.policyname, r.tablename);
    if r.qual is not null then
      sql := sql || ' using (' || replace(r.qual, 'membro_pode_usar(', 'membro_pode_editar(') || ')';
    end if;
    if r.with_check is not null then
      sql := sql || ' with check (' || replace(r.with_check, 'membro_pode_usar(', 'membro_pode_editar(') || ')';
    end if;
    execute sql;
  end loop;
end;
$$;

create or replace function public.estudo_mercado_acesso(p_estudo text, p_escrever boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.estudos_mercado m
    where m.id::text = p_estudo
      and (
        public.eh_equipe_ou_admin()
        or (not p_escrever and public.membro_pode_usar(m.empreendimento_id, 'mercado'))
        or (p_escrever and public.membro_pode_editar(m.empreendimento_id, 'mercado'))
      )
      and (
        not p_escrever
        or m.status in ('em_elaboracao', 'devolvido')
        or (m.status = 'enviado' and public.eh_admin())
      )
  )
$$;

create or replace function public.business_plan_acesso(pasta text, escrever boolean)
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
        (not escrever and public.membro_pode_usar(bp.empreendimento_id, 'business_plan'))
        or (escrever and public.membro_pode_editar(bp.empreendimento_id, 'business_plan'))
        or public.eh_admin()
        or (not escrever and public.eh_equipe_ou_admin())
      )
  )
$$;

-- 3. Participantes: o dono remove; quem participa pode sair (o dono não sai) ----------------------------

create policy "participacoes: o dono remove os outros; quem participa sai"
  on public.participacoes for delete to authenticated
  using (
    membro_id is distinct from (select e.dono_id from public.empreendimentos e where e.id = empreendimento_id)
    and (public.eh_dono_do_empreendimento(empreendimento_id) or membro_id = auth.uid())
  );

-- A lista de participantes também mostra quem é o dono.
drop function public.participantes_do_empreendimento(uuid);

create function public.participantes_do_empreendimento(p_empreendimento uuid)
returns table (membro_id uuid, nome text, papel public.papel_participacao, percentual numeric, dono boolean, tipo text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.membro_id, coalesce(nullif(trim(pa.nome_publico), ''), pf.nome), p.papel, p.percentual,
         p.membro_id = e.dono_id, pf.papel::text
  from public.participacoes p
  join public.perfis pf on pf.id = p.membro_id
  join public.empreendimentos e on e.id = p.empreendimento_id
  left join public.parceiros pa on pa.perfil_id = p.membro_id and pf.papel::text = 'parceiro'
  where p.empreendimento_id = p_empreendimento
    and (public.participa_do_empreendimento(p_empreendimento) or public.eh_equipe_ou_admin())
  order by p.membro_id = e.dono_id desc, p.papel, pf.nome
$$;

revoke all on function public.participantes_do_empreendimento(uuid) from public, anon;
grant execute on function public.participantes_do_empreendimento(uuid) to authenticated;

-- 4. Convites ------------------------------------------------------------------------------------------

create table public.empreendimentos_convites (
  id uuid primary key default gen_random_uuid(),
  empreendimento_id uuid not null references public.empreendimentos (id) on delete cascade,
  convidado_id uuid not null references public.perfis (id) on delete cascade,
  convidado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  papel public.papel_participacao not null default 'socio',
  mensagem text check (length(mensagem) <= 500),
  status text not null default 'pendente' check (status in ('pendente', 'aceito', 'recusado')),
  criado_em timestamptz not null default now(),
  respondido_em timestamptz
);

create unique index empreendimentos_convites_pendente_idx
  on public.empreendimentos_convites (empreendimento_id, convidado_id) where status = 'pendente';
create index empreendimentos_convites_convidado_idx on public.empreendimentos_convites (convidado_id) where status = 'pendente';

alter table public.empreendimentos_convites enable row level security;

create policy "convites: o convidado, o dono e a equipe/admin veem"
  on public.empreendimentos_convites for select to authenticated
  using (convidado_id = auth.uid() or public.eh_dono_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin());

create policy "convites: o dono e a equipe/admin convidam"
  on public.empreendimentos_convites for insert to authenticated
  with check (
    convidado_por = auth.uid()
    and status = 'pendente'
    and (public.eh_dono_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin())
  );

create policy "convites: o dono e a equipe/admin cancelam os pendentes"
  on public.empreendimentos_convites for delete to authenticated
  using (status = 'pendente' and (public.eh_dono_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin()));

revoke all on public.empreendimentos_convites from anon, authenticated;
grant select, delete on public.empreendimentos_convites to authenticated;
grant insert (empreendimento_id, convidado_id, convidado_por, papel, mensagem) on public.empreendimentos_convites to authenticated;
grant all on public.empreendimentos_convites to service_role;

/** Só membros e parceiros publicados são convidados, e quem já participa não recebe convite. */
create function public.empreendimentos_convites_conferir()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  papel text := coalesce(public.papel_de(new.convidado_id), '');
begin
  if papel = 'parceiro' then
    if not exists (select 1 from public.parceiros pa where pa.perfil_id = new.convidado_id and pa.visivel) then
      raise exception 'Este parceiro ainda não está publicado no Hub.' using errcode = '23514';
    end if;
  elsif papel <> 'membro' then
    raise exception 'Convide um membro ou parceiro da NEXIA.' using errcode = '23514';
  end if;
  if exists (select 1 from public.participacoes p where p.empreendimento_id = new.empreendimento_id and p.membro_id = new.convidado_id) then
    raise exception 'Esta pessoa já participa do empreendimento.' using errcode = '23505';
  end if;
  return new;
end;
$$;

revoke all on function public.empreendimentos_convites_conferir() from public, anon, authenticated;

create trigger empreendimentos_convites_conferir
  before insert on public.empreendimentos_convites
  for each row execute function public.empreendimentos_convites_conferir();

/** O convidado aceita (entra como participante, só lendo e comentando) ou recusa. */
create function public.responder_convite_empreendimento(p_convite uuid, p_aceitar boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
begin
  select * into c from public.empreendimentos_convites where id = p_convite for update;
  if c.id is null or c.convidado_id is distinct from auth.uid() then
    raise exception 'Convite não encontrado.' using errcode = '42501';
  end if;
  if c.status <> 'pendente' then
    raise exception 'Este convite já foi respondido.' using errcode = '23514';
  end if;
  update public.empreendimentos_convites
     set status = case when p_aceitar then 'aceito' else 'recusado' end, respondido_em = now()
   where id = p_convite;
  if p_aceitar then
    insert into public.participacoes (membro_id, empreendimento_id, papel)
    values (c.convidado_id, c.empreendimento_id, c.papel)
    on conflict (membro_id, empreendimento_id) do nothing;
  end if;
  return c.empreendimento_id;
end;
$$;

revoke all on function public.responder_convite_empreendimento(uuid, boolean) from public, anon;
grant execute on function public.responder_convite_empreendimento(uuid, boolean) to authenticated;

/** Convites pendentes do usuário logado, com o nome do empreendimento e de quem convidou. */
create function public.meus_convites_empreendimento()
returns table (id uuid, empreendimento_id uuid, empreendimento text, convidado_por text, papel public.papel_participacao, mensagem text, criado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.empreendimento_id, e.nome, coalesce(nullif(trim(pf.nome), ''), 'Equipe NEXIA'), c.papel, c.mensagem, c.criado_em
  from public.empreendimentos_convites c
  join public.empreendimentos e on e.id = c.empreendimento_id
  left join public.perfis pf on pf.id = c.convidado_por
  where c.convidado_id = auth.uid() and c.status = 'pendente'
  order by c.criado_em desc
$$;

revoke all on function public.meus_convites_empreendimento() from public, anon;
grant execute on function public.meus_convites_empreendimento() to authenticated;

/**
 * Quem pode ser convidado: membros (só o nome; o dossiê é privado) e parceiros publicados (nome, empresa
 * e serviços). Só o dono e a equipe/admin consultam.
 */
create function public.candidatos_ao_empreendimento(p_empreendimento uuid)
returns table (id uuid, nome text, tipo text, empresa text, servicos text[], servicos_outro text)
language sql
stable
security definer
set search_path = ''
as $$
  select pf.id, pf.nome, pf.papel::text, pa.nome_publico, coalesce(pa.servicos, '{}'), pa.servicos_outro
  from public.perfis pf
  left join public.parceiros pa on pa.perfil_id = pf.id
  where (public.eh_dono_do_empreendimento(p_empreendimento) or public.eh_equipe_ou_admin())
    and nullif(trim(pf.nome), '') is not null
    and (pf.papel::text = 'membro' or (pf.papel::text = 'parceiro' and pa.visivel))
    and pf.id <> auth.uid()
    and not exists (select 1 from public.participacoes p where p.empreendimento_id = p_empreendimento and p.membro_id = pf.id)
  order by pf.nome
  limit 500
$$;

revoke all on function public.candidatos_ao_empreendimento(uuid) from public, anon;
grant execute on function public.candidatos_ao_empreendimento(uuid) to authenticated;

-- 5. Comentários ---------------------------------------------------------------------------------------

create table public.empreendimentos_comentarios (
  id uuid primary key default gen_random_uuid(),
  empreendimento_id uuid not null references public.empreendimentos (id) on delete cascade,
  autor_id uuid references public.perfis (id) on delete set null default auth.uid(),
  texto text not null check (length(trim(texto)) between 1 and 2000),
  criado_em timestamptz not null default now()
);

create index empreendimentos_comentarios_emp_idx on public.empreendimentos_comentarios (empreendimento_id, criado_em);

alter table public.empreendimentos_comentarios enable row level security;

create policy "comentários: participantes e equipe/admin leem"
  on public.empreendimentos_comentarios for select to authenticated
  using (public.participa_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin());

create policy "comentários: participantes e equipe/admin escrevem em nome próprio"
  on public.empreendimentos_comentarios for insert to authenticated
  with check (
    autor_id = auth.uid()
    and (public.participa_do_empreendimento(empreendimento_id) or public.eh_equipe_ou_admin())
  );

create policy "comentários: o autor ou o admin apagam"
  on public.empreendimentos_comentarios for delete to authenticated
  using (autor_id = auth.uid() or public.eh_admin());

revoke all on public.empreendimentos_comentarios from anon, authenticated;
grant select, delete on public.empreendimentos_comentarios to authenticated;
grant insert (empreendimento_id, autor_id, texto) on public.empreendimentos_comentarios to authenticated;
grant all on public.empreendimentos_comentarios to service_role;
