import { describe, expect, it } from "vitest";
import {
  TERMO_ADESAO,
  TERMO_PARCERIA,
  cnpjValido,
  cpfValido,
  escaparMd,
  formatarDocumento,
  gerarCodigo,
  hashCodigo,
  hashTexto,
  preencherTermo,
  termoComRegistro,
  textoCondicaoPromocional,
  validarDadosParte,
  type DadosParte,
} from "@/lib/termos/termo";

const pf: DadosParte = {
  tipoPessoa: "pf",
  nome: "Ana Souza",
  documento: "529.982.247-25",
  endereco: "Rua A, 10, Goiânia/GO, 74000-000",
  email: "ana@exemplo.com",
  whatsapp: "(62) 99999-0000",
};

describe("documentos", () => {
  it("CPF e CNPJ com dígito verificador", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cnpjValido("54.867.919/0001-06")).toBe(true);
    expect(cnpjValido("54.867.919/0001-07")).toBe(false);
    expect(formatarDocumento("52998224725")).toBe("529.982.247-25");
  });

  it("valida dados da parte, com representante para PJ", () => {
    expect(validarDadosParte(pf)).toEqual({});
    const pj: DadosParte = { ...pf, tipoPessoa: "pj", documento: "54867919000106" };
    expect(Object.keys(validarDadosParte(pj)).sort()).toEqual(["representanteCpf", "representanteNome"]);
    expect(validarDadosParte({ ...pj, representanteNome: "Ana Souza", representanteCpf: "52998224725" })).toEqual({});
  });
});

describe("preenchimento do termo", () => {
  const escolhas = { conexoes: true, mapa: "anonimo" as const, gravacao: false };

  it("preenche todos os campos e não sobra marcador", () => {
    const t = preencherTermo(TERMO_ADESAO.modelo, {
      dados: pf,
      condicaoPromocional: textoCondicaoPromocional(
        { ciclo: "lancamento_3m", origem: "Lançamento 50%", valorTotal: 745.5 },
        null,
      ),
      escolhas,
      aceitaArbitragem: null,
    });
    expect(t).not.toMatch(/\{\{/);
    expect(t).toContain("**ANA SOUZA**, inscrito(a) no CPF sob o nº 529.982.247-25");
    expect(t).toContain("pagamento único de R$ 745,50");
    expect(t).toContain("NEXIA Maps: exibir sem identificação");
    expect(t).toContain("aplica-se a cláusula 12.3");
    expect(t).not.toContain("Testemunha");
    expect(t).not.toContain("Nota de revisão");
  });

  it("PJ com arbitragem aceita traz o representante e o aceite destacado", () => {
    const t = preencherTermo(TERMO_ADESAO.modelo, {
      dados: {
        ...pf,
        tipoPessoa: "pj",
        nome: "Souza Incorporações Ltda",
        documento: "54867919000106",
        representanteNome: "Ana Souza",
        representanteCpf: "52998224725",
      },
      condicaoPromocional: "não há.",
      escolhas,
      aceitaArbitragem: true,
    });
    expect(t).toContain("inscrito(a) no CNPJ sob o nº 54.867.919/0001-06");
    expect(t).toContain("representada por Ana Souza, CPF 529.982.247-25");
    expect(t).toContain("concordou expressamente com a cláusula 12.2");
  });

  it("dados do membro não injetam formatação nem HTML", () => {
    expect(escaparMd("**<script>x</script>** [link](http://x)")).toBe(
      "\\*\\*\\<script\\>x\\</script\\>\\*\\* \\[link\\]\\(http://x\\)",
    );
  });

  it("condição combinada pela equipe tem prioridade; sem nada, 'não há'", () => {
    expect(textoCondicaoPromocional(null, "Membro fundador: R$ 497 pelos 4 primeiros meses")).toBe(
      "Membro fundador: R$ 497 pelos 4 primeiros meses.",
    );
    expect(textoCondicaoPromocional({ ciclo: "mensal", origem: "Mensal", valorTotal: 497 }, null)).toBe("não há.");
  });

  it("termos sem pendências de redação", () => {
    for (const def of [TERMO_ADESAO, TERMO_PARCERIA]) {
      expect(def.modelo).not.toContain("A DEFINIR");
      expect(def.versao).not.toMatch(/minuta/);
    }
  });

  it("parceiro: turma fundadora entra na 6.7.1 como Contribuição de Parceria; sem condição, 'não há'", () => {
    const fundador = { ciclo: "lancamento_3m" as const, origem: "Turma fundadora 70%", valorTotal: 447.3 };
    const t = preencherTermo(TERMO_PARCERIA.modelo, {
      dados: pf,
      condicaoPromocional: textoCondicaoPromocional(fundador, null, "parceria_hub"),
      escolhas,
      aceitaArbitragem: false,
      termo: "parceria_hub",
    });
    expect(t).not.toMatch(/\{\{/);
    expect(t).toContain("6.7.1. Condições promocionais da Contribuição de Parceria");
    expect(t).toContain(
      "(Turma fundadora 70%): pagamento único de R$ 447,30 referente aos 3 (três) primeiros meses de Contribuição de Parceria",
    );
    expect(textoCondicaoPromocional(fundador, null)).toContain("meses de assinatura");
    expect(textoCondicaoPromocional(null, null, "parceria_hub")).toBe("não há.");
  });

  it("parceiro em permuta: o contrato diz que não há cobrança mensal; membro não é afetado", () => {
    const permuta = { ciclo: "mensal" as const, origem: "Parceiro permuta", valorTotal: 5 };
    expect(textoCondicaoPromocional(permuta, null, "parceria_hub")).toMatch(/substituída por permuta.*não há cobrança mensal/);
    expect(textoCondicaoPromocional(permuta, null)).toBe("não há.");
    expect(textoCondicaoPromocional(permuta, "Permuta por projeto de fachada", "parceria_hub")).toBe(
      "Permuta por projeto de fachada.",
    );
  });

  it("parceiro isento: o contrato diz que não paga a contribuição; a condição escrita pela equipe prevalece", () => {
    const isento = { ciclo: "mensal" as const, origem: "Parceiro isento", valorTotal: 5 };
    expect(textoCondicaoPromocional(isento, null, "parceria_hub")).toMatch(
      /isenção da Contribuição de Parceria.*Acordo Comercial/,
    );
    expect(textoCondicaoPromocional(isento, "Isento enquanto a taxa for de 10%", "parceria_hub")).toBe(
      "Isento enquanto a taxa for de 10%.",
    );
  });

  it("hash muda com qualquer alteração e o registro cita o hash", () => {
    const a = hashTexto("texto");
    expect(a).toHaveLength(64);
    expect(hashTexto("texto ")).not.toBe(a);
    const final = termoComRegistro("Termo", {
      aceitoEm: new Date("2026-12-09T23:40:00Z"),
      emailConfirmado: "ana@exemplo.com",
      ip: "200.1.2.3",
      hash: a,
      versao: "v1",
    });
    expect(final).toContain(a);
    expect(final).toContain("200.1.2.3");
  });
});

describe("código de confirmação", () => {
  it("6 dígitos e hash amarrado ao perfil", () => {
    const c = gerarCodigo();
    expect(c).toMatch(/^\d{6}$/);
    expect(hashCodigo("perfil-1", c)).toBe(hashCodigo("perfil-1", c));
    expect(hashCodigo("perfil-2", c)).not.toBe(hashCodigo("perfil-1", c));
  });
});
