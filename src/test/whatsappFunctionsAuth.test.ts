import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { TextEncoder, TextDecoder } from "node:util";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import * as aiPrompt from "../../supabase/functions/_shared/ai-prompt";
import * as whatsappCloud from "../../supabase/functions/_shared/whatsapp-cloud";
import * as aiConversation from "../../supabase/functions/_shared/ai-conversation";

// Roda os handlers reais de send-whatsapp-message e ai-reply com banco e Evolution falsos.
// Nada real é chamado nem enviado.
const SERVICE_KEY = "test-service-key";
const OWNER = "owner-user";
const OTHER = "other-user";
const ADMIN = "admin-user";
const ENV: Record<string, string> = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  SUPABASE_ANON_KEY: "public-anon-key",
};
const transpile = (path: string) =>
  ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

function loadCallerAuth() {
  const exports: Record<string, unknown> = {};
  runInNewContext(transpile(join(process.cwd(), "supabase/functions/_shared/caller-auth.ts")), { exports, TextEncoder });
  return exports;
}

const TABLES: Record<string, Record<string, unknown>> = {
  whatsapp_instances: { id: "inst-1", user_id: OWNER, name: "inst", base_url: "https://evo.test", api_key: "k" },
  leads: { id: "lead-1", user_id: OWNER, whatsapp: "5581999999999" },
  inbox_conversations: { id: "conv-1", user_id: OWNER, status: "open", contact_number: "5581999999999" },
};

function fakeClient() {
  const query = (table: string) => {
    const row = TABLES[table] ?? null;
    const q: any = {
      select: () => q, eq: () => q, is: () => q, order: () => q, limit: () => q,
      single: async () => ({ data: row, error: row ? null : { message: "not found" } }),
      maybeSingle: async () => ({ data: row, error: null }),
      insert: async () => ({ data: null, error: null }),
      update: () => q,
      then: (r: (v: unknown) => void) => r({ data: row ? [row] : [], error: null }),
    };
    return q;
  };
  return {
    from: vi.fn(query),
    auth: {
      getClaims: async (token: string) => {
        const sub = { "owner-jwt": OWNER, "other-jwt": OTHER, "admin-jwt": ADMIN }[token];
        return sub ? { data: { claims: { role: "authenticated", sub } }, error: null } : { data: null, error: { message: "bad" } };
      },
    },
    rpc: async (_fn: string, args: { _user_id: string }) => ({ data: args._user_id === ADMIN, error: null }),
  };
}

function loadFunction(name: string, fetchMock: (...args: any[]) => Promise<Response>) {
  const code = transpile(join(process.cwd(), "supabase/functions", name, "index.ts"));
  let handler: (req: Request) => Promise<Response>;
  const client = fakeClient();
  runInNewContext(code, {
    exports: {},
    require: (mod: string) =>
      mod.includes("account-access.ts") ? { inactiveCrmResponse: async () => null }
        : mod.includes("caller-auth.ts") ? loadCallerAuth()
        : mod.includes("ai-prompt.ts") ? aiPrompt
        : mod.includes("whatsapp-cloud.ts") ? whatsappCloud
        : mod.includes("ai-conversation.ts") ? aiConversation
        : { createClient: () => client },
    Deno: { env: { get: (key: string) => ENV[key] }, serve: (fn: typeof handler) => { handler = fn; } },
    fetch: fetchMock, Request, Response, URL, URLSearchParams, TextEncoder, TextDecoder, JSON,
    console: { error: vi.fn(), log: vi.fn() },
  });
  return (req: Request) => handler(req);
}

const send = (token: string | null, body: Record<string, unknown> = { instance_id: "inst-1", phone_number: "5581999999999", type: "text", content: "oi" }) =>
  new Request("https://example.supabase.co/functions/v1/send-whatsapp-message", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

const evolutionOk = () => vi.fn(async () => new Response(JSON.stringify({ key: { id: "m1" } }), { status: 200 }));

describe("send-whatsapp-message exige chamador autorizado", () => {
  it("recusa chamada sem token e com a chave pública, sem chamar a Evolution", async () => {
    for (const token of [null, "public-anon-key", "token-invalido"]) {
      const fetchMock = evolutionOk();
      const res = await loadFunction("send-whatsapp-message", fetchMock)(send(token));
      expect(res.status).toBe(401);
      expect(fetchMock).not.toHaveBeenCalled();
    }
  });

  it("recusa usuário que não é dono da instância", async () => {
    const fetchMock = evolutionOk();
    const res = await loadFunction("send-whatsapp-message", fetchMock)(send("other-jwt"));
    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("aceita o dono, o admin e o backend", async () => {
    for (const token of ["owner-jwt", "admin-jwt", SERVICE_KEY]) {
      const fetchMock = evolutionOk();
      const res = await loadFunction("send-whatsapp-message", fetchMock)(send(token));
      expect(res.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });
});

describe("ai-reply exige chamador autorizado", () => {
  const req = (token: string | null) =>
    new Request("https://example.supabase.co/functions/v1/ai-reply", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ conversation_id: "conv-1" }),
    });

  it("recusa chamada sem token e com a chave pública", async () => {
    expect((await loadFunction("ai-reply", vi.fn())(req(null))).status).toBe(401);
    expect((await loadFunction("ai-reply", vi.fn())(req("public-anon-key"))).status).toBe(401);
  });

  it("deixa o backend passar da autenticação", async () => {
    const res = await loadFunction("ai-reply", vi.fn())(req(SERVICE_KEY));
    // A conversa falsa não tem a IA ligada, então a função para logo depois de autenticar.
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ skipped: "ai_not_enabled_for_conversation" });
  });
});
