-- Termo de Adesão: dados contratuais, aceite eletrônico com prova, e consentimentos da cláusula 8.3.
--
-- Regras:
--   * O membro preenche os próprios dados contratuais (nome/razão social, CPF/CNPJ, endereço, representante).
--   * A condição promocional (cláusula 3.2) só é definida pela equipe/admin.
--   * O aceite é gravado só pelo servidor, depois de conferir o código enviado ao e-mail.
--     Fica o texto exato aceito, o hash, a versão, data, e-mail, IP e navegador. Ninguém altera nem apaga.
--   * Códigos de confirmação: só o servidor lê e grava.
--   * Consentimentos ganham "gravacao" e a opção do Maps (com nome ou anônimo).

-- Consentimentos ---------------------------------------------------------------

alter type public.tipo_consentimento add value if not exists 'gravacao';

alter table public.consentimentos
  add column opcao text check (opcao is null or opcao in ('com_nome', 'anonimo'));

grant insert (tipo, aceito, opcao) on public.consentimentos to authenticated;

-- Dados contratuais -------------------------------------------------------------

create type public.tipo_pessoa as enum ('pf', 'pj');

create table public.dados_contratuais (
  perfil_id            uuid primary key references public.perfis (id) on delete cascade,
  tipo_pessoa          public.tipo_pessoa not null default 'pf',
  nome                 text not null default '',
  documento            text,
  endereco             text,
  representante_nome   text,
  representante_cpf    text,
  condicao_promocional text,
  atualizado_em        timestamptz not null default now()
);

comment on table public.dados_contratuais is 'Qualificação da parte no Termo de Adesão. CPF/CNPJ só dígitos.';

alter table public.dados_contratuais enable row level security;
revoke all on public.dados_contratuais from anon, authenticated;
grant select on public.dados_contratuais to authenticated;
grant insert (perfil_id, tipo_pessoa, nome, documento, endereco, representante_nome, representante_cpf, condicao_promocional)
  on public.dados_contratuais to authenticated;
grant update (tipo_pessoa, nome, documento, endereco, representante_nome, representante_cpf, condicao_promocional)
  on public.dados_contratuais to authenticated;
grant select, insert, update, delete on public.dados_contratuais to service_role;

create policy "dados_contratuais: ler os próprios ou ser equipe/admin"
  on public.dados_contratuais for select
  to authenticated
  using (perfil_id = auth.uid() or public.eh_equipe_ou_admin());

create policy "dados_contratuais: criar os próprios ou ser equipe/admin"
  on public.dados_contratuais for insert
  to authenticated
  with check (perfil_id = auth.uid() or public.eh_equipe_ou_admin());

create policy "dados_contratuais: editar os próprios ou ser equipe/admin"
  on public.dados_contratuais for update
  to authenticated
  using (perfil_id = auth.uid() or public.eh_equipe_ou_admin())
  with check (perfil_id = auth.uid() or public.eh_equipe_ou_admin());

create function public.dados_contratuais_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  if current_user in ('postgres', 'service_role', 'supabase_admin') or public.eh_equipe_ou_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' and new.condicao_promocional is not null then
    raise exception 'só equipe ou admin define condição promocional' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.condicao_promocional is distinct from old.condicao_promocional then
    raise exception 'só equipe ou admin define condição promocional' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger dados_contratuais_proteger
  before insert or update on public.dados_contratuais
  for each row execute function public.dados_contratuais_proteger();

-- Aceites ----------------------------------------------------------------------

create table public.aceites_termo (
  id                bigint generated always as identity primary key,
  perfil_id         uuid references public.perfis (id) on delete set null,
  termo             text not null,
  versao            text not null,
  hash_conteudo     text not null,
  conteudo          text not null,       -- texto exato aceito, já preenchido
  dados_parte       jsonb not null,
  escolhas          jsonb not null,
  aceite_arbitragem boolean,
  email_confirmado  text not null,
  ip                text,
  navegador         text,
  aceito_em         timestamptz not null default now()
);

create index aceites_termo_perfil_idx on public.aceites_termo (perfil_id, termo, aceito_em desc);

comment on table public.aceites_termo is 'Prova dos aceites eletrônicos de termos. Imutável.';

alter table public.aceites_termo enable row level security;
revoke all on public.aceites_termo from anon, authenticated;
grant select on public.aceites_termo to authenticated;
grant select, insert on public.aceites_termo to service_role;

create policy "aceites_termo: ler os próprios ou ser equipe/admin"
  on public.aceites_termo for select
  to authenticated
  using (perfil_id = auth.uid() or public.eh_equipe_ou_admin());

-- Ninguém altera nem apaga um aceite (nem o servidor). Só a exclusão da conta desliga o perfil (set null).
create function public.aceites_termo_imutavel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.perfil_id is null and old.perfil_id is not null
     and (to_jsonb(new) - 'perfil_id') = (to_jsonb(old) - 'perfil_id') then
    return new; -- conta excluída: mantém a prova, sem o vínculo
  end if;
  raise exception 'aceites de termo não podem ser alterados nem apagados' using errcode = '42501';
end;
$$;

create trigger aceites_termo_imutavel
  before update or delete on public.aceites_termo
  for each row execute function public.aceites_termo_imutavel();

-- Códigos de confirmação (só o servidor) ---------------------------------------

create table public.codigos_confirmacao (
  id          bigint generated always as identity primary key,
  perfil_id   uuid not null references public.perfis (id) on delete cascade,
  finalidade  text not null,
  codigo_hash text not null,
  expira_em   timestamptz not null,
  tentativas  integer not null default 0,
  usado_em    timestamptz,
  criado_em   timestamptz not null default now()
);

create index codigos_confirmacao_perfil_idx on public.codigos_confirmacao (perfil_id, finalidade, criado_em desc);

alter table public.codigos_confirmacao enable row level security;
revoke all on public.codigos_confirmacao from anon, authenticated;
grant select, insert, update, delete on public.codigos_confirmacao to service_role;
