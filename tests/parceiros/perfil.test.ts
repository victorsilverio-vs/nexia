import { describe, expect, it } from "vitest";
import {
  filtrarVitrine,
  limparInstagram,
  limparSite,
  perfilCompleto,
  textoRegioes,
  validarPerfilParceiro,
  type LinhaParceiro,
} from "@/lib/parceiros/perfil";

function form(campos: Record<string, string | string[]>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
  return fd;
}

const valido = {
  nome_publico: "Crédito Já",
  servicos: ["credito", "fundos"],
  ufs: ["GO", "DF"],
  descricao: "Estruturamos crédito para incorporação e loteamento.",
  condicao_membros: "10% de desconto na estruturação",
  contato_whatsapp: "(62) 99999-0000",
};

describe("perfil do parceiro", () => {
  it("aceita um perfil completo e normaliza contatos", () => {
    const r = validarPerfilParceiro(form({ ...valido, site: "creditoja.com.br", instagram: "https://instagram.com/creditoja/" }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.perfil.contatoWhatsapp).toBe("5562999990000");
    expect(r.perfil.site).toBe("https://creditoja.com.br");
    expect(r.perfil.instagram).toBe("@creditoja");
    expect(r.perfil.ufs).toEqual(["GO", "DF"]);
  });

  it("exige serviço, região, descrição, condição e um contato", () => {
    const r = validarPerfilParceiro(form({ nome_publico: "X" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.erros).sort()).toEqual([
      "condicao_membros",
      "contato_whatsapp",
      "descricao",
      "nome_publico",
      "servicos",
      "ufs",
    ]);
  });

  it("descarta serviços e estados inventados; Brasil todo dispensa estados", () => {
    const r = validarPerfilParceiro(form({ ...valido, servicos: ["credito", "hackear"], ufs: ["XX"], atuacao_nacional: "on" }));
    expect(r.ok && r.perfil.servicos).toEqual(["credito"]);
    expect(r.ok && r.perfil.ufs).toEqual([]);
    const outro = validarPerfilParceiro(form({ ...valido, servicos: ["outro"] }));
    expect(!outro.ok && outro.erros.servicos_outro).toBeTruthy();
  });

  it("site e instagram inválidos são apontados", () => {
    expect(limparSite("javascript:alert(1)")).toBe("invalido");
    expect(limparSite("http://exemplo.com")).toBe("https://exemplo.com");
    expect(limparSite("sem ponto")).toBe("invalido");
    expect(limparInstagram("@nome com espaço")).toBe("invalido");
    expect(limparInstagram("")).toBe("");
  });
});

describe("vitrine", () => {
  const linha = (p: Partial<LinhaParceiro>): LinhaParceiro => ({
    perfil_id: "1",
    nome_publico: "Alfa Crédito",
    servicos: ["credito"],
    servicos_outro: null,
    atuacao_nacional: false,
    ufs: ["GO"],
    regioes_detalhe: null,
    descricao: "Descrição com mais de vinte letras.",
    condicao_membros: "5%",
    cases: null,
    site: null,
    instagram: null,
    contato_nome: null,
    contato_whatsapp: "5562999990000",
    contato_email: null,
    visivel: true,
    atualizado_em: "",
    ...p,
  });

  it("filtra por serviço e estado; atuação nacional entra em qualquer estado", () => {
    const lista = [
      linha({ perfil_id: "go" }),
      linha({ perfil_id: "br", atuacao_nacional: true, ufs: [], servicos: ["juridico"] }),
    ];
    expect(filtrarVitrine(lista, { uf: "SP" }).map((p) => p.perfil_id)).toEqual(["br"]);
    expect(filtrarVitrine(lista, { uf: "GO" }).map((p) => p.perfil_id)).toEqual(["go", "br"]);
    expect(filtrarVitrine(lista, { servico: "credito" }).map((p) => p.perfil_id)).toEqual(["go"]);
    expect(textoRegioes(lista[1])).toBe("Brasil todo");
  });

  it("perfil completo para publicar", () => {
    expect(perfilCompleto(linha({}))).toBe(true);
    expect(perfilCompleto(linha({ servicos: [] }))).toBe(false);
    expect(perfilCompleto(null)).toBe(false);
  });
});
