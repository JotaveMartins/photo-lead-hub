// Filtros do kanban de leads: modelo, aplicação, ordenação e leitura/escrita na URL.
// Tudo roda no navegador sobre os leads já carregados.
import { addDays, endOfMonth, isBefore, isToday, startOfDay, startOfMonth, subDays } from "date-fns";
import { normalizeText, parseLocalDate } from "@/lib/utils";

export type EventoPeriodo = "all" | "este_mes" | "proximos_30" | "proximos_90" | "sem_data" | "passado";
export type FaixaValor = "all" | "sem_valor" | "ate_1500" | "1500_3000" | "3000_6000" | "acima_6000";
export type FiltroTarefa = "all" | "overdue" | "today" | "none";
export type FiltroResposta = "all" | "nao_lidas" | "sem_resposta_2d";
export type FiltroEntrada = "all" | "7d" | "30d";
export type OrdemLeads = "tarefa" | "evento" | "valor" | "recentes" | "ultima_mensagem";

export interface LeadFilters {
  busca: string;
  origens: string[];
  subcanais: string[];
  campanhas: string[];
  interesses: string[];
  evento: EventoPeriodo;
  valor: FaixaValor;
  tarefa: FiltroTarefa;
  resposta: FiltroResposta;
  entrada: FiltroEntrada;
  ordem: OrdemLeads;
}

export const EMPTY_FILTERS: LeadFilters = {
  busca: "",
  origens: [],
  subcanais: [],
  campanhas: [],
  interesses: [],
  evento: "all",
  valor: "all",
  tarefa: "all",
  resposta: "all",
  entrada: "all",
  ordem: "tarefa",
};

export const EVENTO_OPTIONS: { value: Exclude<EventoPeriodo, "all">; label: string }[] = [
  { value: "este_mes", label: "Este mês" },
  { value: "proximos_30", label: "Próximos 30 dias" },
  { value: "proximos_90", label: "Próximos 90 dias" },
  { value: "passado", label: "Já passou" },
  { value: "sem_data", label: "Sem data" },
];

export const VALOR_OPTIONS: { value: Exclude<FaixaValor, "all">; label: string }[] = [
  { value: "ate_1500", label: "Até R$ 1.500" },
  { value: "1500_3000", label: "R$ 1.500 a 3.000" },
  { value: "3000_6000", label: "R$ 3.000 a 6.000" },
  { value: "acima_6000", label: "Acima de R$ 6.000" },
  { value: "sem_valor", label: "Sem valor" },
];

export const TAREFA_OPTIONS: { value: Exclude<FiltroTarefa, "all">; label: string }[] = [
  { value: "overdue", label: "Tarefa atrasada" },
  { value: "today", label: "Tarefa para hoje" },
  { value: "none", label: "Sem tarefa" },
];

export const RESPOSTA_OPTIONS: { value: Exclude<FiltroResposta, "all">; label: string }[] = [
  { value: "nao_lidas", label: "Com mensagens não lidas" },
  { value: "sem_resposta_2d", label: "Sem mensagem há 2 dias" },
];

export const ENTRADA_OPTIONS: { value: Exclude<FiltroEntrada, "all">; label: string }[] = [
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
];

export const ORDEM_OPTIONS: { value: OrdemLeads; label: string }[] = [
  { value: "tarefa", label: "Próxima tarefa" },
  { value: "evento", label: "Data do evento" },
  { value: "valor", label: "Maior valor" },
  { value: "recentes", label: "Mais recentes" },
  { value: "ultima_mensagem", label: "Última mensagem" },
];

export interface FilterableLead {
  id: string;
  nome: string;
  whatsapp: string;
  city?: string | null;
  origem: string | null;
  subcanal?: string | null;
  campanha?: string | null;
  interesse: string | null;
  data_evento: string | null;
  valor: number | null;
  created_at: string;
  last_message_at: string | null;
}

export interface FilterableTask {
  lead_id: string | null;
  due_date: string;
}

export interface FilterContext {
  tasks: FilterableTask[];
  unreadByLead: Record<string, number>;
  now?: Date;
}

export type TaskState = "none" | "future" | "today" | "overdue";

export function leadTaskState(leadId: string, tasks: FilterableTask[], now = new Date()): TaskState {
  const own = tasks.filter((t) => t.lead_id === leadId);
  if (own.length === 0) return "none";
  const today = startOfDay(now);
  if (own.some((t) => isBefore(parseLocalDate(t.due_date), today))) return "overdue";
  if (own.some((t) => isToday(parseLocalDate(t.due_date)))) return "today";
  return "future";
}

function matchesEvento(dataEvento: string | null, filtro: EventoPeriodo, now: Date) {
  if (filtro === "all") return true;
  if (filtro === "sem_data") return !dataEvento;
  if (!dataEvento) return false;
  const d = parseLocalDate(dataEvento);
  const today = startOfDay(now);
  switch (filtro) {
    case "este_mes": return d >= startOfMonth(now) && d <= endOfMonth(now);
    case "proximos_30": return d >= today && d <= addDays(today, 30);
    case "proximos_90": return d >= today && d <= addDays(today, 90);
    case "passado": return d < today;
  }
}

function matchesValor(valor: number | null, filtro: FaixaValor) {
  if (filtro === "all") return true;
  const v = valor ?? 0;
  switch (filtro) {
    case "sem_valor": return v <= 0;
    case "ate_1500": return v > 0 && v <= 1500;
    case "1500_3000": return v > 1500 && v <= 3000;
    case "3000_6000": return v > 3000 && v <= 6000;
    case "acima_6000": return v > 6000;
  }
}

export function applyLeadFilters<T extends FilterableLead>(leads: T[], f: LeadFilters, ctx: FilterContext): T[] {
  const now = ctx.now ?? new Date();
  const q = normalizeText(f.busca.trim());
  const qDigits = f.busca.replace(/\D/g, "");
  return leads.filter((lead) => {
    if (q) {
      const hit = normalizeText(lead.nome).includes(q) ||
        normalizeText(lead.city).includes(q) ||
        (qDigits.length >= 3 && lead.whatsapp.replace(/\D/g, "").includes(qDigits));
      if (!hit) return false;
    }
    if (f.origens.length && !f.origens.includes(lead.origem ?? "")) return false;
    if (f.subcanais.length && !f.subcanais.includes(lead.subcanal ?? "")) return false;
    if (f.campanhas.length) {
      const c = normalizeText(lead.campanha);
      if (!c || !f.campanhas.some((sel) => normalizeText(sel) === c)) return false;
    }
    if (f.interesses.length && !f.interesses.includes(lead.interesse ?? "")) return false;
    if (!matchesEvento(lead.data_evento, f.evento, now)) return false;
    if (!matchesValor(lead.valor, f.valor)) return false;
    if (f.tarefa !== "all" && leadTaskState(lead.id, ctx.tasks, now) !== f.tarefa) return false;
    if (f.resposta === "nao_lidas" && !((ctx.unreadByLead[lead.id] ?? 0) > 0)) return false;
    if (f.resposta === "sem_resposta_2d") {
      if (!lead.last_message_at || new Date(lead.last_message_at) > subDays(now, 2)) return false;
    }
    if (f.entrada !== "all") {
      const dias = f.entrada === "7d" ? 7 : 30;
      if (new Date(lead.created_at) < subDays(now, dias)) return false;
    }
    return true;
  });
}

// Opções de campanha: nomes livres já usados pelos leads, sem duplicatas e sem vazios.
export function leadCampaignOptions<T extends FilterableLead>(leads: T[]): string[] {
  const seen = new Set<string>();
  leads.forEach((l) => {
    const c = (l.campanha ?? "").trim();
    if (c) seen.add(c);
  });
  return [...seen].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function sortLeads<T extends FilterableLead>(leads: T[], ordem: OrdemLeads, tasks: FilterableTask[]): T[] {
  const time = (s: string | null | undefined, fallback: number) => (s ? new Date(s).getTime() : fallback);
  const nextTask = (id: string) => {
    const ts = tasks.filter((t) => t.lead_id === id).map((t) => parseLocalDate(t.due_date).getTime());
    return ts.length ? Math.min(...ts) : Number.POSITIVE_INFINITY;
  };
  const sorted = [...leads];
  switch (ordem) {
    case "tarefa": return sorted.sort((a, b) => nextTask(a.id) - nextTask(b.id));
    case "evento": return sorted.sort((a, b) =>
      (a.data_evento ? parseLocalDate(a.data_evento).getTime() : Infinity) - (b.data_evento ? parseLocalDate(b.data_evento).getTime() : Infinity));
    case "valor": return sorted.sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0));
    case "recentes": return sorted.sort((a, b) => time(b.created_at, 0) - time(a.created_at, 0));
    case "ultima_mensagem": return sorted.sort((a, b) => time(b.last_message_at, 0) - time(a.last_message_at, 0));
  }
}

// Quantos filtros do painel estão ativos (busca e ordem não contam).
export function countActiveFilters(f: LeadFilters) {
  return f.origens.length + f.subcanais.length + f.campanhas.length + f.interesses.length +
    [f.evento, f.valor, f.tarefa, f.resposta, f.entrada].filter((v) => v !== "all").length;
}

export interface FilterChip { key: string; label: string; remove: (f: LeadFilters) => LeadFilters }

const labelOf = <V extends string>(opts: { value: V; label: string }[], v: V) => opts.find((o) => o.value === v)?.label ?? v;

export function activeFilterChips(f: LeadFilters): FilterChip[] {
  const chips: FilterChip[] = [];
  f.origens.forEach((o) => chips.push({ key: `origem:${o}`, label: `Canal: ${o}`, remove: (x) => ({ ...x, origens: x.origens.filter((v) => v !== o) }) }));
  f.subcanais.forEach((o) => chips.push({ key: `subcanal:${o}`, label: `Subcanal: ${o}`, remove: (x) => ({ ...x, subcanais: x.subcanais.filter((v) => v !== o) }) }));
  f.campanhas.forEach((o) => chips.push({ key: `campanha:${o}`, label: `Campanha: ${o}`, remove: (x) => ({ ...x, campanhas: x.campanhas.filter((v) => v !== o) }) }));
  f.interesses.forEach((o) => chips.push({ key: `interesse:${o}`, label: `Interesse: ${o}`, remove: (x) => ({ ...x, interesses: x.interesses.filter((v) => v !== o) }) }));
  if (f.evento !== "all") chips.push({ key: "evento", label: `Evento: ${labelOf(EVENTO_OPTIONS, f.evento)}`, remove: (x) => ({ ...x, evento: "all" }) });
  if (f.valor !== "all") chips.push({ key: "valor", label: `Valor: ${labelOf(VALOR_OPTIONS, f.valor)}`, remove: (x) => ({ ...x, valor: "all" }) });
  if (f.tarefa !== "all") chips.push({ key: "tarefa", label: labelOf(TAREFA_OPTIONS, f.tarefa), remove: (x) => ({ ...x, tarefa: "all" }) });
  if (f.resposta !== "all") chips.push({ key: "resposta", label: labelOf(RESPOSTA_OPTIONS, f.resposta), remove: (x) => ({ ...x, resposta: "all" }) });
  if (f.entrada !== "all") chips.push({ key: "entrada", label: `Entrou: ${labelOf(ENTRADA_OPTIONS, f.entrada).toLowerCase()}`, remove: (x) => ({ ...x, entrada: "all" }) });
  return chips;
}

// URL: só grava o que difere do padrão, para o link ficar curto.
const PARAM = { busca: "q", origens: "origem", subcanais: "subcanal", campanhas: "campanha", interesses: "interesse", evento: "evento", valor: "valor", tarefa: "tarefa", resposta: "resposta", entrada: "entrada", ordem: "ordem" } as const;
const LIST_SEP = "|";

const pick = <V extends string>(raw: string | null, allowed: readonly V[], fallback: V): V =>
  raw && (allowed as readonly string[]).includes(raw) ? (raw as V) : fallback;

export function filtersFromSearchParams(params: URLSearchParams): LeadFilters {
  const list = (k: string) => (params.get(k) ?? "").split(LIST_SEP).map((s) => s.trim()).filter(Boolean);
  return {
    busca: params.get(PARAM.busca) ?? "",
    origens: list(PARAM.origens),
    subcanais: list(PARAM.subcanais),
    campanhas: list(PARAM.campanhas),
    interesses: list(PARAM.interesses),
    evento: pick(params.get(PARAM.evento), ["all", ...EVENTO_OPTIONS.map((o) => o.value)], "all"),
    valor: pick(params.get(PARAM.valor), ["all", ...VALOR_OPTIONS.map((o) => o.value)], "all"),
    tarefa: pick(params.get(PARAM.tarefa), ["all", ...TAREFA_OPTIONS.map((o) => o.value)], "all"),
    resposta: pick(params.get(PARAM.resposta), ["all", ...RESPOSTA_OPTIONS.map((o) => o.value)], "all"),
    entrada: pick(params.get(PARAM.entrada), ["all", ...ENTRADA_OPTIONS.map((o) => o.value)], "all"),
    ordem: pick(params.get(PARAM.ordem), ORDEM_OPTIONS.map((o) => o.value), "tarefa"),
  };
}

export function writeFiltersToSearchParams(f: LeadFilters, base: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(base);
  Object.values(PARAM).forEach((k) => next.delete(k));
  if (f.busca.trim()) next.set(PARAM.busca, f.busca);
  if (f.origens.length) next.set(PARAM.origens, f.origens.join(LIST_SEP));
  if (f.subcanais.length) next.set(PARAM.subcanais, f.subcanais.join(LIST_SEP));
  if (f.campanhas.length) next.set(PARAM.campanhas, f.campanhas.join(LIST_SEP));
  if (f.interesses.length) next.set(PARAM.interesses, f.interesses.join(LIST_SEP));
  (["evento", "valor", "tarefa", "resposta", "entrada"] as const).forEach((k) => {
    if (f[k] !== "all") next.set(PARAM[k], f[k]);
  });
  if (f.ordem !== "tarefa") next.set(PARAM.ordem, f.ordem);
  return next;
}

// Visões salvas ficam no navegador, por conta.
export interface SavedView { name: string; filters: LeadFilters }

const viewsKey = (userId: string) => `crm:lead-views:${userId}`;

export function loadSavedViews(userId: string | null | undefined): SavedView[] {
  if (!userId || typeof localStorage === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(viewsKey(userId)) ?? "[]");
    return Array.isArray(raw)
      ? raw.filter((v) => v && typeof v.name === "string").map((v) => ({ name: v.name, filters: { ...EMPTY_FILTERS, ...v.filters } }))
      : [];
  } catch {
    return [];
  }
}

export function storeSavedViews(userId: string | null | undefined, views: SavedView[]) {
  if (!userId || typeof localStorage === "undefined") return;
  localStorage.setItem(viewsKey(userId), JSON.stringify(views));
}
