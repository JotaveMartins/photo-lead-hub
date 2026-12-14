import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LgpdConsentGate from "@/components/account/LgpdConsentGate";
import { TERMS_VERSION } from "@/lib/lgpdTerms";

const state = vi.hoisted(() => ({
  rows: [] as unknown[],
  error: null as null | { code: string },
  inserted: [] as unknown[],
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        limit: async () => ({ data: state.error ? null : state.rows, error: state.error }),
        insert: async (row: unknown) => {
          state.inserted.push(row);
          return { error: null };
        },
      };
      return chain;
    },
  },
}));

const renderGate = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <LgpdConsentGate />
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  localStorage.setItem("crm_welcome_seen_u1", "true");
  state.rows = [];
  state.error = null;
  state.inserted = [];
});
afterEach(cleanup);

it("exige o aceite dos termos e grava a autorização de cases separada", async () => {
  renderGate();
  const accept = await screen.findByRole("button", { name: "Aceitar e continuar" });
  expect(accept).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Aceito os termos" }));
  fireEvent.click(accept);
  await waitFor(() => expect(state.inserted).toHaveLength(1));
  expect(state.inserted[0]).toMatchObject({
    terms_version: TERMS_VERSION,
    accepted_terms: true,
    marketing_consent: false,
  });
});

it("não pede de novo quando a versão vigente já foi aceita", async () => {
  state.rows = [{ terms_version: TERMS_VERSION, marketing_consent: true, accepted_at: "2026-12-14T10:00:00Z" }];
  renderGate();
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.queryByText("Termos de uso e privacidade")).toBeNull();
});

it("pede de novo quando os termos mudam de versão", async () => {
  state.rows = [{ terms_version: "2020-01-01", marketing_consent: true, accepted_at: "2020-01-01T10:00:00Z" }];
  renderGate();
  expect(await screen.findByText("Termos de uso e privacidade")).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Autorizo uso em cases e anúncios" })).toBeChecked();
});

it("não bloqueia ninguém se a tabela ainda não existir", async () => {
  state.error = { code: "PGRST205" };
  renderGate();
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.queryByText("Termos de uso e privacidade")).toBeNull();
});
