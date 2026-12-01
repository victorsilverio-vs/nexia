-- Pagamentos pelo Asaas: registro de avisos (webhook) e assinaturas dos membros.
--
-- Fluxo: o Asaas avisa um pagamento confirmado → o servidor registra o aviso em
-- pagamentos_eventos (uma vez só por evento) → no primeiro pagamento de um cliente,
-- cria a conta do membro e a assinatura; nos seguintes, só atualiza a assinatura.
--
-- Só o servidor (chave secreta) escreve. Equipe e admin leem. Membro não vê nada daqui.

create type public.ciclo_assinatura as enum ('lancamento_3m', 'mensal');
create type public.status_assinatura as enum ('ativa', 'atrasada', 'cancelada');

create table public.assinaturas (
  id                   bigint generated always as identity primary key,
  membro_id            uuid not null references public.perfis (id) on delete cascade,
  asaas_cliente_id     text not null unique,
  ciclo                public.ciclo_assinatura not null,
  origem               text not null,           -- faixa do link (ex.: "Lançamento 50%")
  valor_total          numeric(12, 2),
  parcelas             integer,
  iniciada_em          timestamptz not null default now(),
  vence_em             timestamptz,             -- fim dos 3 meses do lançamento; nulo na mensal
  ultimo_pagamento_em  timestamptz,
  status               public.status_assinatura not null default 'ativa',
  criado_em            timestamptz not null default now()
);

create index assinaturas_membro_idx on public.assinaturas (membro_id);
create index assinaturas_vence_idx on public.assinaturas (vence_em) where status = 'ativa';

comment on table public.assinaturas is 'Assinatura de cada membro (um cliente Asaas = uma assinatura).';

create table public.pagamentos_eventos (
  id                 bigint generated always as identity primary key,
  evento_id          text not null unique,      -- id do evento no Asaas: garante processar uma vez só
  tipo               text not null,             -- ex.: PAYMENT_CONFIRMED, PAYMENT_RECEIVED
  pagamento_id       text,
  cliente_id         text,
  link_pagamento     text,
  valor              numeric(12, 2),
  parcelamento_id    text,
  membro_id          uuid references public.perfis (id) on delete set null,
  resultado          text,                      -- o que a plataforma fez (membro criado, parcela registrada...)
  erro               text,                      -- preenchido se algo falhou; a equipe resolve à mão
  recebido_em        timestamptz not null default now(),
  processado_em      timestamptz
);

create index pagamentos_eventos_cliente_idx on public.pagamentos_eventos (cliente_id);
create index pagamentos_eventos_erro_idx on public.pagamentos_eventos (recebido_em desc) where erro is not null;

comment on table public.pagamentos_eventos is 'Avisos de pagamento recebidos do Asaas, sem dados de cartão.';

alter table public.assinaturas enable row level security;
alter table public.pagamentos_eventos enable row level security;

revoke all on public.assinaturas from anon, authenticated;
revoke all on public.pagamentos_eventos from anon, authenticated;
grant select on public.assinaturas to authenticated;
grant select on public.pagamentos_eventos to authenticated;

grant select, insert, update, delete on public.assinaturas to service_role;
grant select, insert, update, delete on public.pagamentos_eventos to service_role;

create policy "assinaturas: equipe/admin leem"
  on public.assinaturas for select
  to authenticated
  using (public.eh_equipe_ou_admin());

create policy "pagamentos_eventos: equipe/admin leem"
  on public.pagamentos_eventos for select
  to authenticated
  using (public.eh_equipe_ou_admin());
