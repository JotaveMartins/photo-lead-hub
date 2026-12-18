import { describe, expect, it } from "vitest";
import { staleCutoff, waitingLabel, waitingTone } from "@/lib/attention";

const now = new Date("2026-12-18T12:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();

describe("Precisa de você agora", () => {
  it("mostra há quanto tempo a conversa espera", () => {
    expect(waitingLabel(ago(0), now)).toBe("agora");
    expect(waitingLabel(ago(15), now)).toBe("15 min");
    expect(waitingLabel(ago(180), now)).toBe("3 h");
    expect(waitingLabel(ago(60 * 24), now)).toBe("1 dia");
    expect(waitingLabel(ago(60 * 24 * 9), now)).toBe("9 dias");
    expect(waitingLabel(null, now)).toBe("");
  });
  it("destaca mais forte quanto maior a espera", () => {
    expect(waitingTone(ago(30), now)).toBe("normal");
    expect(waitingTone(ago(120), now)).toBe("warning");
    expect(waitingTone(ago(60 * 30), now)).toBe("urgent");
  });
  it("considera parado o lead sem movimento há 7 dias", () => {
    expect(staleCutoff(now)).toBe("2026-12-11T12:00:00.000Z");
  });
});

import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { createElement } from "react";

vi.mock("@/hooks/useEffectiveUserId", () => ({ useEffectiveUserId: () => "u1" }));
vi.mock("@/hooks/usePipelineStages", () => ({ usePipelineStages: () => ({ openStages: [{ id: "s1", name: "Proposta Enviada" }] }) }));
vi.mock("@/hooks/useLeadTasks", () => ({ useAllPendingTasks: () => ({ data: [{ id: "t1", title: "Ligar para Ana", due_date: "2020-01-01", lead_id: "l1", leads: { nome: "Ana" } }] }) }));
vi.mock("@/integrations/supabase/client", () => {
  const result = (table: string) => table === "inbox_conversations"
    ? { data: [{ id: "c1", contact_name: "Bruno", contact_number: "5511", last_message: "Qual o valor?", updated_at: new Date(Date.now() - 3 * 3600_000).toISOString() }], count: 4, error: null }
    : { data: [{ id: "l2", nome: "Carla", stage_id: "s1", updated_at: new Date(Date.now() - 10 * 86400_000).toISOString() }], count: 2, error: null };
  const q = (table: string): any => {
    const b: any = {};
    for (const m of ["select", "eq", "gt", "neq", "or", "order", "is", "in", "lt"]) b[m] = () => b;
    b.limit = async () => result(table);
    return b;
  };
  return { supabase: { from: q } };
});

describe("Cartão Precisa de você agora", () => {
  it("mostra conversas esperando, leads parados e tarefas atrasadas", async () => {
    const { default: AttentionCard } = await import("@/components/inicio/AttentionCard");
    render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(MemoryRouter, null, createElement(AttentionCard))));
    expect(await screen.findByText("Bruno")).toBeInTheDocument();
    expect(screen.getByText("3 h")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Esperando resposta/ })).toHaveTextContent("4");
    fireEvent.click(screen.getByRole("tab", { name: /Leads parados/ }));
    expect(await screen.findByText("Carla")).toBeInTheDocument();
    expect(screen.getByText("Proposta Enviada")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Tarefas atrasadas/ }));
    expect(screen.getByText("Ligar para Ana")).toBeInTheDocument();
  });
});
