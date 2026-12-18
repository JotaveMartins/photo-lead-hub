import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { shouldRetryQuery } from "@/lib/queryClient";
import { isChunkLoadError } from "@/components/AppErrorBoundary";

describe("fetchAllRows", () => {
  it("busca todas as páginas além do limite de 1.000 linhas", async () => {
    const all = Array.from({ length: 2301 }, (_, i) => i);
    const pages: Array<[number, number]> = [];
    const rows = await fetchAllRows<number>(async (from, to) => {
      pages.push([from, to]);
      return { data: all.slice(from, to + 1), error: null };
    });
    expect(rows).toHaveLength(2301);
    expect(pages).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });
  it("propaga o erro da consulta", async () => {
    await expect(fetchAllRows(async () => ({ data: null, error: new Error("falhou") }))).rejects.toThrow("falhou");
  });
});

describe("shouldRetryQuery", () => {
  it("não repete erros de permissão ou validação", () => {
    expect(shouldRetryQuery(0, { status: 403 })).toBe(false);
    expect(shouldRetryQuery(0, { code: "42501" })).toBe(false);
    expect(shouldRetryQuery(0, { code: "PGRST301" })).toBe(false);
  });
  it("repete falhas de rede até duas vezes", () => {
    expect(shouldRetryQuery(0, new Error("Failed to fetch"))).toBe(true);
    expect(shouldRetryQuery(1, { status: 503 })).toBe(true);
    expect(shouldRetryQuery(2, { status: 503 })).toBe(false);
  });
});

describe("isChunkLoadError", () => {
  it("reconhece arquivo de tela que sumiu após uma publicação", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/a.js"))).toBe(true);
    expect(isChunkLoadError(new Error("Cannot read properties of undefined"))).toBe(false);
  });
});

// ---- Edge Functions carregadas como no Deno, com banco simulado ----
type Row = Record<string, any>;
function fakeDb(tables: Record<string, Row[]>, opts: { admins?: string[] } = {}) {
  const writes: Array<{ table: string; op: string; values?: Row; filters: Array<[string, unknown]> }> = [];
  const from = (table: string) => {
    const filters: Array<[string, unknown]> = [];
    const negs: Array<[string, unknown]> = [];
    let op = "select"; let values: Row | undefined;
    const rows = () => (tables[table] ?? []).filter((r) => filters.every(([k, v]) => Array.isArray(v) ? v.includes(r[k]) : r[k] === v) && negs.every(([k, v]) => r[k] !== v));
    const q: any = {
      select: () => q, order: () => q, limit: () => q, is: () => q, not: () => q, gte: () => q,
      eq: (k: string, v: unknown) => { filters.push([k, v]); return q; },
      neq: (k: string, v: unknown) => { negs.push([k, v]); return q; },
      in: (k: string, v: unknown[]) => { filters.push([k, v]); return q; },
      update: (v: Row) => { op = "update"; values = v; return q; },
      delete: () => { op = "delete"; return q; },
      insert: (v: Row) => { writes.push({ table, op: "insert", values: v, filters: [] }); return q; },
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      single: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => unknown) => {
        if (op !== "select") writes.push({ table, op, values, filters: [...filters] });
        return Promise.resolve(resolve({ data: op === "select" ? rows() : null, error: null }));
      },
    };
    return q;
  };
  const client = {
    from,
    rpc: async (_fn: string, args: Row) => ({ data: (opts.admins ?? []).includes(args._user_id), error: null }),
    auth: {
      getUser: async (token: string) => token.startsWith("user:") ? { data: { user: { id: token.slice(5) } }, error: null } : { data: { user: null }, error: new Error("bad") },
      getClaims: async (token: string) => token.startsWith("user:") ? { data: { claims: { role: "authenticated", sub: token.slice(5) } }, error: null } : { data: null, error: new Error("bad") },
    },
  };
  return { client, writes };
}

function loadFunction(path: string, client: unknown, env: Record<string, string>, fetchMock = vi.fn(async () => new Response("{}"))) {
  let handler!: (req: Request) => Promise<Response>;
  const source = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const shared: Record<string, unknown> = {
    "account-access": { inactiveCrmResponse: async () => null },
    "qrcode": { buildQrDataUrl: async () => "data:image/png;base64,x" },
    "cron-auth": { authenticateCronRequest: (req: Request) => req.headers.get("authorization") === "Bearer cron-secret" ? null : new Response("Unauthorized", { status: 401 }) },
  };
  runInNewContext(source, {
    exports: {}, Response, URL, fetch: fetchMock, console: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
    require: (name: string) => {
      const key = Object.keys(shared).find((k) => name.includes(k));
      if (key) return shared[key];
      if (name.includes("caller-auth")) return require("../../supabase/functions/_shared/caller-auth.ts");
      return { createClient: () => client };
    },
    Deno: { env: { get: (k: string) => env[k] }, serve: (fn: typeof handler) => { handler = fn; } },
  });
  return { call: (body: unknown, token = "user:owner") => handler(new Request("https://example.test", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })), fetchMock };
}

const env = { SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "service", EVOLUTION_API_URL: "https://evo.test", EVOLUTION_API_KEY: "k" };

describe("manage-evolution só age em conexões da própria conta", () => {
  const instances = () => ({
    app_settings: [],
    whatsapp_instances: [
      { id: "mine", user_id: "owner", name: "estudio", instance_key: "estudio" },
      { id: "other", user_id: "victim", name: "loja", instance_key: "loja" },
    ],
    inbox_conversations: [{ id: "c1", instance_id: "other", user_id: "victim" }],
  });

  it("recusa desconectar ou excluir a conexão de outra conta", async () => {
    const { client, writes } = fakeDb(instances());
    const fn = loadFunction("supabase/functions/manage-evolution/index.ts", client, env);
    for (const action of ["disconnect", "delete", "create-or-get-qr", "check-status", "set-webhook"]) {
      const res = await fn.call({ action, instanceId: "other", instanceName: "estudio" });
      expect(res.status).toBe(403);
    }
    expect(writes).toHaveLength(0);
    expect(fn.fetchMock).not.toHaveBeenCalled();
  });

  it("usa o nome salvo no banco, não o enviado pelo navegador", async () => {
    const { client } = fakeDb(instances());
    const fn = loadFunction("supabase/functions/manage-evolution/index.ts", client, env);
    const res = await fn.call({ action: "disconnect", instanceId: "mine", instanceName: "loja" });
    expect(res.status).toBe(200);
    expect(String((fn.fetchMock.mock.calls[0] as unknown[])[0])).toBe("https://evo.test/instance/logout/estudio");
  });

  it("não transfere conversas para a conexão de outra conta", async () => {
    const { client, writes } = fakeDb(instances());
    const fn = loadFunction("supabase/functions/manage-evolution/index.ts", client, env);
    const res = await fn.call({ action: "transfer", instanceId: "mine", targetInstanceId: "other" });
    expect(res.status).toBe(403);
    expect(writes).toHaveLength(0);
  });

  it("admin pode agir na conexão de um cliente", async () => {
    const { client } = fakeDb(instances(), { admins: ["boss"] });
    const fn = loadFunction("supabase/functions/manage-evolution/index.ts", client, env);
    const res = await fn.call({ action: "disconnect", instanceId: "other" }, "user:boss");
    expect(res.status).toBe(200);
  });

  it("não cria uma conexão nova com o nome de outra conta na Evolution", async () => {
    const db = instances();
    db.whatsapp_instances.push({ id: "new", user_id: "owner", name: "loja", instance_key: null as any });
    const { client } = fakeDb(db);
    const fn = loadFunction("supabase/functions/manage-evolution/index.ts", client, env);
    const res = await fn.call({ action: "create-or-get-qr", instanceId: "new" });
    expect((await res.json()).status).toBe("name_conflict");
    expect(fn.fetchMock).not.toHaveBeenCalled();
  });

  it("teste da Evolution é só para admin", async () => {
    const { client } = fakeDb(instances());
    const fn = loadFunction("supabase/functions/manage-evolution/index.ts", client, env);
    expect((await fn.call({ action: "test-connection" })).status).toBe(403);
  });
});

describe("sync-inbox-messages exige quem chama", () => {
  const db = () => ({ app_settings: [], inbox_conversations: [{ id: "c1", user_id: "victim", instance_id: null }], whatsapp_instances: [] });

  it("recusa chamadas sem login (ex.: chave pública)", async () => {
    const { client } = fakeDb(db());
    const fn = loadFunction("supabase/functions/sync-inbox-messages/index.ts", client, env);
    expect((await fn.call({ mode: "all_instances" }, "public-anon-key")).status).toBe(401);
  });
  it("cliente não sincroniza todas as contas nem conversa de outra conta", async () => {
    const { client } = fakeDb(db());
    const fn = loadFunction("supabase/functions/sync-inbox-messages/index.ts", client, env);
    expect((await fn.call({ mode: "all_instances" })).status).toBe(403);
    expect((await fn.call({ conversation_id: "c1" })).status).toBe(403);
  });
  it("o agendamento com o segredo de cron continua funcionando", async () => {
    const { client } = fakeDb(db());
    const fn = loadFunction("supabase/functions/sync-inbox-messages/index.ts", client, env);
    expect((await fn.call({ mode: "all_instances" }, "cron-secret")).status).toBe(200);
  });
});

describe("evolution-webhook confere o segredo", () => {
  const send = async (url: string, enforce: boolean) => {
    const { client, writes } = fakeDb({ whatsapp_instances: [{ id: "i1", user_id: "owner", name: "estudio", instance_key: "estudio" }] });
    let handler!: (req: Request) => Promise<Response>;
    const source = ts.transpileModule(readFileSync("supabase/functions/evolution-webhook/index.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const e: Record<string, string> = { ...env, EVOLUTION_WEBHOOK_SECRET: "s3cret", ...(enforce ? { EVOLUTION_WEBHOOK_ENFORCE: "true" } : {}) };
    runInNewContext(source, {
      exports: {}, Response, URL, fetch: vi.fn(), console: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
      require: (n: string) => n.includes("qrcode") ? {} : n.includes("media-limits") ? {} : n.includes("whatsapp-time") ? { whatsappSentAt: () => null } : { createClient: () => client },
      Deno: { env: { get: (k: string) => e[k] }, serve: (fn: typeof handler) => { handler = fn; } },
    });
    const res = await handler(new Request(url, { method: "POST", body: JSON.stringify({ event: "CONNECTION_UPDATE", instance: "estudio", data: { state: "connecting" } }) }));
    return { res, writes };
  };
  it("ignora chamada com segredo errado, sempre com 200", async () => {
    const { res, writes } = await send("https://f.test/evolution-webhook?secret=errado", false);
    expect(res.status).toBe(200);
    expect(writes).toHaveLength(0);
  });
  it("com a trava ligada, ignora chamada sem segredo", async () => {
    const { writes } = await send("https://f.test/evolution-webhook", true);
    expect(writes).toHaveLength(0);
  });
  it("aceita chamada com o segredo certo e grava o log sem mídia pesada", async () => {
    const { writes } = await send("https://f.test/evolution-webhook?secret=s3cret", true);
    expect(writes.some((w) => w.table === "webhook_logs")).toBe(true);
  });
});
