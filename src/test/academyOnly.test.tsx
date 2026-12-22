import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import AccountAccessGate from "@/components/account/AccountAccessGate";
import NewStudentDialog from "@/components/academy/NewStudentDialog";
import { accountAccessSchema, crmUnlockUrl } from "@/lib/accountAccess";
import { describeAccount, directoryMatches, isActiveCustomer } from "@/lib/accountSegments";

const mocks = vi.hoisted(() => ({ create: vi.fn(), manage: vi.fn(), upsert: vi.fn(), access: {} as Record<string, unknown> }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "student" }, signOut: vi.fn() }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: false, isTester: false, hasEstudio: false }) }));
vi.mock("@/hooks/useAccountAccess", () => ({
  useAccountAccess: () => ({ data: mocks.access }),
  useManageAccountAccess: () => ({ mutateAsync: mocks.manage }),
}));
vi.mock("@/hooks/useAdminUsers", () => ({ useAdminUsers: () => ({ createUser: { mutateAsync: mocks.create } }) }));
vi.mock("@/contexts/ImpersonationContext", () => ({ useImpersonation: () => ({ isImpersonating: false }) }));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = { data: [], error: null };
  for (const m of ["select", "eq", "neq", "not", "is", "in", "or", "gt", "gte", "lte", "lt", "order", "limit", "range", "maybeSingle"]) q[m] = () => q;
  return {
    supabase: {
      from: () => ({ ...q, upsert: mocks.upsert }),
      rpc: () => q,
      channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
      removeChannel: () => undefined,
      auth: { getUser: async () => ({ data: { user: { id: "student" } } }) },
    },
  };
});

const student = accountAccessSchema.parse({
  user_id: "student", status: "academy", mode: "academy", allowed: false, plan: null,
  trial_started_at: null, expires_at: null, server_now: "2026-12-22T12:00:00Z", days_remaining: 0,
});
const wrap = (ui: React.ReactNode, path = "/") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TooltipProvider><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></TooltipProvider>
    </QueryClientProvider>,
  );
const routes = (
  <Routes>
    <Route path="/academy" element={<p>Vitrine da Academy</p>} />
    <Route path="*" element={<AccountAccessGate><p>CRM privado</p></AccountAccessGate>} />
  </Routes>
);

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.clearAllMocks();
  mocks.access = student;
  localStorage.setItem("crm_welcome_seen_student", "true");
  mocks.create.mockResolvedValue({ user: { id: "new", email: "ana@example.test" }, password: "Senha123" });
  mocks.manage.mockResolvedValue({});
  mocks.upsert.mockResolvedValue({ data: null, error: null });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("aluno só da Academy", () => {
  it("cai na Academy depois do login", () => {
    wrap(routes, "/inicio");
    expect(screen.getByText("Vitrine da Academy")).toBeInTheDocument();
  });

  it("vê o menu do CRM com cadeado e o convite para assinar, nunca a tela", () => {
    wrap(routes, "/leads");
    expect(screen.queryByText("CRM privado")).toBeNull();
    expect(screen.getByText("Leads: disponível no Avanzo CRM")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Falar com a equipe" })).toHaveAttribute("href", crmUnlockUrl("Leads"));
    expect(screen.getByRole("button", { name: "Avanzo Academy" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Início/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Agenda (bloqueado)" }));
    expect(screen.getByText("Agenda: disponível no Avanzo CRM")).toBeInTheDocument();
  });

  it("não conta como cliente nem como teste grátis", () => {
    const account = describeAccount({ userId: "student", access: student });
    expect(account.segment).toBe("students");
    expect(isActiveCustomer(account)).toBe(false);
    expect(directoryMatches(account, { segment: "students", status: "active" })).toBe(true);
    expect(directoryMatches(account, { segment: "customers", status: "active" })).toBe(false);
  });

  it("cadastro que falha na liberação continua de onde parou, sem criar outra conta", async () => {
    const created = vi.fn();
    mocks.manage.mockRejectedValueOnce(new Error("Ação inválida"));
    wrap(<NewStudentDialog open onOpenChange={() => undefined} onCreated={created} />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText("E-mail *"), { target: { value: "ana@example.test" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Growth" }));
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar aluno" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A conta foi criada");
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Senha123")).toBeInTheDocument();
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.manage).toHaveBeenCalledWith(expect.objectContaining({ userId: "new", action: "grant_academy" }));
    expect(mocks.upsert).toHaveBeenCalledWith({ user_id: "new", modules: ["crm", "comercial", "marketing", "financas"], project_start: null });
    await waitFor(() => expect(created).toHaveBeenCalledWith("new"));
  });
});
