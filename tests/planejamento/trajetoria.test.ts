import { describe, expect, it } from "vitest";
import { calcularTrajetoria, normalizarPremissas, PREMISSAS_PADRAO, reaisPorExtenso } from "@/lib/planejamento/trajetoria";

// Cenário do plano do Dalmo (referência aprovada pelo Victor).
const dalmo = {
  ...PREMISSAS_PADRAO,
  custoVidaMensal: 100_000,
  rendaMensalPct: 1,
  reinvestimentoPct: 0, // aprovado antes da reserva para reinvestir
  prazoAnos: 10,
  anosPorCiclo: 2,
  vgv: 60_000_000,
  lucro: 8_000_000,
  investidoresPct: 50,
  participacaoInicialPct: 50,
  participacaoAvancadaPct: 70,
  cicloVirada: 3,
};

describe("trajetória de crescimento", () => {
  it("reproduz a tabela do plano do Dalmo", () => {
    const t = calcularTrajetoria(dalmo);
    expect(t.metaPatrimonio).toBe(10_000_000);
    expect(t.linhas.map((l) => Math.round(l.lucro))).toEqual(Array(5).fill(8_000_000));
    expect(t.linhas.map((l) => Math.round(l.lucroMembro))).toEqual([2_000_000, 2_000_000, 2_800_000, 2_800_000, 2_800_000]);
    expect(t.linhas.map((l) => Math.round(l.acumulado))).toEqual([2_000_000, 4_000_000, 6_800_000, 9_600_000, 12_400_000]);
    expect(t.linhas.map((l) => `${l.anoInicio}–${l.anoFim}`)).toEqual(["1–2", "3–4", "5–6", "7–8", "9–10"]);
    expect(t.cicloMeta).toBe(5);
    expect(t.anoMeta).toBe(10);
  });

  it("reserva para reinvestir: metade paga o padrão de vida, metade segue em novos empreendimentos", () => {
    const t = calcularTrajetoria({ ...dalmo, custoVidaMensal: 50_000, reinvestimentoPct: 50 });
    expect(t.metaPadraoVida).toBe(5_000_000);
    expect(t.metaReinvestimento).toBe(5_000_000);
    expect(t.metaPatrimonio).toBe(10_000_000);
    expect(t.anoMeta).toBe(10);
    // Sem a reserva, a mesma pessoa "chegaria" no 3º ciclo.
    expect(calcularTrajetoria({ ...dalmo, custoVidaMensal: 50_000, reinvestimentoPct: 0 }).anoMeta).toBe(6);
  });

  it("planejamento salvo antes da reserva mantém a meta aprovada; um novo nasce com 50%", () => {
    expect(normalizarPremissas({ custoVidaMensal: 100_000 }).reinvestimentoPct).toBe(0);
    expect(normalizarPremissas(PREMISSAS_PADRAO).reinvestimentoPct).toBe(50);
    expect(normalizarPremissas({ reinvestimentoPct: 99 }).reinvestimentoPct).toBe(90);
  });

  it("patrimônio inicial e crescimento do VGV entram no cálculo", () => {
    const t = calcularTrajetoria({ ...dalmo, patrimonioInicial: 1_000_000, crescimentoVgvPct: 10 });
    expect(t.linhas[1].vgv).toBe(66_000_000);
    expect(t.linhas[0].acumulado).toBeCloseTo(3_000_000, 0);
    expect(t.cicloMeta).toBe(4);
  });

  it("meta fora do prazo fica sem ciclo", () => {
    const t = calcularTrajetoria({ ...dalmo, custoVidaMensal: 1_000_000 });
    expect(t.cicloMeta).toBeNull();
    expect(t.anoMeta).toBeNull();
  });

  it("premissas inválidas voltam ao padrão ou ao limite", () => {
    const p = normalizarPremissas({ vgv: "abc", lucro: -5, prazoAnos: -3, anosPorCiclo: null });
    expect(p.vgv).toBe(PREMISSAS_PADRAO.vgv);
    expect(p.lucro).toBe(0);
    expect(p.prazoAnos).toBe(1);
    expect(p.anosPorCiclo).toBe(PREMISSAS_PADRAO.anosPorCiclo);
  });

  it("valores por extenso", () => {
    expect(reaisPorExtenso(10_000_000)).toBe("R$ 10 milhões");
    expect(reaisPorExtenso(1_000_000)).toBe("R$ 1 milhão");
    expect(reaisPorExtenso(2_500_000)).toBe("R$ 2,5 milhões");
    expect(reaisPorExtenso(850_000)).toBe("R$ 850 mil");
  });
});
