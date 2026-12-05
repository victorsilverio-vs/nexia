-- Registro de negócios e indicações (Termo de Parceria, cláusulas 5 a 8; Termo de Adesão, cláusulas 6 e 7).
--
--   * Prestador = parceiro ou membro que presta o serviço ao cliente indicado.
--   * Indicador = membro ou parceiro que indicou. Nulo = indicação da VS/equipe (ou ainda não identificado:
--     o prestador escreve o nome em `indicador_informado` e a equipe liga à pessoa certa ao conferir).
--   * Quem pode registrar:
--       - o prestador, a negociação com cliente que veio pela NEXIA;
--       - quem indica (membro ou parceiro), apontando um prestador da plataforma;
--       - a equipe/admin, qualquer registro (inclusive indicações da VS, com data retroativa).
--   * A data da indicação é prova (não circunvenção, 24 meses): para membro e parceiro é sempre o dia do registro
--     e não muda depois. Só a equipe corrige.
--   * Ao fechar, o banco calcula a taxa pela Matriz Comercial vigente na data da indicação (cláusula 6.3):
--     linha do acordo com o mesmo serviço; sem acordo ou sem linha, 5%. Indicação de membro/parceiro divide
--     a taxa meio a meio com a VS (cláusula 6.4 / 6.2 do membro). A equipe confere; conferido, fica congelado.
--   * Só prestador e equipe veem o comprovante (bucket privado "negocios", pasta do prestador).

create type public.status_negocio as enum ('novo', 'em_contato', 'em_negociacao', 'fechado', 'perdido');

create table public.negocios (
  id                  uuid primary key default gen_random_uuid(),
  prestador_id        uuid not null references public.perfis (id) on delete restrict,
  indicador_id        uuid references public.perfis (id) on delete set null,
  indicador_informado text check (length(indicador_informado) <= 200),
  registrado_por      uuid references public.perfis (id) on delete set null default auth.uid(),
  indicado_em         date not null default (now() at time zone 'America/Sao_Paulo')::date,
  cliente_nome        text not null check (length(trim(cliente_nome)) between 2 and 200),
  cliente_contato     text check (length(cliente_contato) <= 200),
  servico             text not null check (length(trim(servico)) between 2 and 200),
  descricao           text check (length(descricao) <= 2000),
  status              public.status_negocio not null default 'novo',
  status_em           timestamptz not null default now(),
  motivo_perda        text check (length(motivo_perda) <= 1000),
  valor_fechado       numeric(14, 2) check (valor_fechado > 0),
  fechado_em          date,
  comprovante         text check (length(comprovante) <= 400),
  percentual_manual   numeric(5, 2) check (percentual_manual > 0 and percentual_manual <= 100),
  percentual_taxa     numeric(5, 2),
  parte_indicador_pct numeric(5, 2),
  acordo_id           uuid references public.acordos_comerciais (id) on delete set null,
  conferido_em        timestamptz,
  conferido_por       uuid references public.perfis (id) on delete set null,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  constraint negocios_fechado_completo check (status <> 'fechado' or (valor_fechado is not null and fechado_em is not null)),
  constraint negocios_perdido_com_motivo check (status <> 'perdido' or length(trim(coalesce(motivo_perda, ''))) > 0),
  constraint negocios_conferido_fechado check (conferido_em is null or status = 'fechado'),
  constraint negocios_indicador_nao_prestador check (indicador_id is null or indicador_id <> prestador_id)
);

create index negocios_prestador_idx on public.negocios (prestador_id, status);
create index negocios_indicador_idx on public.negocios (indicador_id) where indicador_id is not null;
create index negocios_status_idx on public.negocios (status, status_em);
comment on table public.negocios is 'Indicações e negócios originados na NEXIA, com status, valor fechado e Taxa de Negócio.';

alter table public.negocios enable row level security;
revoke all on public.negocios from anon, authenticated;
grant select, delete on public.negocios to authenticated;
grant insert (prestador_id, indicador_id, indicador_informado, indicado_em, cliente_nome, cliente_contato, servico, descricao,
              status, motivo_perda, valor_fechado, fechado_em, comprovante, percentual_manual)
  on public.negocios to authenticated;
grant update (prestador_id, indicador_id, indicador_informado, indicado_em, cliente_nome, cliente_contato, servico, descricao,
              status, motivo_perda, valor_fechado, fechado_em, comprovante, percentual_manual, conferido_em, conferido_por)
  on public.negocios to authenticated;
grant select, insert, update, delete on public.negocios to service_role;

-- Funções auxiliares (security definer: leem perfis, parceiros e acordos sem depender do RLS de quem chama).

create function public.papel_de(p_perfil uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select papel::text from public.perfis where id = p_perfil
$$;

revoke all on function public.papel_de(uuid) from public, anon;
grant execute on function public.papel_de(uuid) to authenticated;

/** Quem pode receber indicação pela plataforma: parceiro publicado no Hub ou membro com acordo comercial aceito. */
create function public.pode_receber_indicacao(p_perfil uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.parceiros p where p.perfil_id = p_perfil and p.visivel)
      or exists (
        select 1 from public.acordos_comerciais a join public.perfis pf on pf.id = a.perfil_id
        where a.perfil_id = p_perfil and a.status = 'aceito' and pf.papel::text = 'membro'
      )
$$;

revoke all on function public.pode_receber_indicacao(uuid) from public, anon;
grant execute on function public.pode_receber_indicacao(uuid) to authenticated;

/** Lista para o formulário "Indicar": só nome e tipo, nunca contato. Exclui quem pergunta. */
create function public.prestadores_para_indicacao()
returns table (id uuid, nome text, tipo text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.perfil_id, coalesce(nullif(trim(p.nome_publico), ''), pf.nome, 'Parceiro'), 'parceiro'
    from public.parceiros p join public.perfis pf on pf.id = p.perfil_id
   where p.visivel and p.perfil_id <> auth.uid()
  union
  select distinct pf.id, coalesce(nullif(trim(pf.nome), ''), 'Membro'), 'membro'
    from public.acordos_comerciais a join public.perfis pf on pf.id = a.perfil_id
   where a.status = 'aceito' and pf.papel::text = 'membro' and pf.id <> auth.uid()
  order by 2
$$;

revoke all on function public.prestadores_para_indicacao() from public, anon;
grant execute on function public.prestadores_para_indicacao() to authenticated;

/**
 * Percentual da Taxa de Negócio: acordo aceito mais recente até o fim do dia da indicação (horário de Brasília),
 * linha com o mesmo serviço (sem diferenciar maiúsculas e espaços). Sem acordo ou sem linha: 5%.
 */
create function public.taxa_vigente(p_prestador uuid, p_servico text, p_data date, out percentual numeric, out acordo_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a record;
  linha jsonb;
begin
  -- Percentuais são sigilosos: só o próprio prestador, a equipe/admin ou o servidor (sem usuário) consultam.
  if auth.uid() is not null and auth.uid() <> p_prestador and not public.eh_equipe_ou_admin() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  percentual := 5;
  acordo_id := null;
  select ac.id, ac.linhas into a
    from public.acordos_comerciais ac
   where ac.perfil_id = p_prestador
     and ac.aceito_em is not null
     and ac.aceito_em < ((p_data + 1)::timestamp at time zone 'America/Sao_Paulo')
     and ac.status in ('aceito', 'substituido', 'cancelado')
     and (ac.status <> 'cancelado' or ac.encerrado_em >= (p_data::timestamp at time zone 'America/Sao_Paulo'))
   order by ac.aceito_em desc
   limit 1;
  if a.id is null then
    return;
  end if;
  acordo_id := a.id;
  for linha in select * from jsonb_array_elements(a.linhas) loop
    if lower(regexp_replace(trim(linha ->> 'servico'), '\s+', ' ', 'g')) = lower(regexp_replace(trim(p_servico), '\s+', ' ', 'g')) then
      percentual := (linha ->> 'percentual')::numeric;
      return;
    end if;
  end loop;
end;
$$;

revoke all on function public.taxa_vigente(uuid, text, date) from public, anon;
grant execute on function public.taxa_vigente(uuid, text, date) to authenticated;

-- Políticas ----------------------------------------------------------------------------

create policy "negocios: prestador, indicador, quem registrou ou equipe/admin leem"
  on public.negocios for select to authenticated
  using (
    public.eh_equipe_ou_admin()
    or prestador_id = auth.uid()
    or indicador_id = auth.uid()
    or registrado_por = auth.uid()
  );

create policy "negocios: prestador registra o que recebeu, quem indica aponta um prestador, ou equipe/admin"
  on public.negocios for insert to authenticated
  with check (
    public.eh_equipe_ou_admin()
    or (
      public.papel_atual()::text in ('membro', 'parceiro')
      and (
        (prestador_id = auth.uid() and indicador_id is null)
        or (indicador_id = auth.uid() and public.pode_receber_indicacao(prestador_id))
      )
    )
  );

create policy "negocios: prestador atualiza enquanto não conferido; equipe/admin sempre"
  on public.negocios for update to authenticated
  using (public.eh_equipe_ou_admin() or (prestador_id = auth.uid() and conferido_em is null))
  with check (public.eh_equipe_ou_admin() or (prestador_id = auth.uid() and conferido_em is null));

create policy "negocios: equipe/admin apagam"
  on public.negocios for delete to authenticated
  using (public.eh_equipe_ou_admin());

-- Regras de escrita e cálculo da taxa ---------------------------------------------------

create function public.negocios_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  servidor boolean := current_user in ('postgres', 'service_role', 'supabase_admin');
  equipe boolean := servidor or public.eh_equipe_ou_admin();
  t record;
begin
  new.atualizado_em := now();

  if tg_op = 'INSERT' then
    new.status_em := now();
    new.criado_em := now();
    if not equipe then
      new.registrado_por := auth.uid();
      new.indicado_em := (now() at time zone 'America/Sao_Paulo')::date;
      if new.percentual_manual is not null then
        raise exception 'só a equipe define percentual manual' using errcode = '42501';
      end if;
      -- Quem só indica não informa andamento nem valor: isso é do prestador.
      if new.indicador_id = auth.uid() and (new.status <> 'novo' or new.valor_fechado is not null or new.comprovante is not null) then
        raise exception 'quem indica registra só a indicação; o andamento é do prestador' using errcode = '42501';
      end if;
    end if;
  else
    if new.criado_em is distinct from old.criado_em or new.registrado_por is distinct from old.registrado_por then
      raise exception 'dados de origem do negócio não mudam' using errcode = '42501';
    end if;
    if not equipe then
      if new.prestador_id is distinct from old.prestador_id or new.indicador_id is distinct from old.indicador_id
         or new.indicado_em is distinct from old.indicado_em then
        raise exception 'prestador, indicador e data da indicação só a equipe corrige' using errcode = '42501';
      end if;
      if new.percentual_manual is distinct from old.percentual_manual
         or new.conferido_em is distinct from old.conferido_em or new.conferido_por is distinct from old.conferido_por then
        raise exception 'só a equipe confere e ajusta a taxa' using errcode = '42501';
      end if;
    end if;
    if new.status is distinct from old.status then
      new.status_em := now();
    end if;
    if new.conferido_em is not null and old.conferido_em is null then
      new.conferido_por := auth.uid();
    elsif new.conferido_em is null then
      new.conferido_por := null;
    end if;
  end if;

  if new.indicador_id is not null and coalesce(public.papel_de(new.indicador_id), '') not in ('membro', 'parceiro', 'equipe', 'admin') then
    raise exception 'indicador inválido' using errcode = '23514';
  end if;
  if new.comprovante is not null and not starts_with(new.comprovante, new.prestador_id::text || '/') then
    raise exception 'comprovante fora da pasta do prestador' using errcode = '42501';
  end if;

  -- Taxa: calculada enquanto o negócio fechado não foi conferido; conferido, fica congelada.
  if new.status = 'fechado' then
    -- Recalcula até a conferência (inclusive no próprio ato de conferir); depois, só se a equipe desfizer.
    if tg_op = 'INSERT' or old.conferido_em is null or new.conferido_em is null then
      select * into t from public.taxa_vigente(new.prestador_id, new.servico, new.indicado_em);
      new.acordo_id := t.acordo_id;
      new.percentual_taxa := coalesce(new.percentual_manual, t.percentual);
      new.parte_indicador_pct :=
        case when new.indicador_id is not null and public.papel_de(new.indicador_id) in ('membro', 'parceiro') then 50 else 0 end;
    end if;
  else
    if new.conferido_em is not null and (tg_op = 'INSERT' or old.conferido_em is null) then
      raise exception 'só negócio fechado é conferido' using errcode = '23514';
    end if;
    new.percentual_taxa := null;
    new.parte_indicador_pct := null;
    new.acordo_id := null;
    new.conferido_em := null;
    new.conferido_por := null;
  end if;
  return new;
end;
$$;

revoke all on function public.negocios_proteger() from public, anon, authenticated;

create trigger negocios_proteger
  before insert or update on public.negocios
  for each row execute function public.negocios_proteger();

-- Comprovantes ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'negocios', 'negocios', false, 20971520,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do nothing;

create policy "negocios: prestador envia comprovantes na própria pasta"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'negocios' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "negocios: comprovante visível ao prestador e à equipe/admin"
  on storage.objects for select to authenticated
  using (bucket_id = 'negocios' and ((storage.foldername(name))[1] = auth.uid()::text or public.eh_equipe_ou_admin()));

create policy "negocios: prestador apaga os próprios comprovantes; equipe/admin, qualquer um"
  on storage.objects for delete to authenticated
  using (bucket_id = 'negocios' and ((storage.foldername(name))[1] = auth.uid()::text or public.eh_equipe_ou_admin()));
