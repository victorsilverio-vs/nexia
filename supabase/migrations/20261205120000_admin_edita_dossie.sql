-- Na reunião de onboarding, o Victor (admin) revisa e edita o dossiê junto com o membro,
-- inclusive depois de enviado. Fica registrado quem editou e quando.

alter table public.dossies
  add column editado_por uuid references public.perfis (id) on delete set null,
  add column editado_em timestamptz;

comment on column public.dossies.editado_por is 'Última pessoa da NEXIA (não o membro) que editou o dossiê.';

create or replace function public.dossies_carimbar_atualizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  if auth.uid() is not null and auth.uid() is distinct from new.membro_id then
    new.editado_por := auth.uid();
    new.editado_em := now();
  end if;
  return new;
end;
$$;

create policy "dossies: admin edita qualquer dossiê"
  on public.dossies for update
  to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

create policy "dossie: admin envia anexos em qualquer pasta"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'dossie' and public.eh_admin());

create policy "dossie: admin apaga anexos"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'dossie' and public.eh_admin());
