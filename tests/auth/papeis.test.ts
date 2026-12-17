import { describe, expect, it } from "vitest";
import {
  destinoSeguro,
  ehPapel,
  menuPara,
  podeAcessarRota,
  podeAlterarPapel,
  podeCadastrarMembros,
  podeConfirmarItens,
  podePublicarPlano,
  rotaPublica,
} from "@/lib/auth/papeis";

describe("acesso a rotas por papel", () => {
  it("Mesa do Victor é só do admin", () => {
    expect(podeAcessarRota("admin", "/mesa")).toBe(true);
    expect(podeAcessarRota("admin", "/mesa/plano/123")).toBe(true);
    expect(podeAcessarRota("equipe", "/mesa")).toBe(false);
    expect(podeAcessarRota("membro", "/mesa/plano/123")).toBe(false);
  });

  it("área da equipe é de admin e equipe", () => {
    expect(podeAcessarRota("admin", "/equipe")).toBe(true);
    expect(podeAcessarRota("equipe", "/equipe/membros")).toBe(true);
    expect(podeAcessarRota("membro", "/equipe")).toBe(false);
  });

  it("parceiro não abre áreas de membro; só ele abre o próprio perfil do Hub", () => {
    for (const rota of [
      "/dossie",
      "/planejamento",
      "/conselho",
      "/biblioteca",
      "/conhecimento",
      "/conhecimento",
      "/encontros",
      "/equipe/parceiros",
    ]) {
      expect(podeAcessarRota("parceiro", rota)).toBe(false);
    }
    expect(podeAcessarRota("parceiro", "/perfil")).toBe(true);
    // Empreendimento: só os que convidaram o parceiro (o banco filtra).
    expect(podeAcessarRota("parceiro", "/empreendimentos/1")).toBe(true);
    expect(podeAcessarRota("parceiro", "/parceiros")).toBe(true);
    expect(podeAcessarRota("parceiro", "/termo")).toBe(true);
    expect(podeAcessarRota("membro", "/perfil")).toBe(false);
    expect(podeAcessarRota("membro", "/parceiros")).toBe(true);
    expect(podeAcessarRota("parceiro", "/acordos")).toBe(true);
    expect(podeAcessarRota("admin", "/acordos")).toBe(false);
    expect(podeAcessarRota("membro", "/indicar")).toBe(true);
    expect(podeAcessarRota("parceiro", "/indicar")).toBe(true);
    expect(podeAcessarRota("equipe", "/indicar")).toBe(false);
    expect(rotaPublica("/indicacao/abcd2345")).toBe(true);
    expect(podeAcessarRota("equipe", "/equipe/acordos")).toBe(true);
  });

  it("prefixo parecido não abre área restrita", () => {
    expect(podeAcessarRota("membro", "/mesa-redonda")).toBe(true);
    expect(podeAcessarRota("membro", "/equipes")).toBe(true);
  });

  it("início e rotas comuns valem para todos os papéis", () => {
    for (const papel of ["admin", "equipe", "membro"] as const) {
      expect(podeAcessarRota(papel, "/")).toBe(true);
    }
  });

  it("login e callback são públicos", () => {
    expect(rotaPublica("/entrar")).toBe(true);
    expect(rotaPublica("/auth/confirmar")).toBe(true);
    expect(rotaPublica("/api/cron/lembretes")).toBe(true);
    expect(rotaPublica("/privacidade")).toBe(true);
    expect(rotaPublica("/assinar")).toBe(true);
    expect(rotaPublica("/api/asaas/webhook")).toBe(true);
    expect(rotaPublica("/api/outra")).toBe(false);
    expect(rotaPublica("/")).toBe(false);
    expect(rotaPublica("/entrarx")).toBe(false);
  });
});

describe("ações por papel", () => {
  it("só admin publica plano e altera papel", () => {
    expect(podePublicarPlano("admin")).toBe(true);
    expect(podePublicarPlano("equipe")).toBe(false);
    expect(podePublicarPlano("membro")).toBe(false);
    expect(podeAlterarPapel("admin")).toBe(true);
    expect(podeAlterarPapel("equipe")).toBe(false);
  });

  it("equipe cadastra membros e confirma itens; membro não", () => {
    expect(podeCadastrarMembros("equipe")).toBe(true);
    expect(podeConfirmarItens("equipe")).toBe(true);
    expect(podeCadastrarMembros("membro")).toBe(false);
    expect(podeConfirmarItens("membro")).toBe(false);
  });
});

describe("menu", () => {
  it("cada papel vê só o que pode abrir", () => {
    expect(menuPara("membro").map((i) => i.href)).toEqual([
      "/",
      "/dossie",
      "/planejamento",
      "/empreendimentos",
      "/encontros",
      "/biblioteca",
      "/conhecimento",
      "/parceiros",
      "/oportunidades",
      "/negocios",
      "/indicar",
    ]);
    expect(menuPara("membro", { cupula: true }).map((i) => i.href)).toEqual([
      "/",
      "/dossie",
      "/planejamento",
      "/empreendimentos",
      "/encontros",
      "/biblioteca",
      "/conhecimento",
      "/conselho",
      "/parceiros",
      "/oportunidades",
      "/negocios",
      "/indicar",
    ]);
    expect(menuPara("parceiro", { cupula: true }).map((i) => i.href)).toEqual([
      "/",
      "/perfil",
      "/parceiros",
      "/oportunidades",
      "/negocios",
      "/indicar",
    ]);
    expect(menuPara("parceiro", { acordos: true }).map((i) => i.href)).toEqual([
      "/",
      "/perfil",
      "/parceiros",
      "/oportunidades",
      "/acordos",
      "/negocios",
      "/indicar",
    ]);
    expect(menuPara("membro", { acordos: true }).map((i) => i.href)).toContain("/acordos");
    expect(menuPara("parceiro", { empreendimentos: true }).map((i) => i.href)).toContain("/empreendimentos");
    expect(menuPara("equipe").map((i) => i.href)).toEqual([
      "/",
      "/empreendimentos",
      "/biblioteca",
      "/conhecimento",
      "/conselho",
      "/oportunidades",
      "/negocios",
      "/equipe/pendencias",
      "/equipe",
      "/equipe/parceiros",
      "/equipe/acordos",
      "/equipe/assinaturas",
      "/equipe/execucao",
    ]);
    expect(menuPara("admin").map((i) => i.href)).toEqual([
      "/",
      "/empreendimentos",
      "/biblioteca",
      "/conhecimento",
      "/conselho",
      "/oportunidades",
      "/negocios",
      "/equipe",
      "/equipe/parceiros",
      "/equipe/acordos",
      "/equipe/assinaturas",
      "/equipe/execucao",
      "/mesa/planejamentos",
      "/mesa/board",
      "/mesa/casos",
      "/mesa/encontros",
      "/mesa",
    ]);
  });
});

describe("validação", () => {
  it("reconhece papéis válidos", () => {
    expect(ehPapel("admin")).toBe(true);
    expect(ehPapel("superadmin")).toBe(false);
    expect(ehPapel(null)).toBe(false);
  });

  it("destino pós-login nunca sai do site", () => {
    expect(destinoSeguro("/mesa")).toBe("/mesa");
    expect(destinoSeguro(null)).toBe("/");
    expect(destinoSeguro("https://golpe.com")).toBe("/");
    expect(destinoSeguro("//golpe.com")).toBe("/");
    expect(destinoSeguro("/\\golpe.com")).toBe("/");
  });
});
