// Montagem do calendário da agenda: grade do mês, semana e agrupamento de eventos por dia.
import { addDays, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from "date-fns";

export interface AgendaEvent {
  id: string;
  titulo: string;
  data_evento: string;
  data_fim: string | null;
  responsavel_proprio: boolean | null;
}

const WEEK = { weekStartsOn: 1 as const };

export const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

/** Dias da grade do mês, de segunda a domingo, cobrindo semanas inteiras. */
export function monthGrid(cursor: Date): Date[] {
  const start = startOfWeek(startOfMonth(cursor), WEEK);
  const end = endOfWeek(endOfMonth(cursor), WEEK);
  const days: Date[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days;
}

export function weekDays(cursor: Date): Date[] {
  const start = startOfWeek(cursor, WEEK);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Eventos agrupados pelo dia de início, em ordem de horário. */
export function eventsByDay<T extends AgendaEvent>(events: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  [...events]
    .sort((a, b) => new Date(a.data_evento).getTime() - new Date(b.data_evento).getTime())
    .forEach((e) => {
      const k = dayKey(new Date(e.data_evento));
      map.set(k, [...(map.get(k) ?? []), e]);
    });
  return map;
}

/**
 * Filtro por pessoa: "eu" mostra eventos em que o dono é responsável;
 * ids da equipe mostram eventos com aquela pessoa. Sem seleção, mostra tudo.
 */
export function filterByPeople<T extends AgendaEvent>(events: T[], selected: string[], teamsByEvent: Record<string, { id: string }[]>): T[] {
  if (!selected.length) return events;
  return events.filter((e) => {
    if (selected.includes("eu") && e.responsavel_proprio !== false) return true;
    return (teamsByEvent[e.id] ?? []).some((m) => selected.includes(m.id));
  });
}
