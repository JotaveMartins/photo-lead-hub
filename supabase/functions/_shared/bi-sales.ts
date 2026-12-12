// Regras das vendas enviadas ao BI Avanzo: o que conta como venda e qual a data dela.
// Não envia dados pessoais do lead (nome, telefone): só id, valor, data, origem e interesse.

export type SaleLead = {
  id: string;
  user_id: string;
  status: string | null;
  stage_id: string | null;
  valor: number | string | null;
  data_fechamento: string | null;
  data_entrada_fechado_ganho: string | null;
  origem: string | null;
  interesse: string | null;
};

export type BiSale = { lead_id: string; valor: number | null; won_on: string; origem: string | null; interesse: string | null };

/** Venda = lead em etapa com papel "won" ou, sem etapa personalizada, com status Fechado Ganho. */
export function isWon(lead: SaleLead, wonStageIds: Set<string>): boolean {
  if (lead.stage_id) return wonStageIds.has(lead.stage_id);
  return lead.status === "Fechado Ganho";
}

/** Data da venda: data de fechamento informada ou, se vazia, o dia (horário de Brasília) em que entrou em Fechado Ganho. */
export function saleDate(lead: SaleLead): string | null {
  if (lead.data_fechamento && /^\d{4}-\d{2}-\d{2}$/.test(lead.data_fechamento)) return lead.data_fechamento;
  if (!lead.data_entrada_fechado_ganho) return null;
  const d = new Date(lead.data_entrada_fechado_ganho);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function toBiSale(lead: SaleLead): BiSale | null {
  const won_on = saleDate(lead);
  if (!won_on) return null;
  const v = lead.valor == null ? null : Number(lead.valor);
  return {
    lead_id: lead.id,
    valor: v != null && Number.isFinite(v) ? Math.round(v * 100) / 100 : null,
    won_on,
    origem: lead.origem ? String(lead.origem).slice(0, 80) : null,
    interesse: lead.interesse ? String(lead.interesse).slice(0, 120) : null,
  };
}
