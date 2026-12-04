import { describe, expect, it } from "vitest";
import { CORES_PADRAO, coresDaImagem, contraste, faltando, normalizar, textoSobre, vazio } from "@/lib/business-plan/conteudo";
import { montarPedidoSugestao } from "@/lib/business-plan/ia";
import { numerosDoEstudo } from "@/lib/business-plan/numeros";
import { indiceCenario, matriz27 } from "@/lib/viabilidade/edificio/motor";
import * as edificio from "@/lib/viabilidade/edificio/premissas";
import * as hotel from "@/lib/viabilidade/hotel/premissas";
import { mi, pc } from "@/lib/viabilidade/formato";

const PASTA = "11111111-2222-3333-4444-555555555555";

describe("validação do business plan", () => {
  it("descarta lixo, corta textos e só aceita arquivos da pasta do próprio plano", () => {
    const bp = normalizar(
      {
        nome: "",
        leitor: "hacker",
        hack: 1,
        identidade: {
          empresa: "X".repeat(999),
          logo: "outro-plano/logo.png",
          referencia: `${PASTA}/referencia-1.png`,
          cores: { primaria: "red", secundaria: "#abcdef" },
          fonte: "comic",
        },
        textos: { sumario: "a".repeat(9000), tese: 5 },
        riscos: [{ risco: "Obra", impacto: "enorme" }, null],
        equipe: Array.from({ length: 50 }, () => ({ nome: "P" })),
      },
      PASTA,
    ) as ReturnType<typeof normalizar> & { hack?: unknown };
    expect(bp.hack).toBeUndefined();
    expect(bp.nome).toBe("Business plan");
    expect(bp.leitor).toBe("terrenista");
    expect(bp.identidade.empresa).toHaveLength(300);
    expect(bp.identidade.logo).toBeNull();
    expect(bp.identidade.referencia).toBe(`${PASTA}/referencia-1.png`);
    expect(bp.identidade.cores).toEqual({
      primaria: CORES_PADRAO.primaria,
      secundaria: "#ABCDEF",
      destaque: CORES_PADRAO.destaque,
    });
    expect(bp.identidade.fonte).toBe("moderna");
    expect(bp.textos.sumario).toHaveLength(6000);
    expect(bp.textos.tese).toBe("");
    expect(bp.riscos).toEqual([
      { risco: "Obra", impacto: "medio", probabilidade: "media", mitigacao: "" },
      { risco: "", impacto: "medio", probabilidade: "media", mitigacao: "" },
    ]);
    expect(bp.equipe).toHaveLength(30);
    expect(normalizar({ identidade: { logo: `${PASTA}/../x.png` } }, PASTA).identidade.logo).toBeNull();
    expect(normalizar(vazio("BP"), PASTA)).toEqual(vazio("BP"));
  });

  it("o padrão dos membros não é preto com amarelo (identidade da VS)", () => {
    const vs = ["#0A0A0A", "#E7BC21"];
    for (const c of Object.values(CORES_PADRAO)) expect(vs).not.toContain(c);
  });

  it("lista o que falta, apontando o bloco; preenchido, não falta nada", () => {
    const bp = vazio();
    const f = faltando(bp, false);
    expect(f.find((x) => x.bloco === "viabilidade")).toBeTruthy();
    expect(f.find((x) => x.bloco === "equipe")?.m).toMatch(/trajetória/);
    const cheio = vazio();
    cheio.identidade.empresa = "Silva Incorporações";
    for (const k of Object.keys(cheio.textos) as (keyof typeof cheio.textos)[]) cheio.textos[k] = "texto";
    cheio.proposta = { ...cheio.proposta, valor: "R$ 1 mi", instrumento: "SCP" };
    cheio.cronograma = [{ marco: "Alvará", previsao: "" }];
    cheio.riscos = [{ risco: "Obra", impacto: "alto", probabilidade: "media", mitigacao: "" }];
    cheio.equipe = [{ nome: "Ana", papel: "", trajetoria: "Gerenciou equipe de vendas" }];
    cheio.contato.email = "ana@exemplo.com";
    expect(faltando(cheio, true)).toEqual([]);
  });
});

describe("cores", () => {
  const pixels = (cores: [number, number, number, number][]) => cores.flatMap((c) => Array.from({ length: 50 }, () => c)).flat();

  it("tira três cores da imagem, ignorando fundo branco, preto e cinza", () => {
    const c = coresDaImagem(
      pixels([
        [255, 255, 255, 255],
        [255, 255, 255, 255],
        [10, 10, 10, 255],
        [128, 128, 128, 255],
        [20, 60, 120, 255], // azul escuro
        [20, 60, 120, 255],
        [230, 120, 30, 255], // laranja
        [60, 160, 90, 255], // verde
        [200, 0, 0, 0], // transparente
      ]),
    )!;
    expect(c.primaria).toBe("#143C78");
    expect([c.secundaria, c.destaque].sort()).toEqual(["#3CA05A", "#E6781E"].sort());
    expect(c.destaque).toBe("#E6781E");
  });

  it("imagem sem cor nenhuma não muda nada; uma cor só completa as outras", () => {
    expect(coresDaImagem(pixels([[255, 255, 255, 255]]))).toBeNull();
    const um = coresDaImagem(pixels([[20, 60, 120, 255]]))!;
    expect(um.primaria).toBe("#143C78");
    expect(new Set(Object.values(um)).size).toBe(3);
  });

  it("texto sobre a cor fica legível", () => {
    expect(textoSobre("#1F3B57")).toBe("#FFFFFF");
    expect(textoSobre("#F4E04D")).toBe("#1A1A1A");
    expect(contraste("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
  });
});

describe("números do business plan saem do motor", () => {
  it("edifício: mesmos números do cenário escolhido no estudo", () => {
    const e = edificio.exemplo();
    const r = matriz27(edificio.premissas(e))[indiceCenario(e.sel)];
    const n = numerosDoEstudo("edificio", e);
    expect(n.bloqueado).toBe(false);
    expect(n.destaques).toContainEqual(["VGV", mi(r.VGV)]);
    expect(n.destaques).toContainEqual(["Margem sobre o VGV", pc(r.margem, 1)]);
    expect(n.estresse.linhas).toHaveLength(5);
    const centro = matriz27(edificio.premissas(e))[indiceCenario({ venda: "base", custo: "base", preco: "base" })];
    expect(n.estresse.linhas[0].valores[0]).toBe(mi(centro.lucro));
    expect(new Set(n.estresse.linhas.map((l) => l.valores.join())).size).toBeGreaterThan(1);
  });

  it("hotel: usa o estresse e os indicadores do motor hoteleiro", () => {
    const S = hotel.exemplo();
    const a = hotel.analisar(S);
    const n = numerosDoEstudo("hotel", S);
    expect(n.bloqueado).toBe(false);
    expect(n.destaques).toContainEqual(["Investimento total", mi(a.r!.investimento)]);
    expect(n.estresse).toEqual(hotel.estresse(S));
  });

  it("estudo com pendências não entrega números", () => {
    expect(numerosDoEstudo("edificio", edificio.vazio()).bloqueado).toBe(true);
    expect(numerosDoEstudo("hotel", hotel.vazio()).destaques).toEqual([]);
    expect(numerosDoEstudo("loteamento", {}).bloqueado).toBe(true);
  });

  it("a IA recebe só os números do motor e a ordem de não inventar", () => {
    const bp = vazio();
    const { sistema, usuario } = montarPedidoSugestao({
      chave: "sumario",
      bp,
      empreendimento: "Nome: Ed. Teste",
      numeros: numerosDoEstudo("edificio", edificio.exemplo()),
    });
    expect(sistema).toMatch(/Nunca calcule, estime ou invente/);
    expect(sistema).toMatch(/Não cite o Ecossistema VS/);
    expect(usuario).toContain("Margem sobre o VGV");
    const semEstudo = montarPedidoSugestao({ chave: "tese", bp, empreendimento: "x", numeros: null }).usuario;
    expect(semEstudo).toMatch(/Não cite números de resultado/);
  });
});
