# Site de divulgação da NEXIA (nexiavs.com.br)

HTML estático, sem build. Publicado como um projeto separado na Vercel, com *Root Directory* = `site`
e *Application Preset* = **Other**.

- `index.html`: página principal.
- `live/index.html`: confirmação da live, com o botão do grupo do WhatsApp.
- Formulário de inscrição da live (fim de `index.html`): envia para `https://www.ecossistemavs.com.br/nexia/inscricao.php`
  na HostGator, que grava em `nexia/dados/inscritos.csv` (pasta bloqueada), avisa contato@ecossistemavs.com.br
  e redireciona para `/live`. O link do grupo usado pelo PHP fica em `nexia/grupo.php`.
- Troca automática depois da live: em 9/12/2026, 20h30 (Brasília), a página esconde o convite e o formulário
  (classe `fase-live`) e mostra a oferta (classe `fase-venda`, seção `#oferta`), com o preço do dia e botão para `/assinar`.
  A tabela de preços no fim de `index.html` repete a agenda de `src/lib/assinatura/agenda.ts`: ao mudar uma, mude a outra.
  Prévia: `?previa=venda`, `?previa=live` ou `?previa=2026-12-11T10:00:00-03:00`.
- `vercel.json`: `/assinar` e `/entrar` redirecionam para a plataforma (`app.nexiavs.com.br`).
  A escolha do link de pagamento do dia acontece na plataforma (`src/lib/assinatura/agenda.ts`).

Origem: canvas de design "NEXIA — Site" no Claude. Ao mudar o design lá, peça para atualizar estes arquivos.
