-- Logomarca do parceiro no Hub (pedido do Victor).
--
--   * O parceiro envia a própria logomarca (PNG, JPG ou WEBP, até 2 MB) no "Meu perfil no Hub".
--   * Fica no bucket privado "parceiros-logo", na pasta do parceiro. Membros veem só a logo de quem está
--     visível no Hub (e só a logo em uso); equipe/admin veem todas.
--   * A equipe/admin também pode trocar ou tirar a logo (curadoria).

alter table public.parceiros
  add column logo text check (length(logo) <= 300);

comment on column public.parceiros.logo is 'Caminho da logomarca no bucket "parceiros-logo" (pasta = perfil do parceiro).';

grant insert (logo), update (logo) on public.parceiros to authenticated;

/** A logo precisa estar na pasta do próprio parceiro. */
create function public.parceiros_logo_na_pasta()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.logo is not null and not starts_with(new.logo, new.perfil_id::text || '/') then
    raise exception 'logo fora da pasta do parceiro' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.parceiros_logo_na_pasta() from public, anon, authenticated;

create trigger parceiros_logo_na_pasta
  before insert or update of logo on public.parceiros
  for each row execute function public.parceiros_logo_na_pasta();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('parceiros-logo', 'parceiros-logo', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "parceiros-logo: o parceiro envia na própria pasta; equipe/admin em qualquer uma"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'parceiros-logo'
    and (((storage.foldername(name))[1] = auth.uid()::text and public.eh_parceiro()) or public.eh_equipe_ou_admin())
  );

create policy "parceiros-logo: o parceiro apaga da própria pasta; equipe/admin de qualquer uma"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'parceiros-logo'
    and (((storage.foldername(name))[1] = auth.uid()::text and public.eh_parceiro()) or public.eh_equipe_ou_admin())
  );

create policy "parceiros-logo: o próprio, equipe/admin, ou a logo em uso de parceiro visível no Hub"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'parceiros-logo'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.eh_equipe_ou_admin()
      or exists (select 1 from public.parceiros x where x.logo = name and x.visivel)
    )
  );
