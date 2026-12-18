-- Oportunidades: o parecer da VS fica guardado na plataforma (não só no e-mail) e a localização no mapa
-- passa a aparecer para quem vê a oportunidade, sem precisar demonstrar interesse.
-- Endereço por extenso e anexos (matrícula e documentos) continuam restritos.

-- 1. Histórico do parecer --------------------------------------------------------------------------

create table public.oportunidades_pareceres (
  id uuid primary key default gen_random_uuid(),
  oportunidade_id uuid not null references public.oportunidades (id) on delete cascade,
  status text not null,
  nota text check (length(nota) <= 1000),
  decidido_por uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now()
);

create index oportunidades_pareceres_op_idx on public.oportunidades_pareceres (oportunidade_id, criado_em);

alter table public.oportunidades_pareceres enable row level security;

-- Só o autor e a equipe/admin leem. Ninguém grava direto: quem grava é o gatilho abaixo.
create policy "pareceres: autor e equipe/admin veem"
  on public.oportunidades_pareceres for select to authenticated
  using (public.eh_autor_da_oportunidade(oportunidade_id) or public.eh_equipe_ou_admin());

revoke all on public.oportunidades_pareceres from anon, authenticated;
grant select on public.oportunidades_pareceres to authenticated;
grant all on public.oportunidades_pareceres to service_role;

/** Cada decisão do admin (mudança de status ou de nota) vira uma linha do histórico. */
create function public.oportunidades_registrar_parecer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.status is distinct from old.status or new.nota_admin is distinct from old.nota_admin)
     and public.eh_admin() and old.autor_id <> auth.uid() then
    insert into public.oportunidades_pareceres (oportunidade_id, status, nota, decidido_por)
    values (new.id, new.status, new.nota_admin, auth.uid());
  end if;
  return null;
end;
$$;

revoke all on function public.oportunidades_registrar_parecer() from public, anon, authenticated;

create trigger oportunidades_registrar_parecer
  after update on public.oportunidades
  for each row execute function public.oportunidades_registrar_parecer();

-- Decisões já tomadas antes desta migração: guarda a última, com a data em que foi tomada.
insert into public.oportunidades_pareceres (oportunidade_id, status, nota, decidido_por, criado_em)
select o.id, o.status, o.nota_admin, o.decidida_por, coalesce(o.decidida_em, o.atualizada_em)
from public.oportunidades o
where o.decidida_em is not null or o.nota_admin is not null;

-- 2. Localização no mapa ----------------------------------------------------------------------------

/**
 * Link do mapa para quem pode ver a oportunidade (a mesma regra da leitura da tabela oportunidades).
 * O endereço por extenso e os anexos continuam só com o autor, a equipe e o interesse aceito.
 */
create function public.mapa_da_oportunidade(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select pr.link_mapa
  from public.oportunidades_privado pr
  join public.oportunidades o on o.id = pr.oportunidade_id
  where pr.oportunidade_id = p_id
    and (
      o.autor_id = auth.uid()
      or public.eh_equipe_ou_admin()
      or (
        coalesce(public.papel_de(auth.uid()), '') in ('membro', 'parceiro')
        and (public.oportunidade_na_vitrine(o.id) or public.demonstrou_interesse(o.id))
      )
    )
$$;

revoke all on function public.mapa_da_oportunidade(uuid) from public, anon;
grant execute on function public.mapa_da_oportunidade(uuid) to authenticated, service_role;
