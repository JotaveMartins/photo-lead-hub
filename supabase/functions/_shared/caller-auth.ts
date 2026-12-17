// Identifica quem chamou uma Edge Function publicada com verify_jwt = false.
// Aceita apenas dois tipos de chamador:
// - usuário logado, identificado por um JWT verificado no Auth;
// - outra função do backend, que envia a chave de serviço (essa chave nunca vai para o frontend).
// Qualquer outra chamada (sem token, chave pública, token inválido) devolve null.

export type Caller =
  | { kind: "service" }
  | { kind: "user"; userId: string };

type AuthClient = {
  auth: { getClaims: (token: string) => Promise<{ data: any; error: any }> };
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: any }>;
};

function constantTimeEqual(a: string, b: string) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

export async function authenticateCaller(req: Request, client: AuthClient, serviceKey: string | undefined): Promise<Caller | null> {
  const header = req.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  if (serviceKey && constantTimeEqual(token, serviceKey)) return { kind: "service" };
  try {
    const { data, error } = await client.auth.getClaims(token);
    const claims = data?.claims;
    if (error || claims?.role !== "authenticated" || typeof claims?.sub !== "string" || !claims.sub) return null;
    return { kind: "user", userId: claims.sub };
  } catch {
    return null;
  }
}

// O dono da conta, o admin (impersonação) ou o backend podem agir sobre os dados de ownerId.
export async function canActFor(caller: Caller, ownerId: string, client: AuthClient): Promise<boolean> {
  if (caller.kind === "service") return true;
  if (caller.userId === ownerId) return true;
  const { data, error } = await client.rpc("has_role", { _user_id: caller.userId, _role: "admin" });
  return !error && data === true;
}
