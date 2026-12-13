import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { it, expect, vi, afterEach } from "vitest";
import Academy from "@/pages/Academy";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "student" } }),
}));
vi.mock("@/hooks/useAccountAccess", () => ({
  useAccountAccess: () => ({ data: { status: "trial", allowed: true } }),
}));
vi.mock("@/components/DashboardLayout", () => ({
  DASHBOARD_ROUTES: { leads: "/leads" },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: { from: () => ({}) },
    rpc: () => ({ data: ["crm"] }),
    from: (table: string) => ({
      select() {
        return this;
      },
      order() {
        return this;
      },
      eq() {
        return this;
      },
      data:
        table === "academy_students"
          ? [{ project_start: "2026-12-31" }]
          : table === "academy_progress"
            ? [{ lesson_id: "leads" }]
            : ["leads", "agenda"].map((section) => ({
                section,
                id: section,
                title: "Tutorial " + section,
                track: "Início",
                module: "crm",
                due_days: 2,
              })),
    }),
  },
}));
afterEach(cleanup);
it("filtra a seção, calcula o prazo na virada do ano e mantém os outros módulos bloqueados", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/academy?secao=leads"]}>
        <Academy />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText("Tutorial leads");
  expect(screen.queryByText("Tutorial agenda")).toBeNull();
  expect(screen.getByText(/Prazo 02\/01\/2027/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Growth/ })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: /Comercial Assertivo/ }),
  ).toBeDisabled();
  expect(screen.getByText(/1 de 1 aulas/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Todos os módulos"));
  expect(screen.getByText("Tutorial agenda")).toBeInTheDocument();
  expect(screen.getByText(/1 de 2 aulas/)).toBeInTheDocument();
});
