-- Hub de Parceiros: papel "parceiro", perfil público no Hub e cargo do representante no contrato.
--
--   * O parceiro entra pagando o link próprio do Asaas (R$ 497/mês) ou cadastrado pela equipe.
--   * Na primeira entrada aceita o Termo de Parceria (mesma prova de aceite do Termo de Adesão).
--   * Preenche o perfil do Hub (serviços, regiões, condição para membros, contatos).
--   * O perfil só aparece para os membros depois que a equipe ou o admin marca "visível no Hub".
--   * O parceiro não enxerga dossiês, planos nem empreendimentos (as regras existentes já não dão acesso).
--
-- Atenção: o valor novo do tipo `papel` só pode ser usado depois que esta migração termina,
-- por isso as funções abaixo comparam o papel como texto.

alter type public.papel add value if not exists 'parceiro';

create function public.eh_parceiro()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.papel_atual()::text = 'parceiro', false)
$$;

revoke all on function public.eh_parceiro() from public, anon;
grant execute on function public.eh_parceiro() to authenticated;

-- Contrato: o Termo de Parceria qualifica o representante com o cargo. ---------------

alter table public.dados_contratuais add column representante_cargo text check (length(representante_cargo) <= 120);
grant insert (representante_cargo), update (representante_cargo) on public.dados_contratuais to authenticated;

-- Perfil no Hub de Parceiros ------------------------------------------------------

create table public.parceiros (
  perfil_id         uuid primary key references public.perfis (id) on delete cascade,
  nome_publico      text not null default '' check (length(nome_publico) <= 120),
  servicos          text[] not null default '{}',
  servicos_outro    text check (length(servicos_outro) <= 200),
  atuacao_nacional  boolean not null default false,
  ufs               text[] not null default '{}',
  regioes_detalhe   text check (length(regioes_detalhe) <= 500),
  descricao         text check (length(descricao) <= 2000),
  condicao_membros  text check (length(condicao_membros) <= 1000),
  cases             text check (length(cases) <= 3000),
  site              text check (length(site) <= 300 and site ~ '^https://'),
  instagram         text check (length(instagram) <= 100),
  contato_nome      text check (length(contato_nome) <= 120),
  contato_whatsapp  text check (length(contato_whatsapp) <= 20),
  contato_email     text check (length(contato_email) <= 200),
  atualizado_em     timestamptz not null default now(),
  visivel           boolean not null default false,
  visivel_em        timestamptz,
  visivel_por       uuid references public.perfis (id) on delete set null
);

comment on table public.parceiros is 'Perfil de cada parceiro no Hub. Membros veem só os marcados como visíveis pela equipe.';

alter table public.parceiros enable row level security;
revoke all on public.parceiros from anon, authenticated;
grant select, delete on public.parceiros to authenticated;
grant insert (perfil_id, nome_publico, servicos, servicos_outro, atuacao_nacional, ufs, regioes_detalhe, descricao,
              condicao_membros, cases, site, instagram, contato_nome, contato_whatsapp, contato_email)
  on public.parceiros to authenticated;
grant update (nome_publico, servicos, servicos_outro, atuacao_nacional, ufs, regioes_detalhe, descricao,
              condicao_membros, cases, site, instagram, contato_nome, contato_whatsapp, contato_email,
              visivel, visivel_em, visivel_por)
  on public.parceiros to authenticated;
grant select, insert, update, delete on public.parceiros to service_role;

create policy "parceiros: o próprio, equipe/admin, ou visível no Hub"
  on public.parceiros for select to authenticated
  using (perfil_id = auth.uid() or public.eh_equipe_ou_admin() or visivel);

create policy "parceiros: o próprio parceiro cria, ou equipe/admin"
  on public.parceiros for insert to authenticated
  with check ((perfil_id = auth.uid() and public.eh_parceiro()) or public.eh_equipe_ou_admin());

create policy "parceiros: o próprio parceiro edita, ou equipe/admin"
  on public.parceiros for update to authenticated
  using ((perfil_id = auth.uid() and public.eh_parceiro()) or public.eh_equipe_ou_admin())
  with check ((perfil_id = auth.uid() and public.eh_parceiro()) or public.eh_equipe_ou_admin());

create policy "parceiros: admin apaga"
  on public.parceiros for delete to authenticated
  using (public.eh_admin());

-- Só equipe/admin decide a visibilidade (curadoria, cláusula 4 do Termo de Parceria).
create function public.parceiros_proteger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  if current_user in ('postgres', 'service_role', 'supabase_admin') or public.eh_equipe_ou_admin() then
    if new.visivel and (tg_op = 'INSERT' or not old.visivel) then
      new.visivel_em := now();
      new.visivel_por := auth.uid();
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' and (new.visivel or new.visivel_em is not null or new.visivel_por is not null) then
    raise exception 'só a equipe publica o perfil no Hub' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (new.visivel is distinct from old.visivel
                           or new.visivel_em is distinct from old.visivel_em
                           or new.visivel_por is distinct from old.visivel_por) then
    raise exception 'só a equipe publica o perfil no Hub' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.parceiros_proteger() from public, anon, authenticated;

create trigger parceiros_proteger
  before insert or update on public.parceiros
  for each row execute function public.parceiros_proteger();
