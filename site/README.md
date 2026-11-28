# Site de divulgação da NEXIA (nexiavs.com.br)

HTML estático, sem build. Publicado como um projeto separado na Vercel, com *Root Directory* = `site`
e *Application Preset* = **Other**.

- `index.html`: página principal.
- `live/index.html`: confirmação da live, com o botão do grupo do WhatsApp.
- `vercel.json`: `/assinar` e `/entrar` redirecionam para a plataforma (`app.nexiavs.com.br`).
  A escolha do link de pagamento do dia acontece na plataforma (`src/lib/assinatura/agenda.ts`).

Origem: canvas de design "NEXIA — Site" no Claude. Ao mudar o design lá, peça para atualizar estes arquivos.
