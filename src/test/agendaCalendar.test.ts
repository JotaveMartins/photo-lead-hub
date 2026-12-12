import { describe, expect, it } from "vitest";
import { dayKey, eventsByDay, filterByPeople, monthGrid, weekDays } from "@/lib/agendaCalendar";

const ev = (id: string, data: string, eu = true) => ({ id, titulo: id, data_evento: data, data_fim: null, responsavel_proprio: eu });

describe("calendário da agenda", () => {
  it("dezembro de 2026 começa na segunda 30/11 e termina no domingo 03/01", () => {
    const grid = monthGrid(new Date(2026, 11, 15));
    expect(grid.length).toBe(35);
    expect(dayKey(grid[0])).toBe("2026-11-30");
    expect(dayKey(grid[34])).toBe("2027-01-03");
  });

  it("semana de segunda a domingo", () => {
    expect(weekDays(new Date(2026, 11, 12)).map(dayKey)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
  });

  it("agrupa por dia em ordem de horário", () => {
    const map = eventsByDay([ev("b", "2026-12-19T21:00:00"), ev("a", "2026-12-19T16:00:00"), ev("c", "2026-12-20T10:00:00")]);
    expect(map.get("2026-12-19")?.map((e) => e.id)).toEqual(["a", "b"]);
    expect(map.get("2026-12-20")?.map((e) => e.id)).toEqual(["c"]);
  });

  it("filtra por pessoa da equipe e por eu", () => {
    const events = [ev("meu", "2026-12-19T10:00:00"), ev("marcos", "2026-12-19T12:00:00", false), ev("ninguem", "2026-12-19T14:00:00", false)];
    const teams = { marcos: [{ id: "m1" }] };
    expect(filterByPeople(events, [], teams).length).toBe(3);
    expect(filterByPeople(events, ["eu"], teams).map((e) => e.id)).toEqual(["meu"]);
    expect(filterByPeople(events, ["m1"], teams).map((e) => e.id)).toEqual(["marcos"]);
  });
});
