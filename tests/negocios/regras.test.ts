import { describe, expect, it } from "vitest";
import { dataBR, dividirTaxa, hojeEmBrasilia, lerAndamento, lerNovoNegocio, lerValor, parado } from "@/lib/negocios/regras";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("negócios: regras", () => {
  it("lê valores em reais", () => {
    expect(lerValor("R$ 120.000,50")).toBe(120000.5);
    expect(lerValor("120000")).toBe(120000);
    expect(lerValor("120.000")).toBe(120000);
    expect(lerValor("1234.5")).toBe(1234.5);
    expect(lerValor("0")).toBeNull();
    expect(lerValor("abc")).toBeNull();
    expect(lerValor("")).toBeNull();
  });

  it("divide a taxa com quem indicou", () => {
    expect(dividirTaxa(100000, 1.5, 50)).toEqual({ taxa: 1500, parteIndicador: 750, parteVS: 750 });
    expect(dividirTaxa(3333.33, 5, 0)).toEqual({ taxa: 166.67, parteIndicador: 0, parteVS: 166.67 });
  });

  it("parado: aberto sem atualização há mais de 15 dias", () => {
    const agora = new Date("2026-12-20T12:00:00Z");
    expect(parado("em_contato", "2026-12-05T11:00:00Z", agora)).toBe(true);
    expect(parado("em_contato", "2026-12-05T13:00:00Z", agora)).toBe(false);
    expect(parado("fechado", "2026-01-01T00:00:00Z", agora)).toBe(false);
  });

  it("registro: quem indica escolhe o prestador; cliente de fora ou membro", () => {
    const r = lerNovoNegocio(fd({ cliente_nome: "Alfa", servico: "Crédito" }));
    expect(r.ok === false && r.erros.prestador).toBeTruthy();
    const ok = lerNovoNegocio(fd({ prestador: "p1", cliente_tipo: "externo", cliente_nome: " Alfa ", servico: "Crédito" }));
    expect(ok).toEqual({
      ok: true,
      dados: {
        prestadorId: "p1",
        clienteNome: "Alfa",
        clienteContato: "",
        servico: "Crédito",
        descricao: "",
        clienteMembroId: null,
      },
    });
    const id = "11111111-2222-3333-4444-555555555555";
    // Membro como cliente: nome vem do cadastro, contato só depois do aceite.
    const m = lerNovoNegocio(
      fd({ prestador: "p1", cliente_tipo: "membro", cliente_membro: id, cliente_contato: "ignorado", servico: "Crédito" }),
    );
    expect(m.ok && m.dados).toMatchObject({ clienteMembroId: id, clienteContato: "" });
    const semMembro = lerNovoNegocio(fd({ prestador: "p1", cliente_tipo: "membro", servico: "Crédito" }));
    expect(semMembro.ok === false && semMembro.erros.cliente_membro).toBeTruthy();
    const mesmo = lerNovoNegocio(fd({ prestador: id, cliente_tipo: "membro", cliente_membro: id, servico: "Crédito" }));
    expect(mesmo.ok === false && mesmo.erros.cliente_membro).toBeTruthy();
  });

  it("andamento: fechado exige valor e data até hoje; perdido exige motivo", () => {
    const hoje = "2026-12-20";
    const f = lerAndamento(fd({ status: "fechado", servico: "Crédito", valor_fechado: "", fechado_em: "2026-12-21" }), hoje);
    expect(f.ok === false && Object.keys(f.erros).sort()).toEqual(["fechado_em", "previsao_recebimento", "valor_fechado"]);
    const p = lerAndamento(fd({ status: "perdido", servico: "Crédito" }), hoje);
    expect(p.ok === false && p.erros.motivo_perda).toBeTruthy();
    const ok = lerAndamento(
      fd({
        status: "fechado",
        servico: "Crédito",
        valor_fechado: "100.000,00",
        fechado_em: "2026-12-20",
        previsao_recebimento: "2027-01-10",
        motivo_perda: "x",
      }),
      hoje,
    );
    expect(ok.ok && ok.dados).toMatchObject({
      valorFechado: 100000,
      fechadoEm: "2026-12-20",
      previsaoRecebimento: "2027-01-10",
      recorrente: false,
      percentualProposto: null,
      motivoPerda: null,
    });
    expect(lerAndamento(fd({ status: "xx" }), hoje).ok).toBe(false);
  });

  it("andamento: comissão diferenciada exige percentual e motivo; mensalidade é marcada", () => {
    const hoje = "2026-12-20";
    const base = {
      status: "fechado",
      servico: "Contabilidade",
      valor_fechado: "2.000",
      fechado_em: hoje,
      previsao_recebimento: "2027-01-05",
      recorrente: "sim",
      diferenciada: "sim",
    };
    const sem = lerAndamento(fd(base), hoje);
    expect(sem.ok === false && Object.keys(sem.erros).sort()).toEqual(["motivo_proposta", "percentual_proposto"]);
    const ok = lerAndamento(fd({ ...base, percentual_proposto: "8,5%", motivo_proposta: "Cliente grande" }), hoje);
    expect(ok.ok && ok.dados).toMatchObject({ recorrente: true, percentualProposto: 8.5, motivoProposta: "Cliente grande" });
    const reuniao = lerAndamento(fd({ status: "reuniao_marcada", servico: "x1", reuniao_em: "2026-12-28" }), hoje);
    expect(reuniao.ok && reuniao.dados.reuniaoEm).toBe("2026-12-28");
  });

  it("datas", () => {
    expect(hojeEmBrasilia(new Date("2026-12-21T02:00:00Z"))).toBe("2026-12-20");
    expect(dataBR("2026-12-05")).toBe("05/12/2026");
    expect(dataBR(null)).toBe("—");
  });
});
