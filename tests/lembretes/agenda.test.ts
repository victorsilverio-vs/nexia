import { describe, expect, it } from "vitest";
import { descreverData, janelaDoLembrete, lembretesDossieDevidos, proximaOcorrencia } from "@/lib/lembretes/agenda";

// 2026-12-03 é quinta-feira.
const em = (iso: string) => new Date(iso);

describe("próxima ocorrência (horário de Brasília)", () => {
  const live = { diaSemana: 3, hora: "18:00", aCadaSemanas: 1, referencia: null };

  it("semanal: próxima quarta às 18h (21h UTC)", () => {
    expect(proximaOcorrencia(live, em("2026-12-03T12:00:00Z"))?.toISOString()).toBe("2026-12-09T21:00:00.000Z");
  });

  it("no próprio dia, antes e depois do horário", () => {
    expect(proximaOcorrencia(live, em("2026-12-09T20:59:00Z"))?.toISOString()).toBe("2026-12-09T21:00:00.000Z");
    expect(proximaOcorrencia(live, em("2026-12-09T21:01:00Z"))?.toISOString()).toBe("2026-12-16T21:00:00.000Z");
  });

  it("virada do dia em UTC não confunde o dia de Brasília", () => {
    // 02h UTC de quinta = 23h de quarta em Brasília: a live dessa quarta já passou.
    expect(proximaOcorrencia(live, em("2026-12-10T02:00:00Z"))?.toISOString()).toBe("2026-12-16T21:00:00.000Z");
  });

  it("quinzenal segue a data de referência", () => {
    const board = { diaSemana: 1, hora: "15:00", aCadaSemanas: 2, referencia: "2026-12-07" };
    expect(proximaOcorrencia(board, em("2026-12-03T12:00:00Z"))?.toISOString()).toBe("2026-12-07T18:00:00.000Z");
    expect(proximaOcorrencia(board, em("2026-12-08T12:00:00Z"))?.toISOString()).toBe("2026-12-21T18:00:00.000Z");
    // Referência no passado distante, e referência que não cai numa segunda (arredonda para a semana mais próxima).
    expect(proximaOcorrencia({ ...board, referencia: "2026-11-09" }, em("2026-12-08T12:00:00Z"))?.toISOString()).toBe(
      "2026-12-21T18:00:00.000Z",
    );
    expect(proximaOcorrencia({ ...board, referencia: "2026-12-08" }, em("2026-12-03T12:00:00Z"))?.toISOString()).toBe(
      "2026-12-07T18:00:00.000Z",
    );
  });

  it("incompleta não calcula", () => {
    expect(proximaOcorrencia({ ...live, hora: null }, em("2026-12-03T12:00:00Z"))).toBeNull();
    expect(
      proximaOcorrencia({ diaSemana: 1, hora: "15:00", aCadaSemanas: 2, referencia: null }, em("2026-12-03T12:00:00Z")),
    ).toBeNull();
  });

  it("descreve em português", () => {
    expect(descreverData(em("2026-12-09T21:00:00Z"))).toBe("quarta, 09/12, às 18h");
    expect(descreverData(em("2026-12-10T20:00:00Z"))).toBe("quinta, 10/12, às 17h");
    expect(descreverData(em("2026-12-10T20:30:00Z"))).toBe("quinta, 10/12, às 17h30");
  });
});

describe("janelas dos lembretes", () => {
  const live = em("2026-12-09T21:00:00Z");
  it("véspera e 1 hora antes, com a rotina de hora em hora", () => {
    expect(janelaDoLembrete(live, em("2026-12-08T21:00:00Z"))).toBe("vespera");
    expect(janelaDoLembrete(live, em("2026-12-08T20:00:00Z"))).toBeNull();
    expect(janelaDoLembrete(live, em("2026-12-09T17:00:00Z"))).toBe("vespera");
    expect(janelaDoLembrete(live, em("2026-12-09T19:00:00Z"))).toBeNull();
    expect(janelaDoLembrete(live, em("2026-12-09T20:00:00Z"))).toBe("uma_hora");
    expect(janelaDoLembrete(live, em("2026-12-09T21:00:00Z"))).toBeNull();
  });

  it("dossiê incompleto: 2, 5 e 8 dias depois do convite", () => {
    const convite = em("2026-12-01T12:00:00Z");
    expect(lembretesDossieDevidos(convite, em("2026-12-02T12:00:00Z"))).toBe(0);
    expect(lembretesDossieDevidos(convite, em("2026-12-03T12:00:00Z"))).toBe(1);
    expect(lembretesDossieDevidos(convite, em("2026-12-06T13:00:00Z"))).toBe(2);
    expect(lembretesDossieDevidos(convite, em("2026-12-30T12:00:00Z"))).toBe(3);
  });
});
