import { describe, expect, it } from "vitest";
import { SECAO, considerados, pendencias, perguntas, resumoDaOferta } from "@/lib/mercado/calculo";
import { concorrenteVazio, externoVazio, normalizar, vazio, type Concorrente } from "@/lib/mercado/estudo";
import { trazerConcorrentes, trazerLeitura } from "@/lib/mercado/ia-aplicar";
import { extrairRegistro, montarPedidoBusca } from "@/lib/mercado/ia-pesquisa";

const conc = (x: Partial<Concorrente>): Concorrente => ({ ...concorrenteVazio(), pesquisadoEm: "2026-11-01", ...x });
const HOJE = "2026-12-05";
const ESTUDO = "0b6c3f4e-1a2b-4c3d-8e9f-0a1b2c3d4e5f";

describe("concorrentes sugeridos pela IA", () => {
  const meu = conc({ nome: "Meu", tipologia: "q2", area: 60, preco: 420000 });
  const ia = conc({ nome: "IA", tipologia: "q2", area: 60, preco: 900000, sugeridoPorIA: true });

  it("ficam fora do cálculo até serem conferidos", () => {
    expect(considerados([meu, ia]).map((c) => c.nome)).toEqual(["Meu"]);
    expect(resumoDaOferta([meu, ia], HOJE).geral.n).toBe(1);
    const conferido = { ...ia, conferido: true };
    expect(considerados([meu, conferido])).toHaveLength(2);
    expect(resumoDaOferta([meu, conferido], HOJE).geral.n).toBe(2);
  });

  it("geram aviso de conferência na tela de concorrentes", () => {
    const e = { ...vazio(), concorrentes: [meu, ia] };
    const p = pendencias(e).filter((x) => x.secao === SECAO.concorrentes && /a conferir/i.test(x.texto));
    expect(p.length).toBe(1);
    expect(p[0].grave).toBe(false);
  });

  it("trazer a busca acrescenta marcados a conferir, com a data de hoje", () => {
    const e = { ...vazio(), concorrentes: [meu] };
    const busca = {
      buscas: 3,
      observacoes: "",
      concorrentes: [
        {
          nome: "Residencial X",
          incorporadora: "Y",
          bairro: "Centro",
          tipologia: "q3" as const,
          area: 80,
          preco: 600000,
          unidades: null,
          vendidas: null,
          lancamento: "2026-03",
          estagio: "obras" as const,
          fonte: "https://exemplo.com/x",
          obs: "",
        },
      ],
    };
    const r = trazerConcorrentes(e, busca, HOJE);
    expect(r.concorrentes).toHaveLength(2);
    expect(r.concorrentes[1]).toMatchObject({ nome: "Residencial X", sugeridoPorIA: true, conferido: false, pesquisadoEm: HOJE });
    expect(normalizar(JSON.parse(JSON.stringify(r))).concorrentes[1]).toMatchObject({ sugeridoPorIA: true, conferido: false });
  });
});

describe("estudo contratado", () => {
  const anexo = { id: "a1", caminho: `${ESTUDO}/a1.pdf`, nome: "prospecta.pdf", tipo: "pdf" as const };

  it("normalizar guarda anexos válidos e descarta caminho fora da pasta do estudo", () => {
    const e = normalizar({
      partida: { anexos: [anexo, { id: "b", caminho: "../outro/arquivo.pdf", nome: "x", tipo: "pdf" }] },
      externos: [{ ...externoVazio(anexo), fonte: "Prospecta", data: "2026-10", conferido: true }, { anexo: { caminho: "x" } }],
    });
    expect(e.partida.anexos.map((a) => a.id)).toEqual(["a1"]);
    expect(e.externos).toHaveLength(2);
    expect(e.externos[0]).toMatchObject({ fonte: "Prospecta", data: "2026-10", conferido: true });
    expect(e.externos[1].anexo).toBeNull();
  });

  it("a leitura da IA preenche, marca lido pela IA e volta para a conferir", () => {
    const x = { ...externoVazio(anexo), fonte: "Antiga", conferido: true };
    const e = { ...vazio(), externos: [x] };
    const r = trazerLeitura(e, x.id, {
      fonte: "Prospecta",
      data: "2026-09",
      sociodemografico: "População 45 mil (IBGE 2022)",
      demanda: "Maior procura por 2 quartos",
      conclusao: "Standard de 2 quartos",
      produtoIndicado: "Standard 2 quartos, 55 a 65 m²",
    });
    expect(r.externos[0]).toMatchObject({
      fonte: "Prospecta",
      lidoPorIA: true,
      conferido: false,
      produtoIndicado: "Standard 2 quartos, 55 a 65 m²",
    });
  });

  it("só o estudo conferido entra na resposta sobre demanda", () => {
    const x = { ...externoVazio(anexo), fonte: "Prospecta", produtoIndicado: "Standard 2 quartos" };
    const naoConferido = perguntas({ ...vazio(), externos: [x] }, HOJE).find((q) => q.id === "demanda");
    expect(naoConferido?.resposta ?? "").not.toContain("Prospecta");
    const conferido = perguntas({ ...vazio(), externos: [{ ...x, conferido: true }] }, HOJE).find((q) => q.id === "demanda");
    expect(conferido?.resposta ?? "").toContain("Prospecta");
  });
});

describe("busca de concorrentes: pedido e registro", () => {
  it("o pedido leva cidade, produto e o que já foi pesquisado", () => {
    const e = vazio();
    e.regiao.cidade = "Araxá";
    e.partida.modo = "descobrir";
    e.concorrentes = [conc({ nome: "Já Visto" })];
    const t = montarPedidoBusca(e, "MG");
    expect(t).toContain("Araxá/MG");
    expect(t).toContain("Produto ainda não definido");
    expect(t).toContain("Já Visto");
  });

  it("o registro descarta item sem nome ou sem link e limpa os campos", () => {
    const r = extrairRegistro([
      {
        type: "tool_use",
        id: "t1",
        name: "registrar_concorrentes",
        input: {
          observacoes: "ok",
          concorrentes: [
            {
              nome: "Bom",
              fonte: "https://a.com",
              tipologia: "q2",
              area: 60,
              preco: -5,
              estagio: "xyz",
              lancamento: "2026-13",
              vendidas: 0,
            },
            { nome: "", fonte: "https://b.com" },
            { nome: "Sem link", fonte: "corretor" },
          ],
        },
      },
    ] as unknown as Parameters<typeof extrairRegistro>[0]);
    expect(r?.concorrentes).toHaveLength(1);
    expect(r?.concorrentes[0]).toMatchObject({
      nome: "Bom",
      tipologia: "q2",
      area: 60,
      preco: null,
      estagio: "",
      lancamento: "",
      vendidas: 0,
    });
    expect(extrairRegistro([{ type: "text", text: "nada" }] as unknown as Parameters<typeof extrairRegistro>[0])).toBeNull();
  });
});
