function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function moldura(titulo: string, corpo: string, botao: { texto: string; url: string }, rodape: string): string {
  return `<div style="background:#F5F3EE;padding:32px 16px;font-family:'Red Hat Display',Arial,sans-serif;color:#0A0A0A">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-top:4px solid #E7BC21;border-radius:4px;padding:32px 24px">
    <p style="margin:0 0 24px;font-weight:800;font-size:20px;letter-spacing:3px">NEXIA</p>
    <h1 style="margin:0 0 12px;font-size:22px">${titulo}</h1>
    ${corpo}
    <p style="margin:24px 0">
      <a href="${botao.url}" style="display:inline-block;background:#E7BC21;color:#0A0A0A;font-weight:700;text-decoration:none;padding:14px 24px">${botao.texto}</a>
    </p>
    <p style="margin:0;color:#5C5852;font-size:14px;line-height:1.5">${rodape}</p>
  </div>
  <p style="max-width:480px;margin:16px auto 0;color:#A29D93;font-size:12px;text-align:center">NEXIA · Ecossistema VS</p>
</div>`;
}

export function emailConvite(nome: string, urlEntrar: string): { assunto: string; html: string } {
  const primeiroNome = escapar(nome.trim().split(/\s+/)[0] ?? "");
  return {
    assunto: "Seu acesso à NEXIA está pronto",
    html: moldura(
      primeiroNome ? `${primeiroNome}, bem-vindo à NEXIA` : "Bem-vindo à NEXIA",
      `<p style="margin:0 0 12px;line-height:1.5">Seu acesso à plataforma está liberado. O primeiro passo é preencher o seu dossiê: é a partir dele que montamos o seu plano de ação.</p>
       <p style="margin:0;line-height:1.5">Para entrar, use este mesmo e-mail. Não tem senha: a cada acesso enviamos um link.</p>`,
      { texto: "Entrar na NEXIA", url: urlEntrar },
      "Dúvidas? Fale com a equipe NEXIA pelo WhatsApp.",
    ),
  };
}

export function emailPagamentoConfirmado(nome: string, urlEntrar: string): { assunto: string; html: string } {
  const primeiroNome = escapar(nome.trim().split(/\s+/)[0] ?? "");
  return {
    assunto: "Pagamento confirmado: seu acesso à NEXIA está pronto",
    html: moldura(
      primeiroNome ? `${primeiroNome}, bem-vindo à NEXIA` : "Bem-vindo à NEXIA",
      `<p style="margin:0 0 12px;line-height:1.5">Recebemos o seu pagamento e o seu acesso à plataforma está liberado.</p>
       <p style="margin:0 0 12px;line-height:1.5">O primeiro passo é preencher o seu dossiê: é a partir dele que montamos o seu plano de ação na reunião com o Victor.</p>
       <p style="margin:0;line-height:1.5">Para entrar, use este mesmo e-mail. Não tem senha: a cada acesso enviamos um link.</p>`,
      { texto: "Entrar na NEXIA", url: urlEntrar },
      "Dúvidas? Fale com a equipe NEXIA pelo WhatsApp.",
    ),
  };
}

export function emailCodigoAceite(codigo: string): { assunto: string; html: string } {
  return {
    assunto: `Código para aceitar o Termo da NEXIA: ${codigo}`,
    html: `<div style="background:#F5F3EE;padding:32px 16px;font-family:'Red Hat Display',Arial,sans-serif;color:#0A0A0A">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-top:4px solid #E7BC21;border-radius:4px;padding:32px 24px">
    <p style="margin:0 0 24px;font-weight:800;font-size:20px;letter-spacing:3px">NEXIA</p>
    <h1 style="margin:0 0 12px;font-size:22px">Seu código de confirmação</h1>
    <p style="margin:0 0 16px;line-height:1.5">Digite este código na plataforma para concluir o aceite do Termo de Adesão:</p>
    <p style="margin:0 0 16px;font-size:36px;font-weight:800;letter-spacing:8px">${escapar(codigo)}</p>
    <p style="margin:0;color:#5C5852;font-size:14px;line-height:1.5">O código vale por 15 minutos. Se você não pediu, ignore este e-mail.</p>
  </div>
</div>`,
  };
}

export function emailCopiaTermo(nome: string, termoHtml: string): { assunto: string; html: string } {
  const primeiroNome = escapar(nome.trim().split(/\s+/)[0] ?? "");
  return {
    assunto: "Sua cópia do Termo de Adesão da NEXIA",
    html: `<div style="background:#F5F3EE;padding:32px 16px;font-family:'Red Hat Display',Arial,sans-serif;color:#0A0A0A">
  <div style="max-width:680px;margin:0 auto;background:#FFFFFF;border-top:4px solid #E7BC21;border-radius:4px;padding:32px 24px;line-height:1.55;font-size:15px">
    <p style="margin:0 0 24px;font-weight:800;font-size:20px;letter-spacing:3px">NEXIA</p>
    <p style="margin:0 0 24px">${primeiroNome ? `${primeiroNome}, ` : ""}obrigado pela adesão. Abaixo está a cópia do Termo que você aceitou, com o registro do aceite. Ele também fica disponível na plataforma.</p>
    ${termoHtml}
  </div>
</div>`,
  };
}

export function emailPlanejamentoPublicado(nome: string, url: string, versao: number): { assunto: string; html: string } {
  const primeiroNome = escapar(nome.trim().split(/\s+/)[0] ?? "");
  const revisao = versao > 1;
  return {
    assunto: revisao ? "Seu planejamento estratégico foi atualizado" : "Seu planejamento estratégico está pronto",
    html: moldura(
      revisao ? "Planejamento atualizado" : primeiroNome ? `${primeiroNome}, seu planejamento está pronto` : "Seu planejamento está pronto",
      `<p style="margin:0;line-height:1.5">${
        revisao
          ? `O Victor publicou a versão ${versao} do seu planejamento estratégico.`
          : "O Victor publicou o seu planejamento estratégico: diagnóstico, meta, trajetória de crescimento e o plano de ação dos próximos meses."
      }</p>`,
      { texto: "Ver o planejamento", url },
      "Dúvidas? Leve para o próximo encontro ou fale com a equipe NEXIA.",
    ),
  };
}
