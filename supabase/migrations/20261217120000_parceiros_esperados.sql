-- Parceiros esperados: e-mails que a equipe anota antes do pagamento.
--
--   * O link da turma fundadora serve a membros e parceiros. Conta nova criada por ele entra como membro,
--     a menos que o e-mail esteja nesta lista: aí já nasce como parceiro.
--   * Anotar o e-mail não cria conta nem manda convite: a pessoa só entra depois de pagar.
--   * Só equipe/admin leem e escrevem. O servidor marca quando o e-mail foi usado.

create table public.parceiros_esperados (
  email      text primary key check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  nome       text check (length(nome) <= 120),
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em  timestamptz not null default now(),
  usado_em   timestamptz,
  perfil_id  uuid references public.perfis (id) on delete set null
);

comment on table public.parceiros_esperados is 'E-mails de parceiros que vão pagar o link da turma fundadora: a conta nova já nasce como parceiro.';

alter table public.parceiros_esperados enable row level security;
revoke all on public.parceiros_esperados from anon, authenticated;
grant select, delete on public.parceiros_esperados to authenticated;
grant insert (email, nome) on public.parceiros_esperados to authenticated;
grant select, insert, update, delete on public.parceiros_esperados to service_role;

create policy "parceiros esperados: equipe/admin leem"
  on public.parceiros_esperados for select to authenticated
  using (public.eh_equipe_ou_admin());

create policy "parceiros esperados: equipe/admin anotam"
  on public.parceiros_esperados for insert to authenticated
  with check (public.eh_equipe_ou_admin());

create policy "parceiros esperados: equipe/admin apagam os ainda não usados"
  on public.parceiros_esperados for delete to authenticated
  using (public.eh_equipe_ou_admin() and usado_em is null);
