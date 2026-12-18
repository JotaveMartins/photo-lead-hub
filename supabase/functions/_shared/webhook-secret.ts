// Confere o segredo de um webhook externo (Asaas, Autentique).
// O segredo pode vir em um header (ex.: asaas-access-token) ou no parâmetro ?token= da URL.
// Sem o segredo configurado no backend, o webhook fica fechado: ninguém consegue
// marcar cobranças como pagas ou contratos como assinados sem a chave.
import { createHash, timingSafeEqual } from "node:crypto";

export function hasValidWebhookSecret(req: Request, envName: string, headerName?: string): boolean {
  const expected = Deno.env.get(envName);
  if (!expected) return false;
  const provided = (headerName ? req.headers.get(headerName) : null) ?? new URL(req.url).searchParams.get("token") ?? "";
  if (!provided) return false;
  const digest = (v: string) => createHash("sha256").update(v, "utf8").digest();
  return timingSafeEqual(digest(provided), digest(expected));
}
