import { describe, expect, it } from "vitest";
import { isWon, saleDate, toBiSale, type SaleLead } from "../../supabase/functions/_shared/bi-sales";

const lead = (extra: Partial<SaleLead> = {}): SaleLead => ({
  id: "l1", user_id: "u1", status: "Fechado Ganho", stage_id: null, valor: "1500.50",
  data_fechamento: null, data_entrada_fechado_ganho: "2026-12-11T02:30:00Z", origem: "Tráfego Pago", interesse: "Casamento", ...extra,
});

describe("vendas para o BI", () => {
  it("usa a etapa won quando o lead tem etapa personalizada", () => {
    const won = new Set(["s-won"]);
    expect(isWon(lead({ stage_id: "s-won", status: "Em andamento" }), won)).toBe(true);
    expect(isWon(lead({ stage_id: "s-outra" }), won)).toBe(false);
    expect(isWon(lead({ stage_id: null }), won)).toBe(true);
    expect(isWon(lead({ stage_id: null, status: "Fechado Perdido" }), won)).toBe(false);
  });

  it("data da venda no horário de Brasília, priorizando a data de fechamento", () => {
    expect(saleDate(lead())).toBe("2026-12-10");
    expect(saleDate(lead({ data_fechamento: "2026-12-01" }))).toBe("2026-12-01");
    expect(saleDate(lead({ data_entrada_fechado_ganho: null }))).toBeNull();
  });

  it("não envia nome nem telefone", () => {
    const s = toBiSale({ ...lead(), nome: "Fulana", whatsapp: "5561999999999" } as SaleLead);
    expect(s).toEqual({ lead_id: "l1", valor: 1500.5, won_on: "2026-12-10", origem: "Tráfego Pago", interesse: "Casamento" });
  });
});
