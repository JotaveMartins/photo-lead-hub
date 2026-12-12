import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import AgendaCalendarView, { type CalendarEvent } from "@/components/agenda/AgendaCalendarView";

const today = new Date();
const at = (h: number) => { const d = new Date(today); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const events: CalendarEvent[] = [
  { id: "e1", titulo: "Formatura Medicina", data_evento: at(20), data_fim: at(23), responsavel_proprio: false, local: "Classic Hall", clientes: { nome: "Comissão 2026" }, services: null },
  { id: "e2", titulo: "Aniversário Laura", data_evento: at(15), data_fim: null, responsavel_proprio: true },
];

describe("AgendaCalendarView", () => {
  it("mostra os eventos do mês, abre o painel do evento e filtra por pessoa", () => {
    const onEdit = vi.fn();
    render(
      <AgendaCalendarView
        events={events}
        teamsByEvent={{ e1: [{ id: "m1", nome: "Marcos" }] }}
        teamMembers={[{ id: "m1", nome: "Marcos" }]}
        onEdit={onEdit}
        onCreate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    // grade do mês e painel do dia mostram os dois eventos
    expect(screen.getAllByText(/Formatura Medicina/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByText(/Formatura Medicina/)[0]);
    expect(screen.getByText("Classic Hall")).toBeInTheDocument();
    expect(screen.getAllByText("Marcos").length).toBe(2); // filtro e painel
    fireEvent.click(screen.getByRole("button", { name: /Editar/ }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }));

    // filtro "Eu mesmo" esconde o evento só do Marcos
    fireEvent.click(screen.getByText("Ver o dia inteiro"));
    fireEvent.click(screen.getByRole("checkbox", { name: /Eu mesmo/ }));
    expect(screen.queryAllByText(/Formatura Medicina/).length).toBe(0);
    expect(screen.getAllByText(/Aniversário Laura/).length).toBeGreaterThan(0);
  });
});
