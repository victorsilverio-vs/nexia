-- Ferramentas liberadas por etapa (metodologia: um passo de cada vez).
--
-- Regras (decisão do Victor), valem para o MEMBRO; equipe e admin sempre veem:
--   * Estudo de mercado: a partir da etapa 2 (ferramenta futura; a regra já fica pronta).
--   * Viabilidade: a partir da etapa 3.
--   * Business plan: a partir da etapa 3 E depois que o admin liberar para aquele empreendimento
--     (o Victor primeiro ajuda a acertar a viabilidade; só então o membro parte para o business plan).
-- Se a etapa voltar para trás ou a liberação for retirada, os dados continuam guardados, só somem para o membro.

alter table public.empreendimentos
  add column business_plan_liberado     boolean not null default false,
  add column business_plan_liberado_em  timestamptz,
  add column business_plan_liberado_por uuid references public.perfis (id) on delete set null;

comment on column public.empreendimentos.business_plan_liberado is 'Admin liberou o business plan para quem participa (vale a partir da etapa 3).';

/** Só o admin libera o business plan; quando e quem ficam registrados. */
create function public.empreendimentos_proteger_liberacao()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  servidor boolean := current_user in ('service_role', 'postgres', 'supabase_admin');
  mudou boolean;
begin
  mudou := case when tg_op = 'INSERT' then new.business_plan_liberado
                else new.business_plan_liberado is distinct from old.business_plan_liberado end;
  if not mudou then
    if tg_op = 'UPDATE' then
      new.business_plan_liberado_em := old.business_plan_liberado_em;
      new.business_plan_liberado_por := old.business_plan_liberado_por;
    end if;
    return new;
  end if;
  -- Ifs aninhados de propósito: o servidor (service_role) não pode chamar eh_admin().
  if not servidor then
    if not public.eh_admin() then
      raise exception 'Só o admin libera o business plan.';
    end if;
  end if;
  new.business_plan_liberado_em := case when new.business_plan_liberado then now() else null end;
  new.business_plan_liberado_por := case when new.business_plan_liberado then auth.uid() else null end;
  return new;
end;
$$;

create trigger empreendimentos_proteger_liberacao
  before insert or update on public.empreendimentos
  for each row execute function public.empreendimentos_proteger_liberacao();

/**
 * O membro participa do empreendimento E a ferramenta já está liberada para ele.
 * Ferramentas: 'mercado' (etapa 2+), 'viabilidade' (etapa 3+), 'business_plan' (etapa 3+ e liberado pelo admin).
 */
create function public.membro_pode_usar(p_empreendimento uuid, p_ferramenta text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.participa_do_empreendimento(p_empreendimento)
    and exists (
      select 1 from public.empreendimentos e
      where e.id = p_empreendimento
        and case p_ferramenta
          when 'mercado' then coalesce(e.etapa_atual, 0) >= 2
          when 'viabilidade' then coalesce(e.etapa_atual, 0) >= 3
          when 'business_plan' then coalesce(e.etapa_atual, 0) >= 3 and e.business_plan_liberado
          else false
        end
    )
$$;

revoke all on function public.membro_pode_usar(uuid, text) from public, anon;
grant execute on function public.membro_pode_usar(uuid, text) to authenticated, service_role;

-- Estudos de viabilidade: o membro só a partir da etapa 3 --------------------------------------

drop policy "estudos: participante ou equipe/admin leem" on public.estudos_viabilidade;
drop policy "estudos: participante ou equipe/admin criam" on public.estudos_viabilidade;
drop policy "estudos: participante ou equipe/admin alteram os destravados; admin altera todos" on public.estudos_viabilidade;
drop policy "estudos: participante ou equipe/admin apagam os destravados" on public.estudos_viabilidade;

create policy "estudos: membro na etapa 3+ ou equipe/admin leem"
  on public.estudos_viabilidade for select
  to authenticated
  using (public.membro_pode_usar(empreendimento_id, 'viabilidade') or public.eh_equipe_ou_admin());

create policy "estudos: membro na etapa 3+ ou equipe/admin criam"
  on public.estudos_viabilidade for insert
  to authenticated
  with check (public.membro_pode_usar(empreendimento_id, 'viabilidade') or public.eh_equipe_ou_admin());

create policy "estudos: membro na etapa 3+ ou equipe/admin alteram os destravados; admin altera todos"
  on public.estudos_viabilidade for update
  to authenticated
  using (
    public.eh_admin()
    or (not travado and (public.membro_pode_usar(empreendimento_id, 'viabilidade') or public.eh_equipe_ou_admin()))
  )
  with check (public.membro_pode_usar(empreendimento_id, 'viabilidade') or public.eh_equipe_ou_admin());

create policy "estudos: membro na etapa 3+ ou equipe/admin apagam os destravados"
  on public.estudos_viabilidade for delete
  to authenticated
  using (not travado and (public.membro_pode_usar(empreendimento_id, 'viabilidade') or public.eh_equipe_ou_admin()));

-- Business plan: o membro só com a liberação do admin -----------------------------------------

drop policy "business plans: participante ou equipe/admin leem" on public.business_plans;
drop policy "business plans: participante ou admin criam" on public.business_plans;
drop policy "business plans: participante ou admin alteram" on public.business_plans;
drop policy "business plans: participante ou admin apagam" on public.business_plans;

create policy "business plans: membro liberado ou equipe/admin leem"
  on public.business_plans for select
  to authenticated
  using (public.membro_pode_usar(empreendimento_id, 'business_plan') or public.eh_equipe_ou_admin());

create policy "business plans: membro liberado ou admin criam"
  on public.business_plans for insert
  to authenticated
  with check (public.membro_pode_usar(empreendimento_id, 'business_plan') or public.eh_admin());

create policy "business plans: membro liberado ou admin alteram"
  on public.business_plans for update
  to authenticated
  using (public.membro_pode_usar(empreendimento_id, 'business_plan') or public.eh_admin())
  with check (public.membro_pode_usar(empreendimento_id, 'business_plan') or public.eh_admin());

create policy "business plans: membro liberado ou admin apagam"
  on public.business_plans for delete
  to authenticated
  using (public.membro_pode_usar(empreendimento_id, 'business_plan') or public.eh_admin());

-- Arquivos do business plan seguem a mesma regra.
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
        public.membro_pode_usar(bp.empreendimento_id, 'business_plan')
        or public.eh_admin()
        or (not escrever and public.eh_equipe_ou_admin())
      )
  )
$$;
