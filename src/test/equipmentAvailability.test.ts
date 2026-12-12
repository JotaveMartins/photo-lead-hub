import { describe, expect, it } from "vitest";
import { availability, dayCells, eventWindow, type Alocacao, type Equipamento } from "@/lib/equipmentAvailability";

const cabine: Equipamento = { id: "cab", nome: "Cabine 360", categoria: "Cabines", quantidade: 2, montagem_min: 120, desmontagem_min: 60 };
const aloc = (id: string, inicio: string, fim: string, extra: Partial<Alocacao> = {}): Alocacao => ({
  id, equipamento_id: "cab", event_id: "ev", quantidade: 1, inicio, fim, situacao: "reservado", ...extra,
});

describe("disponibilidade de equipamentos", () => {
  const formatura = aloc("a1", "2026-12-19T20:00:00-03:00", "2026-12-20T04:00:00-03:00");

  it("conta a montagem antes e a desmontagem depois", () => {
    expect(availability(cabine, [formatura], new Date("2026-12-19T18:30:00-03:00"), new Date("2026-12-19T19:00:00-03:00")).emUso).toBe(1);
    expect(availability(cabine, [formatura], new Date("2026-12-20T04:30:00-03:00"), new Date("2026-12-20T06:00:00-03:00")).emUso).toBe(1);
    expect(availability(cabine, [formatura], new Date("2026-12-20T05:30:00-03:00"), new Date("2026-12-20T06:00:00-03:00")).emUso).toBe(0);
  });

  it("ignora a própria alocação ao editar", () => {
    const r = availability(cabine, [formatura], new Date("2026-12-19T20:00:00-03:00"), new Date("2026-12-19T23:00:00-03:00"), "a1");
    expect(r).toEqual({ emUso: 0, disponivel: 2 });
  });

  it("marca o dia com o estado certo", () => {
    const days = [new Date(2026, 11, 18), new Date(2026, 11, 19), new Date(2026, 11, 22)];
    const allocations = [
      formatura,
      aloc("a2", "2026-12-19T18:00:00-03:00", "2026-12-19T23:00:00-03:00"),
      aloc("a3", "2026-12-19T15:00:00-03:00", "2026-12-19T16:00:00-03:00"),
      aloc("m1", "2026-12-22T08:00:00-03:00", "2026-12-22T18:00:00-03:00", { situacao: "manutencao", event_id: null }),
    ];
    expect(dayCells(cabine, allocations, days).map((c) => c.state)).toEqual(["livre", "conflito", "manutencao"]);
    expect(dayCells(cabine, [aloc("p", "2026-12-18T10:00:00-03:00", "2026-12-18T12:00:00-03:00", { situacao: "pre_reserva" })], days)[0].state).toBe("pre_reserva");
  });

  it("evento sem fim dura 4 horas", () => {
    const w = eventWindow({ data_evento: "2026-12-19T20:00:00-03:00", data_fim: null });
    expect((w.end.getTime() - w.start.getTime()) / 3_600_000).toBe(4);
  });
});
