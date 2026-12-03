-- Lembretes por e-mail (marco 7).
--
--   * salas_encontro ganha dia da semana, hora e frequência, para calcular a próxima data e avisar
--     os membros 1 dia e 1 hora antes. Quinzenal precisa de uma data de referência (um dia em que houve encontro).
--   * notificacoes ganha `chave`: cada aviso (ex.: "live:2026-12-09T21:00Z:1h") vai uma vez só por pessoa,
--     mesmo se a rotina rodar duas vezes.

alter table public.salas_encontro
  add column dia_semana    smallint check (dia_semana between 0 and 6),
  add column hora          time,
  add column a_cada_semanas smallint not null default 1 check (a_cada_semanas in (1, 2)),
  add column referencia    date,
  add column lembretes     boolean not null default true;

comment on column public.salas_encontro.dia_semana is '0 = domingo ... 6 = sábado (horário de Brasília).';
comment on column public.salas_encontro.referencia is 'Para encontro quinzenal: uma data em que houve (ou haverá) o encontro.';

update public.salas_encontro set dia_semana = 3, hora = '18:00' where tipo = 'live';
update public.salas_encontro set dia_semana = 1, hora = '15:00', a_cada_semanas = 2 where tipo = 'board';
update public.salas_encontro set dia_semana = 4, hora = '17:00' where tipo = 'conselho';

grant update (dia_semana, hora, a_cada_semanas, referencia, lembretes) on public.salas_encontro to authenticated;

alter table public.notificacoes add column chave text check (length(chave) <= 200);
create unique index notificacoes_chave_unica on public.notificacoes (destinatario_id, chave) where chave is not null;
grant select, insert, update on public.notificacoes to service_role;
