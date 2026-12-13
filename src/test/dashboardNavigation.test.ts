import { describe, expect, it } from "vitest";
import { DASHBOARD_ROUTES, dashboardActiveItem } from "@/components/DashboardLayout";

describe("navegação de Equipamentos", () => {
  it("o item do menu abre a página de Equipamentos, não o Kanban de Leads", () => {
    expect(DASHBOARD_ROUTES.equipamentos).toBe("/equipamentos");
  });

  it("a página de Equipamentos mantém seu próprio item ativo e título", () => {
    expect(dashboardActiveItem("/equipamentos")).toBe("equipamentos");
  });
});

it("mantém a Academy ativa na barra lateral", () => {
  expect(DASHBOARD_ROUTES.academy).toBe("/academy");
  expect(dashboardActiveItem("/academy")).toBe("academy");
});
