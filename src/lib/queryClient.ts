import { QueryClient } from "@tanstack/react-query";

// Erros de permissão, validação ou "não encontrado" não melhoram com nova tentativa.
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  const e = error as { status?: number; code?: string; context?: { status?: number } } | null;
  const status = e?.status ?? e?.context?.status;
  if (typeof status === "number" && status >= 400 && status < 500 && status !== 408 && status !== 429) return false;
  // Códigos do PostgREST/Postgres para permissão (42501), JWT (PGRST3xx) e linha inexistente (PGRST116).
  if (typeof e?.code === "string" && (e.code === "42501" || e.code === "PGRST116" || e.code.startsWith("PGRST3"))) return false;
  return failureCount < 2;
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Dados considerados frescos por 30 s: trocar de aba ou de tela não refaz todas as consultas.
        staleTime: 30_000,
        retry: shouldRetryQuery,
      },
    },
  });
}
