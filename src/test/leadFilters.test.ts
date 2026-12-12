import { describe, expect, it } from "vitest";
import {
  activeFilterChips, applyLeadFilters, countActiveFilters, EMPTY_FILTERS, filtersFromSearchParams,
  leadCampaignOptions, sortLeads, writeFiltersToSearchParams, type FilterableLead, type LeadFilters,
} from "@/lib/leadFilters";

const NOW = new Date(2026, 11, 12, 15, 0); // 12/12/2026 15h
const lead = (id: string, extra: Partial<FilterableLead> = {}): FilterableLead => ({
  id, nome: `Lead ${id}`, whatsapp: "5581999990000", city: null, origem: null, interesse: null,
  data_evento: null, valor: null, created_at: "2026-10-01T12:00:00Z", last_message_at: null, ...extra,
});
const f = (patch: Partial<LeadFilters>): LeadFilters => ({ ...EMPTY_FILTERS, ...patch });
const run = (leads: FilterableLead[], filters: LeadFilters, tasks = [] as { lead_id: string; due_date: string }[], unread = {}) =>
  applyLeadFilters(leads, filters, { tasks, unreadByLead: unread, now: NOW }).map((l) => l.id);

describe("applyLeadFilters", () => {
  it("sem filtros devolve todos", () => {
    expect(run([lead("a"), lead("b")], EMPTY_FILTERS)).toEqual(["a", "b"]);
  });

  it("busca por nome sem acento, cidade e parte do WhatsApp", () => {
    const leads = [lead("a", { nome: "Conceição" }), lead("b", { city: "Olinda" }), lead("c", { whatsapp: "5581988887777" })];
    expect(run(leads, f({ busca: "conceicao" }))).toEqual(["a"]);
    expect(run(leads, f({ busca: "olin" }))).toEqual(["b"]);
    expect(run(leads, f({ busca: "8888-7777" }))).toEqual(["c"]);
  });

  it("canal e interesse aceitam vários valores", () => {
    const leads = [lead("a", { origem: "Instagram" }), lead("b", { origem: "Google" }), lead("c", { origem: "Site" })];
    expect(run(leads, f({ origens: ["Instagram", "Site"] }))).toEqual(["a", "c"]);
  });

  it("subcanal separa Meta Ads de Google Ads dentro de Tráfego Pago", () => {
    const leads = [
      lead("meta", { origem: "Tráfego Pago", subcanal: "Meta Ads" }),
      lead("google", { origem: "Tráfego Pago", subcanal: "Google Ads" }),
      lead("sem_subcanal", { origem: "Tráfego Pago" }),
    ];
    expect(run(leads, f({ subcanais: ["Meta Ads"] }))).toEqual(["meta"]);
    expect(run(leads, f({ subcanais: ["Google Ads"] }))).toEqual(["google"]);
  });

  it("campanha filtra por nome, ignora acento e maiúsculas, e descarta leads sem campanha", () => {
    const leads = [
      lead("a", { campanha: "Casamento João" }),
      lead("b", { campanha: "casamento joao" }),
      lead("c", { campanha: "Aniversário Ana" }),
      lead("d"),
    ];
    expect(run(leads, f({ campanhas: ["Casamento João"] }))).toEqual(["a", "b"]);
    expect(run(leads, f({ campanhas: ["Aniversário Ana", "Casamento João"] }))).toEqual(["a", "b", "c"]);
  });

  it("campanha junto com canal e subcanal", () => {
    const leads = [
      lead("meta_a", { origem: "Tráfego Pago", subcanal: "Meta Ads", campanha: "Noivas 2027" }),
      lead("meta_b", { origem: "Tráfego Pago", subcanal: "Meta Ads", campanha: "Outra" }),
      lead("google_a", { origem: "Tráfego Pago", subcanal: "Google Ads", campanha: "Noivas 2027" }),
    ];
    expect(run(leads, f({ campanhas: ["Noivas 2027"] }))).toEqual(["meta_a", "google_a"]);
    expect(run(leads, f({ subcanais: ["Meta Ads"], campanhas: ["Noivas 2027"] }))).toEqual(["meta_a"]);
  });

  it("leadCampaignOptions lista campanhas usadas, sem duplicatas, sem vazias e em ordem", () => {
    const leads = [
      lead("a", { campanha: "Zzz Festa" }),
      lead("b", { campanha: "  Casamento João  " }),
      lead("c", { campanha: "Zzz Festa" }),
      lead("d", { campanha: "   " }),
      lead("e", { campanha: null }),
      lead("f"),
    ];
    expect(leadCampaignOptions(leads)).toEqual(["Casamento João", "Zzz Festa"]);
  });

  it("data do evento", () => {
    const leads = [
      lead("hoje", { data_evento: "2026-12-12" }), lead("fim_mes", { data_evento: "2026-12-31" }),
      lead("fev", { data_evento: "2027-02-20" }), lead("passou", { data_evento: "2026-11-01" }), lead("sem"),
    ];
    expect(run(leads, f({ evento: "este_mes" }))).toEqual(["hoje", "fim_mes"]);
    expect(run(leads, f({ evento: "proximos_30" }))).toEqual(["hoje", "fim_mes"]);
    expect(run(leads, f({ evento: "proximos_90" }))).toEqual(["hoje", "fim_mes", "fev"]);
    expect(run(leads, f({ evento: "passado" }))).toEqual(["passou"]);
    expect(run(leads, f({ evento: "sem_data" }))).toEqual(["sem"]);
  });

  it("faixas de valor", () => {
    const leads = [lead("0"), lead("1500", { valor: 1500 }), lead("2000", { valor: 2000 }), lead("9000", { valor: 9000 })];
    expect(run(leads, f({ valor: "sem_valor" }))).toEqual(["0"]);
    expect(run(leads, f({ valor: "ate_1500" }))).toEqual(["1500"]);
    expect(run(leads, f({ valor: "1500_3000" }))).toEqual(["2000"]);
    expect(run(leads, f({ valor: "acima_6000" }))).toEqual(["9000"]);
  });

  it("tarefas, conversa e entrada", () => {
    const leads = [
      lead("atrasada", { last_message_at: "2026-12-12T10:00:00Z" }),
      lead("hoje", { created_at: "2026-12-10T12:00:00Z" }),
      lead("parado", { last_message_at: "2026-12-05T10:00:00Z" }),
    ];
    const tasks = [{ lead_id: "atrasada", due_date: "2026-12-10" }, { lead_id: "hoje", due_date: "2026-12-12" }];
    expect(run(leads, f({ tarefa: "overdue" }), tasks)).toEqual(["atrasada"]);
    expect(run(leads, f({ tarefa: "none" }), tasks)).toEqual(["parado"]);
    expect(run(leads, f({ resposta: "sem_resposta_2d" }), tasks)).toEqual(["parado"]);
    expect(run(leads, f({ resposta: "nao_lidas" }), tasks, { hoje: 2 })).toEqual(["hoje"]);
    expect(run(leads, f({ entrada: "7d" }), tasks)).toEqual(["hoje"]);
  });
});

describe("sortLeads", () => {
  const leads = [
    lead("a", { valor: 100, data_evento: "2027-01-10", created_at: "2026-12-01T00:00:00Z" }),
    lead("b", { valor: 900, data_evento: "2026-12-20", created_at: "2026-12-10T00:00:00Z" }),
    lead("c", { valor: null, data_evento: null, created_at: "2026-11-01T00:00:00Z" }),
  ];
  it("ordena por evento, valor e mais recentes", () => {
    expect(sortLeads(leads, "evento", []).map((l) => l.id)).toEqual(["b", "a", "c"]);
    expect(sortLeads(leads, "valor", []).map((l) => l.id)).toEqual(["b", "a", "c"]);
    expect(sortLeads(leads, "recentes", []).map((l) => l.id)).toEqual(["b", "a", "c"]);
  });
});

describe("URL e chips", () => {
  it("ida e volta pela URL preserva os filtros e outros parâmetros", () => {
    const filters = f({ busca: "ana", origens: ["Instagram", "Tráfego Pago"], subcanais: ["Meta Ads"], campanhas: ["Noivas 2027", "Casamento João"], evento: "proximos_90", valor: "acima_6000", ordem: "valor" });
    const params = writeFiltersToSearchParams(filters, new URLSearchParams("open=123"));
    expect(params.get("open")).toBe("123");
    expect(params.get("campanha")).toBe("Noivas 2027|Casamento João");
    expect(filtersFromSearchParams(params)).toEqual(filters);
  });

  it("ignora valores inválidos na URL", () => {
    expect(filtersFromSearchParams(new URLSearchParams("evento=amanha&ordem=xyz"))).toEqual(EMPTY_FILTERS);
  });

  it("conta e remove chips", () => {
    const filters = f({ origens: ["Site"], tarefa: "overdue" });
    expect(countActiveFilters(filters)).toBe(2);
    const chips = activeFilterChips(filters);
    expect(chips.map((c) => c.label)).toEqual(["Canal: Site", "Tarefa atrasada"]);
    expect(chips[0].remove(filters).origens).toEqual([]);
  });

  it("chip de campanha conta e remove sozinha", () => {
    const filters = f({ campanhas: ["Noivas 2027", "Casamento João"] });
    expect(countActiveFilters(filters)).toBe(2);
    const chips = activeFilterChips(filters);
    expect(chips.map((c) => c.label)).toEqual(["Campanha: Noivas 2027", "Campanha: Casamento João"]);
    expect(chips[0].remove(filters).campanhas).toEqual(["Casamento João"]);
  });
});
