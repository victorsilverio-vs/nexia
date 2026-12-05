# NEXIA

Plataforma de assessoria em desenvolvimento imobiliário do Ecossistema VS.
Regras do projeto em [`CLAUDE.md`](CLAUDE.md); escopo da primeira entrega em [`docs/SPEC-MVP-1.md`](docs/SPEC-MVP-1.md).

## O que já existe

**Marco 1:** login sem senha por link mágico (só entra quem foi cadastrado), perfis e papéis (`admin`, `equipe`, `membro`) com RLS, layout na identidade VS pensado primeiro para o celular.

**Marco 2:**
- A equipe cadastra membros (nome, e-mail, WhatsApp, plano) e o convite sai por e-mail. Sem e-mail configurado, a tela mostra o link para mandar pelo WhatsApp.
- Dossiê completo: 7 etapas, uma por tela, barra de progresso, salvamento automático, perguntas que aparecem conforme as respostas, vários empreendimentos com fotos e documentos.
- As perguntas ficam em `src/lib/dossie/perguntas.ts`. Para mudar o questionário, edite só essa lista.
- Envio exige o aceite de LGPD e trava o dossiê. Admin e equipe podem devolver para correção.
- Depois do envio, o membro vê o link de agendamento da reunião com o Victor (Calendly, em `src/lib/site.ts`; a variável `LINK_AGENDAMENTO` substitui).
- A equipe vê a lista de membros com a situação do dossiê, abre cada um, baixa os anexos, edita o cadastro e reenvia o convite. Só o admin muda papéis (por exemplo, promover alguém a equipe).
- Consentimentos guardados como histórico com data; registro de e-mails enviados sem dados pessoais.
- Página `/privacidade` com um **rascunho** de política, que precisa de revisão jurídica.

## Marco 3: empreendimentos e Mesa do Victor

- Ao enviar o dossiê, cada empreendimento informado vira um empreendimento na plataforma, com o membro como titular
  (sem nenhum informado, nasce "Primeiro de <nome>"). Reenviar não duplica.
- Um empreendimento pode ter vários membros (titular, sócio, parceiro de projeto, com percentual). Só a equipe edita dados e participantes.
- O membro pede inclusão de sócio ou correção de dados pela página do empreendimento; o pedido vira pendência na Mesa
  e ele acompanha a resposta ali.
- **Mesa do Victor** (`/mesa`, só admin): dossiês enviados e solicitações, com abas Comigo, Delegadas e Concluídas.
  Cada pendência pode ser resolvida, recusada (com resposta ao membro) ou **delegada** a alguém da equipe.
- A equipe vê em **Pendências** só o que foi delegado a ela e resolve. Só o admin delega. Quem resolveu fica registrado.

## Planejamento estratégico (um por membro)

- Ao enviar o dossiê, nasce o rascunho do planejamento. Com `ANTHROPIC_API_KEY` configurada, a IA escreve o texto em segundo plano
  (diagnóstico, missão, visão, posicionamento, terrenos, SWOT, plano de ação nas 7 etapas, KPIs, monitoramento). Sem a chave, ou se a IA falhar,
  o Victor monta à mão: nada trava.
- **Os números não vêm da IA.** A meta de patrimônio (custo de vida ideal ÷ rendimento mensal) e a trajetória de crescimento saem das
  premissas que o Victor ajusta no editor (`src/lib/planejamento/trajetoria.ts`, testado com a tabela do plano do Dalmo).
- **Mesa → Planejamentos** (só admin): editor com prévia, "Gerar de novo com a IA", publicar. Cada publicação vira uma versão imutável;
  o membro só vê a versão publicada (menu **Planejamento**), recebe e-mail e pode baixar o PDF (Imprimir → Salvar como PDF).
- **Como a IA aprende:** *Orientações para a IA* (regras do Victor, valem para os próximos rascunhos) e planejamentos publicados marcados
  como referência. Cada sugestão da IA e a versão que o Victor publicou ficam em `aprovacoes`, para calibrar.
- Para o dossiê não vão para a IA: CNPJ e anexos. Manual fixo da IA em `src/lib/planejamento/diretrizes.ts`.
- **Reunião de onboarding:** no planejamento do membro, "Editar dossiê com o membro" abre o mesmo formulário para o admin
  editar junto com ele, mesmo depois de enviado (salva sozinho; fica registrado em `dossies.editado_por`). Empreendimento novo
  vira empreendimento na hora. Depois, "Ir para o planejamento" → "Gerar de novo com a IA".
- Assinatura no PDF: coloque a imagem em `public/assinatura-victor.png` (sem ela, sai uma linha para assinar).

## Termo de Adesão (aceite eletrônico)

- Na primeira entrada, o membro confere os dados (CPF/CNPJ vem do pagamento no Asaas), lê o termo já preenchido,
  faz as escolhas da cláusula 8.3 e confirma com um código de 6 dígitos enviado ao e-mail. Antes disso, o dossiê não abre.
- Fica gravado em `aceites_termo`: texto exato aceito, hash SHA-256, versão, data, e-mail, IP e navegador. Ninguém altera nem apaga.
  O membro recebe a cópia por e-mail; a equipe vê na ficha ("Ver o termo aceito").
- A condição especial da cláusula 3.2 (ex.: fundadores) é definida pela equipe na ficha, antes do aceite. Lançamento entra sozinho.
- Texto em `src/lib/termos/modelo-adesao-membro.ts`. **Ao trocar o texto, mude a versão** em `src/lib/termos/termo.ts`:
  todos os membros passam a aceitar a nova versão na próxima entrada.

## Pagamentos (Asaas)

- `/assinar` (e `nexiavs.com.br/assinar`) manda para o grupo do WhatsApp até 9/12 20h29; depois mostra a página de oferta com a condição do dia, o prazo e o botão para o link de desconto
  do dia até 13/12 e, depois, para a assinatura mensal. Agenda e links em `src/lib/assinatura/agenda.ts`.
- O Asaas avisa os pagamentos em `/api/asaas/webhook`. Pagamento confirmado de um dos links da NEXIA cria a conta
  do membro (plano NEXIA), manda o e-mail de acesso e registra a assinatura. Pagamentos de outros produtos são
  ignorados. A equipe acompanha em **Assinaturas**, inclusive avisos que precisam de atenção.
- Configuração no Asaas: *Integrações → Webhooks*, URL `https://app.nexiavs.com.br/api/asaas/webhook`,
  API v3, token igual a `ASAAS_WEBHOOK_TOKEN`, eventos `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED` e `PAYMENT_OVERDUE` (atraso: com mais de 5 dias, o acesso é suspenso até o pagamento).
- Turma fundadora: link próprio no Asaas (70% nos 3 meses, R$ 447,30 em até 3x), em `LINK_FUNDADOR` (src/lib/asaas/webhook.ts). Enviado só aos fundadores; funciona como o lançamento. Serve a membros e parceiros: quem já tem conta de parceiro continua parceiro; conta nova entra como membro e o admin muda o papel na ficha.
- Lançamento: pagamento único de 3 meses. No fim, o membro precisa assinar a mensal (aviso automático: próxima fase).

## Rodar na sua máquina

Pré-requisitos: Node 22 e Docker (para o Supabase local).

```bash
npm install
npx supabase start          # sobe o Supabase local e aplica as migrações
cp .env.example .env.local  # preencha com a URL e a PUBLISHABLE_KEY que o comando acima mostrou
npm run dev
```

E-mails do ambiente local (links mágicos) aparecem no Mailpit: http://127.0.0.1:54324.
Para criar um usuário local: `npx supabase status` mostra a URL do painel, ou use a API admin com a chave secreta local.

## Verificação

```bash
npm run verificar   # lint + tipos + testes + build
```

Os testes de banco (`tests/db`) rodam as migrações num Postgres em memória (PGlite) e conferem as políticas de RLS como cada papel.

## Colocar em produção (passo a passo)

### 1. Supabase (projeto `nexia`, região São Paulo)

1. **Aplicar as migrações**, uma de cada vez e em ordem, colando o conteúdo de cada arquivo de `supabase/migrations/` no SQL Editor do painel e clicando em Run.
   Cada arquivo roda uma vez só. Já aplicadas: `20261126120000_perfis_e_papeis.sql`, `20261127120000_dossie_e_cadastro.sql`.
2. **Authentication → Sign In / Providers:** desligar *Allow new users to sign up*. Manter *Email* ligado.
3. **Authentication → URL Configuration:**
   - *Site URL*: o endereço de produção (ex.: `https://nexia.ecossistemavs.com.br`, ou o `*.vercel.app` enquanto o domínio não estiver pronto).
   - *Redirect URLs*: o mesmo endereço com `/**` no fim, e `http://localhost:3000/**`.
4. **Authentication → Users → Add user:** criar `contato@ecossistemavs.com.br`. Ele vira admin sozinho.
5. **E-mail próprio (obrigatório antes dos membros):** configurar o Resend em *Authentication → Emails → Set up SMTP*,
   com o domínio `ecossistemavs.com.br` verificado. Sem isso o Supabase envia poucos e-mails por hora
   e não deixa editar os modelos.
6. **Depois do SMTP, Authentication → Emails → Magic link or OTP:** assunto `Seu link de acesso à NEXIA`
   e corpo (aba *Source*) copiado de [`supabase/templates/link-magico.html`](supabase/templates/link-magico.html).
   Até isso ser feito, o e-mail chega em inglês e o link só funciona no mesmo navegador em que foi pedido.
   Com o modelo, funciona em qualquer aparelho.

### 2. Vercel

1. Importar o repositório `victorsilverio-vs/nexia`. O *Application Preset* deve aparecer como **Next.js**.
2. Em *Environment Variables*, cadastrar:
   - `NEXT_PUBLIC_SUPABASE_URL`: Supabase → Project Settings → API → Project URL.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase → Project Settings → API Keys → *Publishable key* (`sb_publishable_...`).
   - `SUPABASE_SECRET_KEY`: Supabase → Project Settings → API Keys → *Secret keys* (`sb_secret_...`). Marque como *Sensitive*.
   - `RESEND_API_KEY` e `EMAIL_REMETENTE`: quando o domínio estiver verificado no Resend.
   - `NEXT_PUBLIC_SITE_URL` (opcional): o endereço de produção.
3. Deploy. Produção sai do branch `main`.

### 3. Antes de abrir para os membros fundadores

- [ ] Supabase no plano Pro (sem pausa por inatividade, com backup diário).
- [ ] Vercel no plano Pro (o Hobby não permite uso comercial).
- [ ] SMTP do Resend configurado no Supabase.
- [ ] Modelo do link mágico em português colado no Supabase (passo 6 acima).
- [ ] Domínio `app.nexiavs.com.br` apontado para a Vercel e cadastrado no Supabase (Site URL e Redirect URLs).
- [ ] Política de privacidade (`/privacidade`) revisada por advogado.
- [ ] Endereço das prévias da Vercel nas Redirect URLs do Supabase, para o login funcionar nelas.

## Estrutura

```
src/
  app/
    entrar/            tela de login e envio do link mágico
    auth/confirmar/    destino do link mágico
    sair/              encerrar sessão (POST)
    (area)/            telas logadas: início, equipe, mesa
  lib/
    auth/papeis.ts     regras de acesso por papel (puras, testadas)
    auth/sessao.ts     usuário logado + perfil
    supabase/          clientes do Supabase e renovação de sessão
  proxy.ts             manda para /entrar quem não está logado
supabase/
  migrations/          banco, sempre com RLS junto
  templates/           modelos de e-mail
tests/                 testes de permissão e de RLS
```
