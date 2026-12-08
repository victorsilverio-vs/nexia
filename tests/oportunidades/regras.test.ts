import { describe, expect, it } from "vitest";
import {
  CAMPOS,
  ativa,
  descreverDados,
  fase,
  lerOportunidade,
  temSelo,
  type CamposOportunidade,
} from "@/lib/oportunidades/regras";

const terreno: CamposOportunidade = {
  tipo: "terreno",
  titulo: "Terreno de esquina no Setor Bueno",
  resumo: "Terreno plano de esquina, a duas quadras da avenida.",
  uf: "go",
  cidade: "Goiânia",
  bairro: "Setor Bueno",
  endereco: "Rua 1, 100",
  link_mapa: "",
  dados: {
    modalidades: ["permuta_fisica", "inventada"],
    area_m2: "1.200",
    relacao: "opcao_permuta",
    pedida: "25% de permuta física",
    matricula: "individualizada",
    onus: "nao",
    pendencias: "nao",
    estudo: "sim",
    avaliacao: "nao",
  },
};

describe("oportunidades", () => {
  it("lê o terreno com os campos obrigatórios e ignora opções fora da lista", () => {
    const r = lerOportunidade(terreno);
    expect(r).toMatchObject({ ok: true, uf: "GO", dados: { modalidades: ["permuta_fisica"], area_m2: 1200 } });
  });

  it("recusa tipo fora da lista e campo obrigatório vazio", () => {
    expect(lerOportunidade({ ...terreno, tipo: "carro" }).ok).toBe(false);
    expect(lerOportunidade({ ...terreno, dados: { ...terreno.dados, onus: "" } })).toMatchObject({
      ok: false,
      erro: expect.stringMatching(/ônus/),
    });
    expect(lerOportunidade({ ...terreno, dados: { ...terreno.dados, modalidades: [] } }).ok).toBe(false);
    expect(lerOportunidade({ ...terreno, endereco: "", link_mapa: "" })).toMatchObject({
      ok: false,
      erro: expect.stringMatching(/localização/),
    });
    expect(lerOportunidade({ ...terreno, link_mapa: "javascript:alert(1)" }).ok).toBe(false);
  });

  it("os outros tipos não exigem endereço; todo tipo tem campos", () => {
    const r = lerOportunidade({
      ...terreno,
      tipo: "socio",
      bairro: "",
      endereco: "",
      dados: { lado: "tenho_terreno", perfil: "Incorporador com obra entregue", contrapartida: "Terreno em permuta" },
    });
    expect(r.ok).toBe(true);
    for (const campos of Object.values(CAMPOS)) expect(campos.length).toBeGreaterThan(0);
  });

  it("selo só com relação documentada, matrícula anexada, estudo e verificações", () => {
    const r = lerOportunidade(terreno);
    if (!r.ok) throw new Error();
    expect(temSelo({ tipo: "terreno", dados: r.dados })).toBe(false);
    expect(temSelo({ tipo: "terreno", dados: { ...r.dados, matricula_anexada: true } })).toBe(true);
    expect(temSelo({ tipo: "terreno", dados: { ...r.dados, matricula_anexada: true, relacao: "conheco" } })).toBe(false);
    expect(temSelo({ tipo: "investidor", dados: { ...r.dados, matricula_anexada: true } })).toBe(false);
  });

  it("fases pelo relógio e o que conta no limite", () => {
    const agora = new Date("2026-12-10T12:00:00Z");
    const pub = { status: "publicada" as const, preferencia_ate: "2026-12-11T00:00:00Z", expira_em: "2027-03-01T00:00:00Z" };
    expect(fase(pub, agora)).toBe("preferencia_vs");
    expect(fase({ ...pub, preferencia_ate: "2026-12-09T00:00:00Z" }, agora)).toBe("na_vitrine");
    expect(fase({ ...pub, expira_em: "2026-12-01T00:00:00Z" }, agora)).toBe("expirada");
    expect(ativa({ ...pub, expira_em: "2026-12-01T00:00:00Z" }, agora)).toBe(false);
    expect(ativa({ status: "pedido_ajuste", preferencia_ate: null, expira_em: null }, agora)).toBe(true);
    expect(ativa({ status: "encerrada", preferencia_ate: null, expira_em: null }, agora)).toBe(false);
  });

  it("descreve os dados em texto", () => {
    const r = lerOportunidade(terreno);
    if (!r.ok) throw new Error();
    const d = descreverDados("terreno", r.dados);
    expect(d[0]).toEqual({ rotulo: "O que o proprietário aceita", valor: "Permuta física (unidades)" });
    expect(d.find((x) => x.rotulo === "Área do terreno")?.valor).toBe("1.200 m²");
  });
});
