// Regras de disponibilidade de equipamentos, iguais às da função SQL equipamentos_disponiveis:
// uma alocação ocupa o equipamento de (início - montagem) até (fim + desmontagem), e tudo
// que encosta na janela consultada conta como em uso.
import { addDays, addHours, startOfDay } from "date-fns";

export type Situacao = "pre_reserva" | "reservado" | "manutencao";

export interface Equipamento {
  id: string;
  nome: string;
  categoria: string | null;
  quantidade: number;
  montagem_min: number;
  desmontagem_min: number;
}

export interface Alocacao {
  id: string;
  equipamento_id: string;
  event_id: string | null;
  quantidade: number;
  inicio: string;
  fim: string;
  situacao: Situacao | string;
}

export const SITUACAO_LABEL: Record<Situacao, string> = {
  pre_reserva: "Pré-reserva",
  reservado: "Reservado",
  manutencao: "Manutenção",
};

const ms = (min: number) => min * 60_000;

export function occupiedWindow(a: Pick<Alocacao, "inicio" | "fim">, e: Pick<Equipamento, "montagem_min" | "desmontagem_min">) {
  return {
    start: new Date(a.inicio).getTime() - ms(e.montagem_min),
    end: new Date(a.fim).getTime() + ms(e.desmontagem_min),
  };
}

export function overlapping(e: Equipamento, allocations: Alocacao[], start: Date, end: Date, ignoreId?: string) {
  const s = start.getTime();
  const f = end.getTime();
  return allocations.filter((a) => {
    if (a.equipamento_id !== e.id || a.id === ignoreId) return false;
    const w = occupiedWindow(a, e);
    return w.start < f && w.end > s;
  });
}

export function availability(e: Equipamento, allocations: Alocacao[], start: Date, end: Date, ignoreId?: string) {
  const emUso = overlapping(e, allocations, start, end, ignoreId).reduce((sum, a) => sum + a.quantidade, 0);
  return { emUso, disponivel: Math.max(e.quantidade - emUso, 0) };
}

export type CellState = "livre" | "pre_reserva" | "reservado" | "manutencao" | "conflito";

export interface DayCell {
  day: Date;
  state: CellState;
  emUso: number;
  allocations: Alocacao[];
}

export function dayCells(e: Equipamento, allocations: Alocacao[], days: Date[]): DayCell[] {
  return days.map((day) => {
    const start = startOfDay(day);
    const list = overlapping(e, allocations, start, addDays(start, 1));
    const emUso = list.reduce((sum, a) => sum + a.quantidade, 0);
    let state: CellState = "livre";
    if (list.length) {
      if (emUso > e.quantidade) state = "conflito";
      else if (list.some((a) => a.situacao === "manutencao")) state = "manutencao";
      else if (list.every((a) => a.situacao === "pre_reserva")) state = "pre_reserva";
      else state = "reservado";
    }
    return { day: start, state, emUso, allocations: list };
  });
}

// Janela de um evento da agenda. Sem horário de fim, considera 4 horas.
export function eventWindow(ev: { data_evento: string; data_fim: string | null }) {
  const start = new Date(ev.data_evento);
  const end = ev.data_fim && new Date(ev.data_fim) > start ? new Date(ev.data_fim) : addHours(start, 4);
  return { start, end };
}
