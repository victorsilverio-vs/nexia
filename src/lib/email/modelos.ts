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

export function emailConvite(
  nome: string,
  urlEntrar: string,
  perfil: "membro" | "parceiro" = "membro",
): { assunto: string; html: string } {
  const primeiroNome = escapar(nome.trim().split(/\s+/)[0] ?? "");
  const parceiro = perfil === "parceiro";
  const casa = parceiro ? "ao Hub de Parceiros NEXIA" : "à NEXIA";
  return {
    assunto: parceiro ? "Seu acesso ao Hub de Parceiros NEXIA está pronto" : "Seu acesso à NEXIA está pronto",
    html: moldura(
      primeiroNome ? `${primeiroNome}, bem-vindo ${casa}` : `Bem-vindo ${casa}`,
      `<p style="margin:0 0 12px;line-height:1.5">${
        parceiro
          ? "Seu acesso à plataforma está liberado. O primeiro passo é aceitar o Termo de Parceria e preencher o seu perfil: é ele que os membros veem no Hub."
          : "Seu acesso à plataforma está liberado. O primeiro passo é preencher o seu dossiê: é a partir dele que montamos o seu plano de ação."
      }</p>
       <p style="margin:0;line-height:1.5">Para entrar, use este mesmo e-mail. Não tem senha: a cada acesso enviamos um link.</p>`,
      { texto: "Entrar na NEXIA", url: urlEntrar },
      "Dúvidas? Fale com a equipe NEXIA pelo WhatsApp.",
    ),
  };
}

export function emailPagamentoConfirmado(
  nome: string,
  urlEntrar: string,
  perfil: "membro" | "parceiro" = "membro",
  fundador = false,
): { assunto: string; html: string } {
  const primeiroNome = escapar(nome.trim().split(/\s+/)[0] ?? "");
  const parceiro = perfil === "parceiro";
  return {
    assunto: parceiro
      ? "Pagamento confirmado: seu acesso ao Hub de Parceiros NEXIA está pronto"
      : "Pagamento confirmado: seu acesso à NEXIA está pronto",
    html: moldura(
      primeiroNome
        ? `${primeiroNome}, bem-vindo ${parceiro ? "ao Hub de Parceiros" : "à NEXIA"}`
        : `Bem-vindo ${parceiro ? "ao Hub de Parceiros" : "à NEXIA"}`,
      `<p style="margin:0 0 12px;line-height:1.5">Recebemos o seu pagamento e o seu acesso à plataforma está liberado.${
        fundador ? " <strong>Você faz parte da turma fundadora da NEXIA.</strong>" : ""
      }</p>
       <p style="margin:0 0 12px;line-height:1.5">${
         parceiro
           ? "O primeiro passo é aceitar o Termo de Parceria e preencher o seu perfil: é ele que os membros veem no Hub."
           : "O primeiro passo é preencher o seu dossiê: é a partir dele que sai o seu plano de ação, revisado e aprovado pelo Victor."
       }</p>
       <p style="margin:0;line-height:1.5">Para entrar, use este mesmo e-mail. Não tem senha: a cada acesso enviamos um link.</p>`,
      { texto: "Entrar na NEXIA", url: urlEntrar },
      "Dúvidas? Fale com a equipe NEXIA pelo WhatsApp.",
    ),
  };
}

export function emailCodigoAceite(codigo: string, documento: "termo" | "acordo" = "termo"): { assunto: string; html: string } {
  const oQue = documento === "acordo" ? "do acordo comercial" : "do termo";
  return {
    assunto: `Código para aceitar ${documento === "acordo" ? "o acordo comercial" : "o Termo"} da NEXIA: ${codigo}`,
    html: `<div style="background:#F5F3EE;padding:32px 16px;font-family:'Red Hat Display',Arial,sans-serif;color:#0A0A0A">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-top:4px solid #E7BC21;border-radius:4px;padding:32px 24px">
    <p style="margin:0 0 24px;font-weight:800;font-size:20px;letter-spacing:3px">NEXIA</p>
    <h1 style="margin:0 0 12px;font-size:22px">Seu código de confirmação</h1>
    <p style="margin:0 0 16px;line-height:1.5">Digite este código na plataforma para concluir o aceite ${oQue}:</p>
    <p style="margin:0 0 16px;font-size:36px;font-weight:800;letter-spacing:8px">${escapar(codigo)}</p>
    <p style="margin:0;color:#5C5852;font-size:14px;line-height:1.5">O código vale por 15 minutos. Se você não pediu, ignore este e-mail.</p>
  </div>
</div>`,
  };
}

export function emailCopiaTermo(nome: string, termoHtml: string, titulo = "Termo de Adesão"): { assunto: string; html: string } {
  const primeiroNome = escapar(nome.trim().split(/\s+/)[0] ?? "");
  return {
    assunto: `Sua cópia do ${titulo} da NEXIA`,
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
      revisao
        ? "Planejamento atualizado"
        : primeiroNome
          ? `${primeiroNome}, seu planejamento está pronto`
          : "Seu planejamento está pronto",
      `<p style="margin:0;line-height:1.5">${
        revisao
          ? `O Victor publicou a versão ${versao} do seu planejamento estratégico.`
          : "O Victor publicou o seu planejamento estratégico: diagnóstico, meta, trajetória de crescimento e o plano de ação da sua etapa atual."
      }</p>`,
      { texto: "Ver o planejamento", url },
      "Dúvidas? Leve para o próximo encontro ou fale com a equipe NEXIA.",
    ),
  };
}

const primeiro = (nome: string) => escapar(nome.trim().split(/\s+/)[0] ?? "");
const paragrafo = (t: string) => `<p style="margin:0 0 12px;line-height:1.5">${t}</p>`;

export function emailLembreteEncontro(
  nome: string,
  encontro: string,
  quando: string,
  link: string,
  janela: "vespera" | "uma_hora",
): { assunto: string; html: string } {
  const n = primeiro(nome);
  const e = escapar(encontro);
  return {
    assunto: janela === "uma_hora" ? `${encontro} começa em 1 hora` : `Amanhã tem ${encontro}`,
    html: moldura(
      janela === "uma_hora" ? `${e} começa em 1 hora` : `Amanhã tem ${e}`,
      paragrafo(`${n ? `${n}, a` : "A"} ${e} é ${escapar(quando)} (horário de Brasília).`) +
        paragrafo("Traga suas dúvidas e o andamento do seu plano de ação."),
      { texto: "Entrar na sala", url: link },
      "O link também está na página inicial da NEXIA.",
    ),
  };
}

export function emailDossieIncompleto(nome: string, url: string, vez: number): { assunto: string; html: string } {
  const n = primeiro(nome);
  return {
    assunto: vez >= 3 ? "Seu dossiê NEXIA ainda está esperando por você" : "Falta pouco para começar: complete seu dossiê",
    html: moldura(
      n ? `${n}, seu dossiê está esperando` : "Seu dossiê está esperando",
      paragrafo(
        "É pelo dossiê que o Victor monta o seu planejamento estratégico na reunião inicial. Suas respostas ficam salvas: continue de onde parou.",
      ) + paragrafo("Leva uns 30 minutos e dá para fazer aos poucos."),
      { texto: "Continuar o dossiê", url },
      "Travou em alguma pergunta? Fale com a equipe NEXIA pelo WhatsApp.",
    ),
  };
}

export function emailDossieEnviadoAdmin(nomeMembro: string, url: string): { assunto: string; html: string } {
  const m = escapar(nomeMembro.trim() || "Um membro");
  return {
    assunto: `Dossiê enviado: ${nomeMembro.trim() || "membro"}`,
    html: moldura(
      "Novo dossiê na Mesa",
      paragrafo(`${m} enviou o dossiê. O rascunho do planejamento está sendo preparado e aparece em Planejamentos.`),
      { texto: "Abrir o planejamento", url },
      "Próximo passo: a reunião inicial com o membro.",
    ),
  };
}

export function emailResumoEquipe(itens: number, url: string): { assunto: string; html: string } {
  return {
    assunto: `${itens} ${itens === 1 ? "item espera" : "itens esperam"} confirmação na NEXIA`,
    html: moldura(
      "Itens para confirmar",
      paragrafo(
        `${itens === 1 ? "Há 1 item concluído" : `Há ${itens} itens concluídos`} pelos membros esperando a conferência da equipe. Confira as evidências e confirme ou devolva com um comentário.`,
      ),
      { texto: "Abrir a fila", url },
      "Resumo diário da NEXIA. Só chega quando há itens na fila.",
    ),
  };
}

export function emailResumoMesa(
  r: { pendencias: number; pauta: number; confirmar: number },
  url: string,
): { assunto: string; html: string } {
  const linhas = [
    r.pendencias ? `<li>${r.pendencias} pendência(s) na Mesa</li>` : "",
    r.pauta ? `<li>${r.pauta} dúvida(s) ou necessidade(s) na pré-pauta do Board</li>` : "",
    r.confirmar ? `<li>${r.confirmar} item(ns) esperando confirmação da equipe</li>` : "",
  ].join("");
  return {
    assunto: "Resumo do dia na NEXIA",
    html: moldura(
      "Resumo do dia",
      `<ul style="margin:0 0 12px;padding-left:20px;line-height:1.6">${linhas}</ul>`,
      { texto: "Abrir a NEXIA", url },
      "Resumo diário da Mesa do Victor. Só chega quando há algo esperando.",
    ),
  };
}

export function emailItemDevolvido(
  nome: string,
  acao: string,
  comentario: string,
  url: string,
): { assunto: string; html: string } {
  const n = primeiro(nome);
  return {
    assunto: "Um item do seu plano voltou para ajuste",
    html: moldura(
      n ? `${n}, um item voltou para ajuste` : "Um item voltou para ajuste",
      paragrafo(`<strong>${escapar(acao)}</strong>`) + paragrafo(`O que ajustar: ${escapar(comentario)}`),
      { texto: "Ver o item", url },
      "Ajustou? Anexe a nova evidência e clique em Concluí de novo.",
    ),
  };
}

export function emailNotaRespondida(nome: string, acao: string, url: string): { assunto: string; html: string } {
  const n = primeiro(nome);
  return {
    assunto: "Sua nota no plano de ação foi respondida",
    html: moldura(
      n ? `${n}, sua nota foi respondida` : "Sua nota foi respondida",
      paragrafo(`O Victor respondeu a sua nota no item <strong>${escapar(acao)}</strong>.`),
      { texto: "Ver a resposta", url },
      "A resposta fica registrada no item do seu plano de ação.",
    ),
  };
}

export function emailAcordoParaAceite(nome: string, url: string, versao: number): { assunto: string; html: string } {
  const primeiroNome = escapar(nome.trim().split(/\s+/)[0] ?? "");
  return {
    assunto: "Seu acordo comercial com a NEXIA está pronto para aceite",
    html: moldura(
      primeiroNome ? `${primeiroNome}, seu acordo comercial está pronto` : "Seu acordo comercial está pronto",
      `<p style="margin:0 0 12px;line-height:1.5">Registramos na plataforma as condições comerciais que combinamos com você (versão ${versao}).</p>
       <p style="margin:0;line-height:1.5">Confira e, se estiver de acordo, aceite com o código que enviaremos ao seu e-mail.</p>`,
      { texto: "Ver o acordo", url },
      "Dúvidas? Fale com a equipe NEXIA pelo WhatsApp.",
    ),
  };
}

export function emailIndicacaoRecebida(
  nome: string,
  cliente: string,
  servico: string,
  url: string,
): { assunto: string; html: string } {
  const n = primeiro(nome);
  return {
    assunto: "Você recebeu uma indicação pela NEXIA",
    html: moldura(
      n ? `${n}, você recebeu uma indicação` : "Você recebeu uma indicação",
      paragrafo(`Cliente: <strong>${escapar(cliente)}</strong>. Serviço: ${escapar(servico)}.`) +
        paragrafo(
          "Os dados de contato estão na plataforma. Atualize cada passo (contato, reunião, proposta, fechamento) e, ao fechar, informe em até 3 dias úteis o valor e a previsão de recebimento.",
        ),
      { texto: "Ver a indicação", url },
      "O registro na plataforma é o que garante a origem do negócio para todos.",
    ),
  };
}

export function emailIndicadoComoCliente(
  nome: string,
  indicador: string,
  servico: string,
  pedeAceite: boolean,
  url: string,
): { assunto: string; html: string } {
  const n = primeiro(nome);
  return {
    assunto: pedeAceite ? "Indicaram você para um parceiro da NEXIA" : "A VS indicou um parceiro para você",
    html: moldura(
      n ? `${n}, indicaram você` : "Indicaram você",
      paragrafo(`${escapar(indicador)} indicou você para: <strong>${escapar(servico)}</strong>.`) +
        paragrafo(
          pedeAceite
            ? "Seu contato só vai para quem vai atender depois que você aceitar. Se preferir não ser contatado agora, é só recusar."
            : "Quem vai atender já recebeu o seu contato e deve falar com você em breve.",
        ),
      { texto: pedeAceite ? "Responder" : "Ver na plataforma", url },
      "Você recebeu este e-mail porque é membro da NEXIA.",
    ),
  };
}

export function emailDecisaoComissao(
  nome: string,
  cliente: string,
  aceita: boolean,
  url: string,
): { assunto: string; html: string } {
  const n = primeiro(nome);
  return {
    assunto: aceita ? "Comissão diferenciada aceita" : "Comissão diferenciada: mantida a da tabela",
    html: moldura(
      n ? `${n}, o Victor analisou o seu pedido` : "O Victor analisou o seu pedido",
      paragrafo(
        aceita
          ? `A comissão diferenciada que você pediu no negócio com <strong>${escapar(cliente)}</strong> foi aceita.`
          : `No negócio com <strong>${escapar(cliente)}</strong>, fica valendo a comissão da sua tabela.`,
      ) +
        paragrafo(
          "O valor atualizado e o comentário estão na plataforma. A comissão é paga em até 3 dias úteis depois que o cliente pagar.",
        ),
      { texto: "Ver o negócio", url },
      "A decisão fica registrada no histórico do negócio.",
    ),
  };
}

export function emailNegocioParado(nome: string, cliente: string, url: string): { assunto: string; html: string } {
  const n = primeiro(nome);
  return {
    assunto: "Atualize o andamento de uma indicação NEXIA",
    html: moldura(
      n ? `${n}, como está essa negociação?` : "Como está essa negociação?",
      paragrafo(`A indicação de <strong>${escapar(cliente)}</strong> está há mais de 15 dias sem atualização na plataforma.`) +
        paragrafo("Leva um minuto: marque se está em contato, em negociação, fechado ou perdido."),
      { texto: "Atualizar o andamento", url },
      "O contrato pede a atualização a cada 15 dias.",
    ),
  };
}

export function emailViradaLancamento(
  nome: string,
  vencimento: string,
  parceiro: boolean,
  url: string,
  valor = 497,
): { assunto: string; html: string } {
  const n = primeiro(nome);
  const reais = valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const desconto = valor < 497 ? " (já com o seu desconto por indicação)" : "";
  const o_que = parceiro ? "a Contribuição de Parceria" : "a assinatura NEXIA";
  return {
    assunto: parceiro ? "Sua condição de parceiro fundador está terminando" : "Sua condição de fundador está terminando",
    html: moldura(
      n ? `${n}, seus 3 meses de fundador estão terminando` : "Seus 3 meses de fundador estão terminando",
      paragrafo(
        `A partir de <strong>${escapar(vencimento)}</strong>, ${o_que} passa a ser mensal: R$ ${reais} por mês${desconto}, como prevê o contrato.`,
      ) +
        paragrafo(
          "A cobrança chega pelo Asaas, por e-mail, alguns dias antes de cada vencimento. Você escolhe na hora: Pix, boleto ou cartão.",
        ),
      { texto: "Abrir a NEXIA", url },
      "Obrigado por estar com a gente desde o começo. Dúvidas? Fale com a equipe NEXIA pelo WhatsApp.",
    ),
  };
}

/** Estudo de mercado aprovado ou devolvido pelo Victor. O parecer vai escapado e encurtado. */
export function emailEstudoMercadoDecidido(
  nome: string,
  estudo: string,
  aprovado: boolean,
  parecer: string,
  url: string,
): { assunto: string; html: string } {
  const p = primeiro(nome);
  const trecho = parecer.trim() ? paragrafo(`Parecer do Victor: “${escapar(parecer.trim().slice(0, 800))}”`) : "";
  return {
    assunto: aprovado ? "Seu estudo de mercado foi aprovado" : "Seu estudo de mercado voltou com ajustes",
    html: moldura(
      aprovado ? (p ? `${p}, estudo de mercado aprovado` : "Estudo de mercado aprovado") : "Estudo de mercado com ajustes",
      (aprovado
        ? paragrafo(
            `O Victor aprovou o estudo “${escapar(estudo)}”. Agora o preço e a forma de pagamento dele podem ser levados para a viabilidade e para o business plan, com um clique.`,
          )
        : paragrafo(`O Victor devolveu o estudo “${escapar(estudo)}” para ajustes. Corrija e envie de novo.`)) + trecho,
      { texto: "Abrir o estudo", url },
      "Dúvidas? Leve para o próximo encontro ou fale com a equipe NEXIA.",
    ),
  };
}

/** Condição da mensalidade lançada pelo admin (desconto, isenção ou início de cobrança). Vale como registro escrito. */
export function emailCondicaoMensalidade(
  nome: string,
  descricao: string,
  parceiro: boolean,
  url: string,
): { assunto: string; html: string } {
  const n = primeiro(nome);
  const o_que = parceiro ? "Contribuição de Parceria" : "mensalidade NEXIA";
  return {
    assunto: `Condição da sua ${o_que}`,
    html: moldura(
      n ? `${n}, registramos uma condição na sua ${o_que}` : `Registramos uma condição na sua ${o_que}`,
      paragrafo(`<strong>${escapar(descricao)}</strong>`) +
        paragrafo(
          "A plataforma ajusta a cobrança no Asaas sozinha: você não precisa fazer nada. Fora do período acima, vale o que está no seu contrato.",
        ),
      { texto: "Abrir a NEXIA", url },
      "Este e-mail registra o combinado. Dúvidas? Fale com a equipe NEXIA pelo WhatsApp.",
    ),
  };
}

/** Primeira mensalidade de quem estava sem cobrança (permuta, isento), criada no Asaas pela plataforma. */
export function emailInicioCobranca(
  nome: string,
  vencimento: string,
  parceiro: boolean,
  url: string,
  valor: number,
): { assunto: string; html: string } {
  const n = primeiro(nome);
  const reais = valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const o_que = parceiro ? "a Contribuição de Parceria" : "a mensalidade NEXIA";
  return {
    assunto: parceiro ? "Sua Contribuição de Parceria começa agora" : "Sua mensalidade NEXIA começa agora",
    html: moldura(
      n ? `${n}, ${o_que} começa` : `${o_que.charAt(0).toUpperCase()}${o_que.slice(1)} começa`,
      paragrafo(
        `Como combinado, ${o_que} passa a ser cobrada: R$ ${reais} por mês, com o 1º vencimento em <strong>${escapar(vencimento)}</strong>.`,
      ) +
        paragrafo(
          "A cobrança chega pelo Asaas, por e-mail, alguns dias antes de cada vencimento. Você escolhe na hora: Pix, boleto ou cartão.",
        ),
      { texto: "Abrir a NEXIA", url },
      "Dúvidas? Fale com a equipe NEXIA pelo WhatsApp.",
    ),
  };
}

/** Decisão do Victor sobre o caso que o membro candidatou para a Live. */
export function emailCasoLive(nome: string, titulo: string, decisao: string, resposta: string | null, url: string) {
  const n = primeiro(nome);
  return {
    assunto: "Seu caso para a Live",
    html: moldura(
      n ? `${n}, sobre o seu caso` : "Sobre o seu caso",
      paragrafo(`<strong>${escapar(titulo)}</strong>`) +
        paragrafo(escapar(decisao)) +
        (resposta ? paragrafo(escapar(resposta)) : ""),
      { texto: "Ver na plataforma", url },
      "Você pode candidatar outro caso quando este for decidido.",
    ),
  };
}

/** Decisão do Victor sobre a oportunidade (aprovada, ajuste pedido ou recusada). */
export function emailOportunidadeDecidida(nome: string, titulo: string, decisao: string, nota: string | null, url: string) {
  const n = primeiro(nome);
  return {
    assunto: "Sua oportunidade na NEXIA",
    html: moldura(
      n ? `${n}, sobre a sua oportunidade` : "Sobre a sua oportunidade",
      paragrafo(`<strong>${escapar(titulo)}</strong>`) + paragrafo(escapar(decisao)) + (nota ? paragrafo(escapar(nota)) : ""),
      { texto: "Ver a oportunidade", url },
      "Oportunidades ficam 90 dias na vitrine e podem ser renovadas.",
    ),
  };
}

/** Alguém demonstrou interesse na oportunidade (sem identificar quem: o autor vê na plataforma). */
export function emailNovoInteresse(nome: string, titulo: string, url: string) {
  const n = primeiro(nome);
  return {
    assunto: "Alguém se interessou pela sua oportunidade",
    html: moldura(
      n ? `${n}, tem interesse na sua oportunidade` : "Tem interesse na sua oportunidade",
      paragrafo(`Uma pessoa da NEXIA quer conversar sobre <strong>${escapar(titulo)}</strong>.`) +
        paragrafo("Veja a mensagem na plataforma e aceite ou recuse. Aceito, os dois recebem o contato um do outro."),
      { texto: "Ver o interesse", url },
      "Os contatos só são trocados depois que você aceitar.",
    ),
  };
}

/** Interesse aceito: cada lado recebe o contato do outro. */
export function emailContatoOportunidade(
  nome: string,
  titulo: string,
  outro: { nome: string; email: string; whatsapp: string | null },
  url: string,
) {
  const n = primeiro(nome);
  const contato = [escapar(outro.nome || "Contato"), escapar(outro.email), outro.whatsapp ? escapar(outro.whatsapp) : null]
    .filter(Boolean)
    .join("<br>");
  return {
    assunto: "Contato para a oportunidade",
    html: moldura(
      n ? `${n}, vocês já podem conversar` : "Vocês já podem conversar",
      paragrafo(`O interesse em <strong>${escapar(titulo)}</strong> foi aceito. Este é o contato:`) +
        paragrafo(contato) +
        paragrafo(
          "Quem conhece uma oportunidade pela NEXIA não negocia por fora dela (cláusula 7.4 do termo). Se fechar, registre em Negócios.",
        ),
      { texto: "Ver a oportunidade", url },
      "A VS acompanha as oportunidades para proteger quem trouxe o negócio.",
    ),
  };
}

export function emailLinkAsaasComProblema(rotulo: string, problema: string, url: string): { assunto: string; html: string } {
  return {
    assunto: `Atenção: link de pagamento "${rotulo}" com problema`,
    html: moldura(
      "Link de pagamento com problema",
      paragrafo(
        `A página /assinar usa (ou vai usar em breve) o link <strong>${escapar(rotulo)}</strong>, e ${escapar(problema)}.`,
      ) +
        paragrafo(
          "Quem clicar em Garantir minha vaga não vai conseguir pagar. No Asaas, abra Links de pagamento, ative o link e confira que não há data de encerramento nem limite de vendas.",
        ),
      { texto: "Abrir a página /assinar", url },
      "Aviso automático da NEXIA. Ele se repete uma vez por dia enquanto o problema continuar.",
    ),
  };
}

export function emailConviteEmpreendimento(
  nome: string,
  quemConvidou: string,
  empreendimento: string,
  url: string,
): { assunto: string; html: string } {
  const n = primeiro(nome);
  return {
    assunto: `Convite para participar de ${empreendimento}`,
    html: moldura(
      n ? `${n}, você recebeu um convite` : "Você recebeu um convite",
      paragrafo(
        `${escapar(quemConvidou)} convidou você para participar do empreendimento <strong>${escapar(empreendimento)}</strong> na NEXIA.`,
      ) +
        paragrafo(
          "Se aceitar, você passa a ver os estudos deste empreendimento e pode deixar comentários. Quem altera os estudos é quem criou o empreendimento.",
        ),
      { texto: "Responder ao convite", url },
      "Você recebeu este e-mail porque participa da NEXIA.",
    ),
  };
}

export function emailRespostaConviteEmpreendimento(
  nome: string,
  convidado: string,
  empreendimento: string,
  aceitou: boolean,
  url: string,
): { assunto: string; html: string } {
  const n = primeiro(nome);
  return {
    assunto: aceitou ? `${convidado} entrou em ${empreendimento}` : `${convidado} recusou o convite`,
    html: moldura(
      n ? `${n}, seu convite foi respondido` : "Seu convite foi respondido",
      paragrafo(
        aceitou
          ? `${escapar(convidado)} aceitou o convite e agora participa de <strong>${escapar(empreendimento)}</strong>.`
          : `${escapar(convidado)} recusou o convite para <strong>${escapar(empreendimento)}</strong>.`,
      ),
      { texto: "Ver o empreendimento", url },
      "Você recebeu este e-mail porque criou este empreendimento na NEXIA.",
    ),
  };
}
