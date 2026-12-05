-- Virada do lançamento: fim dos 3 meses pagos de uma vez → assinatura mensal no Asaas.
--
--   * 10 dias antes de `vence_em`, a rotina diária cria no Asaas a assinatura mensal (R$ 497) do mesmo cliente,
--     com a forma de pagamento escolhida pela pessoa a cada cobrança. Membros e parceiros: vencimento todo dia 15,
--     o 1º no primeiro dia 15 a partir do fim dos 3 meses (Termo de Adesão 3.3; Termo de Parceria 6.7).
--   * As cobranças mensais chegam pelo mesmo cliente do Asaas: o webhook já registra pagamento e atraso.
--   * Só o servidor escreve (as assinaturas já não têm escrita pela API).

alter table public.assinaturas
  add column asaas_assinatura_id text check (length(asaas_assinatura_id) <= 100),
  add column mensal_desde        date,
  add column virada_tentada_em   timestamptz,
  add column virada_erro         text check (length(virada_erro) <= 300);

create unique index assinaturas_asaas_assinatura_unica on public.assinaturas (asaas_assinatura_id) where asaas_assinatura_id is not null;

comment on column public.assinaturas.asaas_assinatura_id is 'Assinatura mensal criada no Asaas na virada do lançamento (ou cadastrada pela equipe).';
comment on column public.assinaturas.mensal_desde is '1º vencimento da mensalidade depois do lançamento.';
comment on column public.assinaturas.virada_erro is 'Último erro ao criar a assinatura mensal no Asaas (sem dados pessoais). A rotina tenta de novo.';
