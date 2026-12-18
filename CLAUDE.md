# NEXIA — instruções do projeto

NEXIA é a plataforma de assessoria em desenvolvimento imobiliário do Ecossistema VS (Victor Silvério). Membros (incorporadores iniciantes e em evolução) preenchem um dossiê, recebem um plano de ação nas 7 etapas, executam com ferramentas, aulas e conexões, e são acompanhados em encontros semanais e quinzenais.

A especificação da primeira entrega está em `docs/SPEC-MVP-1.md`. Leia antes de qualquer tarefa.

## Princípios que não mudam

1. **A IA sugere, Victor aprova, só então o membro vê.** Todo conteúdo gerado por IA (rascunho de plano, sugestão de conexão) nasce com status `rascunho` e fica invisível ao membro até um admin publicar. Toda sugestão e decisão fica registrada na tabela `aprovacoes`.
   - **Exceção: business plan do membro.** É ferramenta do próprio membro: ele monta, aceita as sugestões de texto da IA e baixa sozinho, sem passar pela Mesa. A equipe só acompanha; o admin pode completar na reunião. O documento sai com a marca d'água "Elaborado na plataforma NEXIA · VS Desenvolvimento Imobiliário", que só o admin retira (business plan completo contratado à parte). A identidade visual é a do membro (logo, cores e fonte dele, ou um padrão neutro), nunca a da VS.
   - **Exceção: pesquisa da IA no estudo de mercado.** A análise de mercado da IA chega direto ao membro: ela pesquisa na internet e responde sempre (preço por m², procura, oferta, velocidade, público, produtos alternativos). Onde não acha dado, estima e marca "estimativa da IA" com a confiança; nada fica sem resposta e nada trava o estudo. Ela também faz perguntas para afinar, e o membro responde ou diz "não sei". A leitura do estudo contratado e os concorrentes achados pela IA chegam marcados "a conferir", com a fonte: concorrente da IA só entra no cálculo e estudo contratado só entra na conclusão depois que o membro confere. O estudo de mercado não passa pela Mesa: o próprio membro conclui (e reabre), e ele sai marcado como elaborado pelo membro com apoio da IA, sem validação da VS. Só a conclusão de um estudo concluído alimenta a viabilidade e o business plan.
2. **Números de viabilidade saem do motor de cálculo, nunca da IA.** O motor está em `referencia/prototipo-viabilidade.html` (funções puras `simular`, `matriz27`, `irr`, `mirr`, `npv`). Ao portar, mantenha a lógica idêntica e cubra com testes que comparem resultados com o protótipo.
3. **A plataforma funciona sem a IA.** Se a API da Anthropic falhar ou demorar, nada trava: o membro continua usando tudo, e o admin pode montar o plano à mão. Chamadas de IA rodam em segundo plano, com timeout e nova tentativa.
4. **O membro não edita conteúdo curado.** Ele marca itens como concluídos, anexa evidências e deixa notas. Texto, prazo e ordem do plano só o admin altera.
4b. **Um passo de cada vez.** As ferramentas aparecem para o membro conforme a etapa do empreendimento: estudo de mercado a partir da etapa 1, viabilidade a partir da 3, business plan a partir da 3 **e** depois que o admin liberar naquele empreendimento. Equipe e admin sempre veem. A regra vale no banco (`membro_pode_usar`) e na tela (`src/lib/empreendimentos/ferramentas.ts`).
5. **LGPD e confidencialidade.** Dados de membros e empreendimentos são sigilosos. Toda tabela tem Row Level Security no Supabase. Membro só vê o que é dele ou dos empreendimentos de que participa. Consentimentos são registrados com data. Nunca registrar dados pessoais em logs.
6. **Simples antes de bonito.** Primeiro o ciclo funcionando; cidade 3D, gamificação e marketplace vêm depois.

## Stack

- Next.js (App Router) + TypeScript, interface em português do Brasil.
- Supabase: Postgres, Auth (login por link mágico no e-mail), Storage (anexos e documentos), Row Level Security. Região São Paulo.
- Hospedagem: Vercel. Domínio da plataforma: app.nexiavs.com.br (o domínio principal nexiavs.com.br é o site de divulgação). DNS no Registro.br.
- E-mail transacional: Resend, enviando de app.nexiavs.com.br.
- IA: API da Anthropic, chamada só no servidor.
- Cobrança (fase seguinte): Asaas.

## Identidade visual

Padrão do Ecossistema VS: preto `#0A0A0A`, amarelo `#E7BC21`, claro `#F5F3EE`, cinzas quentes. Fonte Red Hat Display. Cantos retos, 4px em cards. Tom: sócio experiente, direto, sem economês.

## Como trabalhar

- Entregas pequenas, uma funcionalidade por vez, na ordem dos marcos da especificação.
- Migrações do banco em `supabase/migrations`, sempre com as políticas de RLS junto.
- Segredos só em variáveis de ambiente (`.env.local`, nunca no repositório). Mantenha `.env.example` atualizado.
- Testes para regras de permissão, cálculo e mudança de status.
- Antes de concluir uma tarefa, rode lint, testes e build.
- Em caso de dúvida sobre regra de negócio, pergunte em vez de supor.

## Glossário

- **Dossiê:** ficha de onboarding do membro.
- **Mesa do Victor:** fila de tudo que espera aprovação do admin.
- **Board NEXIA:** encontro quinzenal de acompanhamento dos planos.
- **Live NEXIA:** encontro semanal (quarta, 18h) de casos e aulas.
- **Conselho da Cúpula:** encontro fechado de quem está na Cúpula (fase posterior).
- **Empreendimento:** projeto imobiliário; um membro pode ter vários, e um empreendimento pode ter vários membros.
