-- Execução do plano de ação (marco 6).
--
-- O plano de ação está na última versão publicada do planejamento (planejamentos_versoes.conteudo->'planoAcao'),
-- cada item com um id que não muda entre versões. Aqui fica só o que acontece com cada item:
--   * execucao_itens: situação (a fazer → feito pelo membro → confirmado ou devolvido pela equipe).
--   * evidencias: arquivo (bucket privado "evidencias", pasta do membro) ou link.
--   * notas: observação, dúvida ou necessidade do membro; o admin responde e marca como discutida no board.
--
-- Regras (CLAUDE.md): o membro não edita o conteúdo do plano; só marca, anexa e anota.
-- Mudanças de situação passam por funções (marcar_item, revisar_item) que conferem quem pode o quê.

create type public.status_item as enum ('a_fazer', 'feito_membro', 'confirmado', 'devolvido');
create type public.tipo_nota as enum ('observacao', 'duvida', 'necessidade');

-- O item existe na última versão publicada do planejamento do membro?
create function public.item_publicado(p_membro uuid, p_item text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from (
      select conteudo from public.planejamentos_versoes
      where membro_id = p_membro
      order by versao desc
      limit 1
    ) v,
    jsonb_array_elements(coalesce(v.conteudo -> 'planoAcao', '[]'::jsonb)) i
    where i ->> 'id' = p_item
  );
$$;

revoke all on function public.item_publicado(uuid, text) from public, anon;
grant execute on function public.item_publicado(uuid, text) to authenticated;

-- execucao_itens -----------------------------------------------------------------

create table public.execucao_itens (
  id            uuid primary key default gen_random_uuid(),
  membro_id     uuid not null references public.perfis (id) on delete cascade,
  item_id       text not null check (length(item_id) between 1 and 64),
  status        public.status_item not null default 'a_fazer',
  concluido_em  timestamptz,
  revisado_por  uuid references public.perfis (id) on delete set null,
  revisado_em   timestamptz,
  comentario    text check (length(comentario) <= 2000),
  atualizado_em timestamptz not null default now(),
  unique (membro_id, item_id)
);

create index execucao_itens_status_idx on public.execucao_itens (status, atualizado_em);
comment on table public.execucao_itens is 'Situação de cada item do plano de ação. Só muda pelas funções marcar_item e revisar_item.';

alter table public.execucao_itens enable row level security;
revoke all on public.execucao_itens from anon, authenticated;
grant select on public.execucao_itens to authenticated;
grant select, insert, update, delete on public.execucao_itens to service_role;

create policy "execucao: o próprio membro, equipe e admin leem"
  on public.execucao_itens for select to authenticated
  using (membro_id = auth.uid() or public.eh_equipe_ou_admin());

-- O item já foi confirmado pela equipe? (aí evidências e situação ficam travadas)
create function public.item_confirmado(p_membro uuid, p_item text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.execucao_itens
    where membro_id = p_membro and item_id = p_item and status = 'confirmado'
  );
$$;

revoke all on function public.item_confirmado(uuid, text) from public, anon;
grant execute on function public.item_confirmado(uuid, text) to authenticated;

-- O membro marca "concluí" (p_concluido = true) ou desfaz enquanto ninguém revisou.
create function public.marcar_item(p_item text, p_concluido boolean)
returns public.status_item
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  atual public.status_item;
begin
  if eu is null or not public.item_publicado(eu, p_item) then
    raise exception 'item não encontrado no seu plano' using errcode = '42501';
  end if;

  select status into atual from public.execucao_itens where membro_id = eu and item_id = p_item for update;

  if p_concluido then
    if atual = 'confirmado' then
      raise exception 'item já confirmado pela equipe' using errcode = '42501';
    end if;
    insert into public.execucao_itens (membro_id, item_id, status, concluido_em)
    values (eu, p_item, 'feito_membro', now())
    on conflict (membro_id, item_id) do update
      set status = 'feito_membro', concluido_em = now(), atualizado_em = now();
    return 'feito_membro';
  end if;

  if atual is distinct from 'feito_membro' then
    raise exception 'só dá para desfazer antes da revisão da equipe' using errcode = '42501';
  end if;
  update public.execucao_itens
    set status = 'a_fazer', concluido_em = null, atualizado_em = now()
    where membro_id = eu and item_id = p_item;
  return 'a_fazer';
end;
$$;

revoke all on function public.marcar_item(text, boolean) from public, anon;
grant execute on function public.marcar_item(text, boolean) to authenticated;

-- Equipe ou admin confirma, devolve (com comentário) ou reabre um item confirmado.
create function public.revisar_item(p_membro uuid, p_item text, p_decisao text, p_comentario text default null)
returns public.status_item
language plpgsql
security definer
set search_path = ''
as $$
declare
  atual public.status_item;
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
begin
  if not public.eh_equipe_ou_admin() then
    raise exception 'só a equipe revisa itens' using errcode = '42501';
  end if;
  if v_comentario is not null and length(v_comentario) > 2000 then
    raise exception 'comentário longo demais' using errcode = '22001';
  end if;

  select status into atual from public.execucao_itens where membro_id = p_membro and item_id = p_item for update;

  if p_decisao in ('confirmado', 'devolvido') then
    if atual is distinct from 'feito_membro' then
      raise exception 'o item precisa estar marcado como feito pelo membro' using errcode = '42501';
    end if;
    if p_decisao = 'devolvido' and v_comentario is null then
      raise exception 'explique ao membro por que o item voltou' using errcode = '23514';
    end if;
    update public.execucao_itens
      set status = p_decisao::public.status_item, revisado_por = auth.uid(), revisado_em = now(),
          comentario = v_comentario, atualizado_em = now()
      where membro_id = p_membro and item_id = p_item;
    return p_decisao::public.status_item;
  end if;

  if p_decisao = 'reabrir' then
    if atual is distinct from 'confirmado' then
      raise exception 'só itens confirmados podem ser reabertos' using errcode = '42501';
    end if;
    update public.execucao_itens
      set status = 'feito_membro', revisado_por = auth.uid(), revisado_em = now(),
          comentario = v_comentario, atualizado_em = now()
      where membro_id = p_membro and item_id = p_item;
    return 'feito_membro';
  end if;

  raise exception 'decisão inválida' using errcode = '22023';
end;
$$;

revoke all on function public.revisar_item(uuid, text, text, text) from public, anon;
grant execute on function public.revisar_item(uuid, text, text, text) to authenticated;

-- evidencias -----------------------------------------------------------------------

create table public.evidencias (
  id           uuid primary key default gen_random_uuid(),
  membro_id    uuid not null references public.perfis (id) on delete cascade,
  item_id      text not null check (length(item_id) between 1 and 64),
  autor_id     uuid references public.perfis (id) on delete set null default auth.uid(),
  nome         text not null check (length(nome) between 1 and 200),
  arquivo_path text check (length(arquivo_path) <= 400),
  url          text check (url ~* '^https?://' and length(url) <= 1000),
  tamanho      bigint check (tamanho >= 0),
  criado_em    timestamptz not null default now(),
  check ((arquivo_path is null) <> (url is null))
);

create index evidencias_item_idx on public.evidencias (membro_id, item_id, criado_em);
comment on table public.evidencias is 'Comprovantes de itens: arquivo no bucket "evidencias" (pasta do membro) ou link.';

alter table public.evidencias enable row level security;
revoke all on public.evidencias from anon, authenticated;
grant select, insert, delete on public.evidencias to authenticated;
grant select, insert, update, delete on public.evidencias to service_role;

create policy "evidencias: o próprio membro, equipe e admin leem"
  on public.evidencias for select to authenticated
  using (membro_id = auth.uid() or public.eh_equipe_ou_admin());

create policy "evidencias: membro anexa nos itens do próprio plano"
  on public.evidencias for insert to authenticated
  with check (
    membro_id = auth.uid()
    and autor_id = auth.uid()
    and public.item_publicado(auth.uid(), item_id)
    and not public.item_confirmado(auth.uid(), item_id)
    and (arquivo_path is null or arquivo_path like auth.uid()::text || '/%')
  );

create policy "evidencias: membro apaga as próprias antes da confirmação"
  on public.evidencias for delete to authenticated
  using (
    membro_id = auth.uid()
    and autor_id = auth.uid()
    and not public.item_confirmado(auth.uid(), item_id)
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidencias', 'evidencias', false, 20971520,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do nothing;

create policy "evidencias: membro envia arquivos na própria pasta"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'evidencias' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "evidencias: ler arquivos próprios ou ser equipe/admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'evidencias'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.eh_equipe_ou_admin())
  );

create policy "evidencias: membro apaga arquivos próprios"
  on storage.objects for delete to authenticated
  using (bucket_id = 'evidencias' and (storage.foldername(name))[1] = auth.uid()::text);

-- notas ------------------------------------------------------------------------------

create table public.notas (
  id             uuid primary key default gen_random_uuid(),
  membro_id      uuid not null references public.perfis (id) on delete cascade,
  item_id        text not null check (length(item_id) between 1 and 64),
  autor_id       uuid references public.perfis (id) on delete set null default auth.uid(),
  tipo           public.tipo_nota not null,
  texto          text not null check (length(btrim(texto)) between 1 and 3000),
  resposta       text check (length(resposta) <= 3000),
  respondido_por uuid references public.perfis (id) on delete set null,
  respondido_em  timestamptz,
  discutida_em   timestamptz,
  criado_em      timestamptz not null default now()
);

create index notas_item_idx on public.notas (membro_id, item_id, criado_em);
create index notas_pauta_idx on public.notas (tipo, criado_em) where discutida_em is null;
comment on table public.notas is 'Notas do membro nos itens. Dúvidas e necessidades abertas formam a pré-pauta do Board NEXIA.';

alter table public.notas enable row level security;
revoke all on public.notas from anon, authenticated;
grant select, insert, delete on public.notas to authenticated;
grant update (resposta, discutida_em) on public.notas to authenticated;
grant select, insert, update, delete on public.notas to service_role;

create policy "notas: o próprio membro, equipe e admin leem"
  on public.notas for select to authenticated
  using (membro_id = auth.uid() or public.eh_equipe_ou_admin());

create policy "notas: membro anota nos itens do próprio plano"
  on public.notas for insert to authenticated
  with check (
    membro_id = auth.uid()
    and autor_id = auth.uid()
    and resposta is null and discutida_em is null
    and public.item_publicado(auth.uid(), item_id)
  );

create policy "notas: membro apaga as próprias ainda sem resposta"
  on public.notas for delete to authenticated
  using (membro_id = auth.uid() and autor_id = auth.uid() and resposta is null and discutida_em is null);

create policy "notas: admin responde e marca como discutida"
  on public.notas for update to authenticated
  using (public.eh_admin()) with check (public.eh_admin());

create function public.notas_carimbar_resposta()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.resposta is distinct from old.resposta then
    new.respondido_em := case when new.resposta is null then null else now() end;
    new.respondido_por := case when new.resposta is null then null else auth.uid() end;
  end if;
  return new;
end;
$$;

create trigger notas_carimbar_resposta
  before update on public.notas
  for each row execute function public.notas_carimbar_resposta();
