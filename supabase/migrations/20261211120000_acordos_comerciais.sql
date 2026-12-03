-- Acordos comerciais (Matriz Comercial individual) de membros e parceiros.
--
--   * A equipe ou o admin escreve o acordo na ficha da pessoa: linhas com serviço, percentual, base e observação,
--     mais condições adicionais. Nasce como rascunho, invisível para a pessoa.
--   * "Enviar para aceite" muda para `enviado`: a pessoa vê e aceita na plataforma com código no e-mail.
--   * O aceite é gravado pelo servidor em aceites_termo (termo = 'acordo_comercial'), com texto exato e hash,
--     como o Termo. O acordo aceito fica imutável; o anterior passa a `substituido`.
--   * Só a equipe/admin cria, edita e envia. A pessoa só lê os próprios acordos já enviados.

create type public.status_acordo as enum ('rascunho', 'enviado', 'aceito', 'substituido', 'cancelado');

create table public.acordos_comerciais (
  id            uuid primary key default gen_random_uuid(),
  perfil_id     uuid not null references public.perfis (id) on delete cascade,
  versao        integer not null check (versao > 0),
  linhas        jsonb not null default '[]'::jsonb check (jsonb_typeof(linhas) = 'array' and jsonb_array_length(linhas) <= 30),
  condicoes     text check (length(condicoes) <= 4000),
  status        public.status_acordo not null default 'rascunho',
  criado_por    uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  enviado_em    timestamptz,
  aceite_id     bigint references public.aceites_termo (id) on delete set null,
  aceito_em     timestamptz,
  encerrado_em  timestamptz,
  unique (perfil_id, versao)
);

create index acordos_comerciais_status_idx on public.acordos_comerciais (status, perfil_id);
comment on table public.acordos_comerciais is 'Matriz Comercial individual de membros e parceiros, com versão e aceite.';

alter table public.acordos_comerciais enable row level security;
revoke all on public.acordos_comerciais from anon, authenticated;
grant select, delete on public.acordos_comerciais to authenticated;
grant insert (perfil_id, versao, linhas, condicoes) on public.acordos_comerciais to authenticated;
grant update (linhas, condicoes, status, enviado_em, encerrado_em) on public.acordos_comerciais to authenticated;
grant select, insert, update, delete on public.acordos_comerciais to service_role;

create policy "acordos: equipe/admin leem todos; a pessoa lê os próprios já enviados"
  on public.acordos_comerciais for select to authenticated
  using (public.eh_equipe_ou_admin() or (perfil_id = auth.uid() and status <> 'rascunho'));

create policy "acordos: equipe/admin criam"
  on public.acordos_comerciais for insert to authenticated
  with check (public.eh_equipe_ou_admin());

create policy "acordos: equipe/admin alteram"
  on public.acordos_comerciais for update to authenticated
  using (public.eh_equipe_ou_admin()) with check (public.eh_equipe_ou_admin());

create policy "acordos: equipe/admin apagam rascunhos"
  on public.acordos_comerciais for delete to authenticated
  using (public.eh_equipe_ou_admin() and status = 'rascunho');

-- Regras de mudança de status. O aceite (enviado → aceito) e a substituição (aceito → substituido)
-- só o servidor faz, depois de conferir o código. Conteúdo só muda no rascunho.
create function public.acordos_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  servidor boolean := current_user in ('postgres', 'service_role', 'supabase_admin');
begin
  new.atualizado_em := now();
  if tg_op = 'INSERT' then
    if not servidor and new.status <> 'rascunho' then
      raise exception 'acordo novo nasce como rascunho' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.perfil_id is distinct from old.perfil_id or new.versao is distinct from old.versao
     or new.criado_em is distinct from old.criado_em or new.criado_por is distinct from old.criado_por then
    raise exception 'dados de origem do acordo não mudam' using errcode = '42501';
  end if;

  if old.status <> 'rascunho' and (new.linhas is distinct from old.linhas or new.condicoes is distinct from old.condicoes) then
    raise exception 'só o rascunho pode ser editado; crie uma nova versão' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if servidor then
      return new;
    end if;
    -- Equipe/admin: rascunho → enviado; enviado → rascunho (recolher) ou cancelado; aceito → cancelado (encerrar).
    if not ((old.status = 'rascunho' and new.status = 'enviado')
            or (old.status = 'enviado' and new.status in ('rascunho', 'cancelado'))
            or (old.status = 'aceito' and new.status = 'cancelado')) then
      raise exception 'mudança de status não permitida: % → %', old.status, new.status using errcode = '42501';
    end if;
  end if;
  if not servidor and (new.aceite_id is distinct from old.aceite_id or new.aceito_em is distinct from old.aceito_em) then
    raise exception 'o aceite é registrado só pelo servidor' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.acordos_proteger() from public, anon, authenticated;

create trigger acordos_proteger
  before insert or update on public.acordos_comerciais
  for each row execute function public.acordos_proteger();
