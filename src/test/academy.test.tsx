import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { it, expect, vi, afterEach } from "vitest";
import Academy from "@/pages/Academy";

const failure = vi.hoisted(() => ({ table: "" }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "student" } }),
}));
vi.mock("@/hooks/useAccountAccess", () => ({
  useAccountAccess: () => ({ data: { status: "trial", allowed: true } }),
}));
vi.mock("@/components/DashboardLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard">{children}</div>
  ),
  DASHBOARD_ROUTES: { leads: "/leads" },
  DASHBOARD_TITLES: { leads: "Leads" },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: { from: () => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: "https://cdn/" + p } }) }) },
    rpc: () => ({ data: ["crm"] }),
    from: (table: string) => ({
      error: failure.table === table ? { code: "PGRST205" } : null,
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
            : table === "academy_settings"
              ? [{ banner: null }]
              : table === "academy_tracks"
                ? [{ module: "growth", name: "Termos primordiais", cover: "covers/a.png", position: 1 }]
            : ["leads", "agenda"].map((section) => ({
                section,
                id: section,
                title: "Tutorial " + section,
                track: "Início",
                module: "crm",
                due_days: 2,
                                video_url: "https://youtu.be/abcdefghijk",
                pdf: null,
                description: null,
              })).concat([
                {
                  section: "leads",
                  id: "draft",
                  title: "Aula em rascunho",
                  track: "Início",
                  module: "crm",
                  due_days: null,
                  video_url: null,
                  pdf: null,
                  description: null,
                  published: false,
                } as never,
              ]),
    }),
  },
}));
afterEach(cleanup);
it("filtra a seção, calcula o prazo na virada do ano e navega entre as aulas", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/academy?secao=leads"]}>
        <Academy />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect((await screen.findAllByText("Tutorial leads")).length).toBeGreaterThan(0);
  expect(screen.getByText("Aulas de Leads")).toBeInTheDocument();
  expect(screen.queryByText("Tutorial agenda")).toBeNull();
  expect(screen.queryByText("Aula em rascunho")).toBeNull();
  expect(screen.getByTitle("Tutorial leads")).toHaveAttribute(
    "src",
    expect.stringContaining("youtube-nocookie.com/embed/abcdefghijk"),
  );
  expect(screen.getByText(/Prazo 02\/01\/2027/)).toBeInTheDocument();
  expect(screen.getByText(/1 de 1 aulas/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Próxima aula" })).toBeDisabled();

  fireEvent.click(screen.getByText("Início da Academy"));
  // Vitrine: área liberada mostra o módulo com progresso, as outras aparecem bloqueadas com a capa.
  expect(await screen.findByRole("button", { name: "Início" })).toBeEnabled();
  expect(screen.getByText(/1 de 2 aulas concluídas/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Termos primordiais (bloqueado, falar com a Avanzo para liberar)" })).toBeEnabled();
  expect(screen.getAllByText(/Em breve. Os conteúdos/)).toHaveLength(3);
  expect(screen.getByText("Continuar de onde parei")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Início" }));
  // Abre na primeira aula pendente do módulo.
  expect(await screen.findByTitle("Tutorial agenda")).toBeInTheDocument();
  expect(screen.getByText(/Aula 1 de 2/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Aula anterior" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Próxima aula" }));
  expect(await screen.findByTitle("Tutorial leads")).toBeInTheDocument();
  expect(screen.getByText(/Aula 2 de 2/)).toBeInTheDocument();
});

it.each(["academy_progress", "academy_lessons"])(
  "mantém a navegação quando falta %s",
  async (table) => {
    failure.table = table;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Academy />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Configuração da Academy pendente",
    );
    expect(screen.getByTestId("dashboard")).toContainElement(
      screen.getByAltText("Avanzo Academy"),
    );
    if (table === "academy_progress") {
      expect(await screen.findByRole("button", { name: "Início" })).toHaveTextContent("2 aulas");
      expect(screen.queryByText(/aulas concluídas/)).toBeNull();
    }
    failure.table = "";
    fireEvent.click(screen.getByText("Tentar novamente"));
    expect(await screen.findByText(/1 de 2 aulas concluídas/)).toBeInTheDocument();
  },
);
