-- Novos passos do andamento de um negócio (CRM compartilhado entre prestador, quem indicou e a equipe).
-- Em arquivo próprio: valor novo de enum não pode ser usado na mesma transação em que é criado.
-- "Em negociação" continua existindo para os registros antigos, mas não é mais oferecido nas telas.

alter type public.status_negocio add value if not exists 'reuniao_marcada' before 'em_negociacao';
alter type public.status_negocio add value if not exists 'proposta_enviada' before 'em_negociacao';
