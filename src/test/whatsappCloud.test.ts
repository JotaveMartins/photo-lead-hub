import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { TextEncoder, TextDecoder } from "node:util";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import * as cloud from "../../supabase/functions/_shared/whatsapp-cloud";
import * as mediaLimits from "../../supabase/functions/_shared/media-limits";
import * as aiConversation from "../../supabase/functions/_shared/ai-conversation";
import { readEmbeddedSignupMessage } from "@/lib/whatsappOfficial";

const PHONE_ID = "930100206860875";
const SECRET = "app-secret-de-teste";
const SERVICE_KEY = "test-service-key";

const inboundPayload = (messages: unknown[], extra: Record<string, unknown> = {}) => ({
  object: "whatsapp_business_account",
  entry: [{
    id: "WABA", changes: [{
      field: "messages",
      value: {
        messaging_product: "whatsapp",
        metadata: { display_phone_number: "556198741269", phone_number_id: PHONE_ID },
        contacts: [{ wa_id: "5581999999999", profile: { name: "Maria" } }],
        messages, ...extra,
      },
    }],
  }],
});

describe("Leitura do webhook do WhatsApp oficial", () => {
  it("lê texto recebido com nome do contato e horário", () => {
    const parsed = cloud.parseCloudWebhook(inboundPayload([
      { from: "5581999999999", id: "wamid.1", timestamp: "1797600000", type: "text", text: { body: "Oi, quero orçamento" } },
    ]));
    expect(parsed.messages).toEqual([{
      phoneNumberId: PHONE_ID, id: "wamid.1", direction: "inbound", contact: "5581999999999", contactName: "Maria",
      timestamp: new Date(1797600000 * 1000).toISOString(), type: "text", body: "Oi, quero orçamento",
      mediaId: null, mimeType: null, filename: null,
    }]);
  });

  it("lê mídia, documento, reação e tipo desconhecido", () => {
    const parsed = cloud.parseCloudWebhook(inboundPayload([
      { from: "5581999999999", id: "a", timestamp: "1", type: "image", image: { id: "m1", mime_type: "image/jpeg", caption: "foto" } },
      { from: "5581999999999", id: "b", timestamp: "1", type: "document", document: { id: "m2", mime_type: "application/pdf", filename: "proposta.pdf" } },
      { from: "5581999999999", id: "c", timestamp: "1", type: "reaction", reaction: { emoji: "👍" } },
      { from: "5581999999999", id: "d", timestamp: "1", type: "order" },
    ]));
    expect(parsed.messages.map((m) => [m.type, m.body, m.mediaId, m.filename])).toEqual([
      ["image", "foto", "m1", null],
      ["document", "proposta.pdf", "m2", "proposta.pdf"],
      ["text", "Reagiu: 👍", null, null],
      ["text", "[Mensagem não suportada pelo CRM. Veja no celular.]", null, null],
    ]);
  });

  it("mensagem mandada pelo app do celular (coexistência) entra como enviada, no contato certo", () => {
    const parsed = cloud.parseCloudWebhook({
      object: "whatsapp_business_account",
      entry: [{ changes: [{ field: "smb_message_echoes", value: {
        metadata: { display_phone_number: "556198741269", phone_number_id: PHONE_ID },
        message_echoes: [{ from: "556198741269", to: "5581999999999", id: "wamid.eco", timestamp: "2", type: "text", text: { body: "Te mando já" } }],
      } }] }],
    });
    expect(parsed.messages[0]).toMatchObject({ direction: "outbound", contact: "5581999999999", body: "Te mando já" });
  });

  it("lê status com erro e ignora histórico e payload de outro objeto", () => {
    const parsed = cloud.parseCloudWebhook(inboundPayload([], {
      statuses: [{ id: "wamid.x", status: "failed", recipient_id: "5581999999999", errors: [{ code: 131049, title: "ecosystem" }] }],
    }));
    expect(parsed.statuses).toEqual([{ phoneNumberId: PHONE_ID, id: "wamid.x", status: "failed", recipient: "5581999999999", errorCode: 131049, errorTitle: "ecosystem" }]);
    expect(cloud.parseCloudWebhook({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "history", value: {} }] }] }).ignoredFields).toEqual(["history"]);
    expect(cloud.parseCloudWebhook({ object: "page", entry: [] }).messages).toEqual([]);
  });
});

describe("Envio pelo WhatsApp oficial", () => {
  it("monta texto, imagem por link e documento por id", () => {
    expect(cloud.buildCloudMessage({ to: "+55 (81) 99999-9999", type: "text", content: " oi " })).toEqual({
      messaging_product: "whatsapp", recipient_type: "individual", to: "5581999999999", type: "text", text: { body: "oi", preview_url: true },
    });
    expect(cloud.buildCloudMessage({ to: "5581999999999", type: "image", link: "https://x/a.jpg", content: "legenda" }))
      .toMatchObject({ type: "image", image: { link: "https://x/a.jpg", caption: "legenda" } });
    expect(cloud.buildCloudMessage({ to: "5581999999999", type: "document", mediaId: "M1", filename: "a.pdf" }))
      .toMatchObject({ type: "document", document: { id: "M1", filename: "a.pdf" } });
    expect(() => cloud.buildCloudMessage({ to: "5581999999999", type: "text", content: "  " })).toThrow();
    expect(() => cloud.buildCloudMessage({ to: "", type: "text", content: "oi" })).toThrow();
  });

  it("aceita mídia como URL pública ou base64 com e sem prefixo data:", () => {
    expect(cloud.splitMediaInput("https://cdn/x.pdf")).toEqual({ kind: "link", link: "https://cdn/x.pdf" });
    const withPrefix = cloud.splitMediaInput("data:image/png;base64,aGVsbG8=");
    expect(withPrefix).toMatchObject({ kind: "bytes", mime: "image/png" });
    expect(new TextDecoder().decode((withPrefix as any).bytes)).toBe("hello");
    expect(cloud.splitMediaInput("aGVsbG8=", "audio/ogg")).toMatchObject({ kind: "bytes", mime: "audio/ogg" });
    expect(cloud.splitMediaInput("")).toBeNull();
  });

  it("nunca manda para identidade @lid: usa o telefone real", () => {
    expect(cloud.cloudRecipient({ jid: "123456@lid", phone: "5581999999999" })).toBe("5581999999999");
    expect(cloud.cloudRecipient({ jid: "5581988887777@s.whatsapp.net", phone: "x" })).toBe("5581988887777");
    expect(cloud.cloudRecipient({ jid: null, phone: "123@lid", leadWhatsapp: "81 97777-6666" })).toBe("81977776666");
  });

  it("explica em português a janela de 24 horas e o token vencido", () => {
    expect(cloud.friendlyCloudError({ error: { code: 131047 } })).toMatch(/24 horas/);
    expect(cloud.friendlyCloudError({ error: { code: 190 } })).toMatch(/Conecte o número de novo/);
    expect(cloud.friendlyCloudError({ error: { code: 1, message: "x" } })).toBe("A Meta recusou o envio: x");
  });

  it("confere a assinatura da Meta", async () => {
    const body = JSON.stringify({ a: 1 });
    const sig = `sha256=${await cloud.hmacSha256Hex(SECRET, body)}`;
    expect(await cloud.isValidMetaSignature(body, sig, SECRET)).toBe(true);
    expect(await cloud.isValidMetaSignature(body + " ", sig, SECRET)).toBe(false);
    expect(await cloud.isValidMetaSignature(body, sig, undefined)).toBe(false);
    expect(await cloud.isValidMetaSignature(body, null, SECRET)).toBe(false);
  });
});

describe("Cadastro Incorporado no navegador", () => {
  const finish = { type: "WA_EMBEDDED_SIGNUP", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", data: { waba_id: "1", phone_number_id: "2", business_id: "3" } };
  it("só aceita mensagens vindas do facebook.com", () => {
    expect(readEmbeddedSignupMessage("https://www.facebook.com", JSON.stringify(finish))).toEqual({
      kind: "finish", data: { waba_id: "1", phone_number_id: "2", business_id: "3", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" },
    });
    expect(readEmbeddedSignupMessage("https://facebook.com.evil.test", JSON.stringify(finish)).kind).toBe("ignore");
    expect(readEmbeddedSignupMessage("https://evil.test", finish).kind).toBe("ignore");
  });
  it("aceita o formato v5, com a conta em messaging_account_ids", () => {
    const v5 = { type: "WA_EMBEDDED_SIGNUP", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", data: { messaging_account_ids: ["77"], is_on_biz_app: true } };
    expect(readEmbeddedSignupMessage("https://www.facebook.com", v5)).toEqual({
      kind: "finish", data: { waba_id: "77", phone_number_id: "", business_id: null, event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" },
    });
    const several = { ...v5, data: { messaging_account_ids: ["77", "88"] } };
    expect(readEmbeddedSignupMessage("https://www.facebook.com", several).kind).toBe("ignore");
  });
  it("reconhece cancelamento e ignora outras mensagens", () => {
    expect(readEmbeddedSignupMessage("https://www.facebook.com", { type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: { current_step: "PHONE" } }))
      .toEqual({ kind: "cancel", step: "PHONE", error: null });
    expect(readEmbeddedSignupMessage("https://www.facebook.com", "texto qualquer").kind).toBe("ignore");
  });
});

// ---------------------------------------------------------------------------
// Edge Functions reais com banco e Meta falsos
// ---------------------------------------------------------------------------
const transpile = (path: string) =>
  ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

function loadCallerAuth() {
  const exports: Record<string, unknown> = {};
  runInNewContext(transpile(join(process.cwd(), "supabase/functions/_shared/caller-auth.ts")), { exports, TextEncoder });
  return exports;
}

type Rows = Record<string, any[]>;
function fakeDb(rows: Rows, admins: string[] = []) {
  const calls: { table: string; op: string; payload?: any }[] = [];
  const from = (table: string) => {
    const filters: [string, unknown][] = [];
    let op = "select";
    let payload: any;
    const result = () => {
      let list = rows[table] ?? [];
      for (const [k, v] of filters) list = list.filter((r) => (Array.isArray(v) ? v.includes(r[k]) : r[k] === v));
      return list;
    };
    const q: any = {
      select: () => q, order: () => q, limit: () => q, is: () => q, neq: () => q,
      eq: (k: string, v: unknown) => { filters.push([k, v]); return q; },
      in: (k: string, v: unknown[]) => { filters.push([k, v]); return q; },
      insert: (p: any) => { op = "insert"; payload = p; calls.push({ table, op, payload }); (rows[table] ??= []).push({ id: `${table}-new`, ...p }); return q; },
      update: (p: any) => { op = "update"; payload = p; calls.push({ table, op, payload }); return q; },
      upsert: (p: any) => { op = "upsert"; payload = p; calls.push({ table, op, payload }); return q; },
      delete: () => { op = "delete"; calls.push({ table, op }); return q; },
      single: async () => (op === "insert" ? { data: { id: `${table}-new`, ...payload }, error: null } : { data: result()[0] ?? null, error: result()[0] ? null : { message: "not found" } }),
      maybeSingle: async () => ({ data: op === "select" ? result()[0] ?? null : null, error: null }),
      then: (r: (v: unknown) => void) => r({ data: op === "select" ? result() : null, error: null }),
    };
    return q;
  };
  return {
    calls,
    client: {
      from: vi.fn(from),
      storage: { from: () => ({ upload: async () => ({ error: null }), getPublicUrl: () => ({ data: { publicUrl: "https://storage/x" } }) }) },
      auth: { getClaims: async (t: string) => (t === "owner-jwt" ? { data: { claims: { role: "authenticated", sub: "owner" } }, error: null } : { data: null, error: { message: "bad" } }) },
      rpc: async (_fn: string, args: { _user_id?: string }) => ({ data: admins.includes(String(args?._user_id)), error: null }),
    },
  };
}

function loadFunction(name: string, db: ReturnType<typeof fakeDb>, fetchMock: any, env: Record<string, string>) {
  let handler: (req: Request) => Promise<Response>;
  runInNewContext(transpile(join(process.cwd(), "supabase/functions", name, "index.ts")), {
    exports: {},
    require: (mod: string) =>
      mod.includes("whatsapp-cloud.ts") ? cloud
        : mod.includes("media-limits.ts") ? mediaLimits
        : mod.includes("ai-conversation.ts") ? aiConversation
        : mod.includes("caller-auth.ts") ? loadCallerAuth()
        : mod.includes("account-access.ts") ? { inactiveCrmResponse: async () => null }
        : { createClient: () => db.client },
    Deno: { env: { get: (k: string) => env[k] }, serve: (fn: typeof handler) => { handler = fn; } },
    fetch: fetchMock, Request, Response, URL, URLSearchParams, TextEncoder, TextDecoder, JSON, FormData, Blob, AbortSignal,
    crypto: globalThis.crypto, atob, Date, Map, Set,
    console: { error: vi.fn(), log: vi.fn(), warn: vi.fn() },
  });
  return (req: Request) => handler(req);
}

const WEBHOOK_ENV = {
  SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  WHATSAPP_APP_SECRET: SECRET, WHATSAPP_CLOUD_VERIFY_TOKEN: "verifica",
};

describe("whatsapp-cloud-webhook", () => {
  const signed = async (body: unknown, secret = SECRET) => {
    const raw = JSON.stringify(body);
    return new Request("https://example.supabase.co/functions/v1/whatsapp-cloud-webhook", {
      method: "POST", body: raw,
      headers: { "Content-Type": "application/json", "X-Hub-Signature-256": `sha256=${await cloud.hmacSha256Hex(secret, raw)}` },
    });
  };

  it("confirma a assinatura do webhook só com o token certo", async () => {
    const fn = loadFunction("whatsapp-cloud-webhook", fakeDb({}), vi.fn(), WEBHOOK_ENV);
    const ok = await fn(new Request("https://x/f?hub.mode=subscribe&hub.verify_token=verifica&hub.challenge=123"));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("123");
    expect((await fn(new Request("https://x/f?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=1"))).status).toBe(403);
  });

  it("recusa POST sem assinatura válida sem tocar no banco", async () => {
    const db = fakeDb({});
    const fn = loadFunction("whatsapp-cloud-webhook", db, vi.fn(), WEBHOOK_ENV);
    expect((await fn(await signed(inboundPayload([]), "outro-segredo"))).status).toBe(401);
    expect((await fn(new Request("https://x/f", { method: "POST", body: "{}" }))).status).toBe(401);
    expect(db.client.from).not.toHaveBeenCalled();
    // Sem o segredo configurado, nada entra.
    const closed = loadFunction("whatsapp-cloud-webhook", db, vi.fn(), { ...WEBHOOK_ENV, WHATSAPP_APP_SECRET: "" });
    expect((await closed(await signed(inboundPayload([])))).status).toBe(401);
  });

  it("ignora número que não está conectado ao CRM", async () => {
    const db = fakeDb({ whatsapp_cloud_accounts: [] });
    const fn = loadFunction("whatsapp-cloud-webhook", db, vi.fn(), WEBHOOK_ENV);
    const res = await fn(await signed(inboundPayload([{ from: "5581999999999", id: "w1", timestamp: "1", type: "text", text: { body: "oi" } }])));
    expect(res.status).toBe(200);
    expect(db.calls.filter((c) => c.table === "inbox_messages")).toEqual([]);
  });

  it("salva a mensagem recebida na conversa da conta dona do número", async () => {
    const db = fakeDb({
      whatsapp_cloud_accounts: [{ instance_id: "inst-cloud", user_id: "owner", phone_number_id: PHONE_ID, access_token: "tok" }],
      inbox_conversations: [], inbox_messages: [], leads: [], inbox_triggers: [],
    });
    const fn = loadFunction("whatsapp-cloud-webhook", db, vi.fn(), WEBHOOK_ENV);
    const res = await fn(await signed(inboundPayload([{ from: "5581999999999", id: "w1", timestamp: "1797600000", type: "text", text: { body: "oi" } }])));
    expect(res.status).toBe(200);
    const conv = db.calls.find((c) => c.table === "inbox_conversations" && c.op === "insert")!.payload;
    expect(conv).toMatchObject({ user_id: "owner", instance_id: "inst-cloud", contact_number: "5581999999999", contact_name: "Maria", unread_count: 1 });
    const msg = db.calls.find((c) => c.table === "inbox_messages" && c.op === "insert")!.payload;
    expect(msg).toMatchObject({ user_id: "owner", direction: "inbound", whatsapp_message_id: "w1", body: "oi", type: "text" });
  });
});

describe("IA conversacional no WhatsApp oficial", () => {
  const signed = async (body: unknown) => {
    const raw = JSON.stringify(body);
    return new Request("https://example.supabase.co/functions/v1/whatsapp-cloud-webhook", {
      method: "POST", body: raw,
      headers: { "Content-Type": "application/json", "X-Hub-Signature-256": `sha256=${await cloud.hmacSha256Hex(SECRET, raw)}` },
    });
  };
  const GATILHO = "Vi o anúncio e quero um orçamento";
  const rows = (conv: Record<string, unknown> | null, cfg: Record<string, unknown> = {}) => ({
    whatsapp_cloud_accounts: [{ instance_id: "inst-cloud", user_id: "owner", phone_number_id: PHONE_ID, access_token: "tok" }],
    inbox_conversations: conv ? [{ id: "conv-1", user_id: "owner", instance_id: "inst-cloud", contact_number: "5581999999999", status: "open", lead_id: "lead-1", ...conv }] : [],
    inbox_messages: [], leads: [], inbox_triggers: [],
    ai_config: [{ user_id: "owner", is_active: true, ai_trigger_enabled: true, ai_trigger_keywords: [GATILHO], ...cfg }],
  });
  const text = (body: string) => inboundPayload([{ from: "5581999999999", id: `w-${body.length}`, timestamp: "1797600000", type: "text", text: { body } }]);
  const aiCalls = (fetchMock: ReturnType<typeof vi.fn>) =>
    (fetchMock.mock.calls as unknown as [string, RequestInit][]).filter((c) => String(c[0]).endsWith("/functions/v1/ai-reply"));
  const aiUpdates = (db: ReturnType<typeof fakeDb>) => db.calls.filter((c) => c.table === "inbox_conversations" && c.op === "update" && "ai_enabled" in c.payload);

  it("liga a IA e chama o ai-reply quando o cliente manda a frase gatilho", async () => {
    const db = fakeDb(rows({ ai_enabled: null }), ["owner"]);
    const fetchMock = vi.fn(async () => new Response("{}"));
    const fn = loadFunction("whatsapp-cloud-webhook", db, fetchMock, WEBHOOK_ENV);
    await fn(await signed(text("Olá! vi o anuncio e quero um ORCAMENTO")));
    expect(aiUpdates(db).map((c) => c.payload)).toEqual([{ ai_enabled: true }]);
    expect(aiCalls(fetchMock)).toHaveLength(1);
    expect(JSON.parse(String(aiCalls(fetchMock)[0][1].body))).toEqual({ conversation_id: "conv-1" });
  });

  it("não responde sem a frase gatilho, com a IA desligada ou em conta que não é de administrador", async () => {
    for (const [conv, cfg, admins] of [
      [{ ai_enabled: null }, {}, ["owner"]],
      [{ ai_enabled: true }, { is_active: false }, ["owner"]],
      [{ ai_enabled: true }, {}, []],
    ] as const) {
      const db = fakeDb(rows(conv, cfg), [...admins]);
      const fetchMock = vi.fn(async () => new Response("{}"));
      await loadFunction("whatsapp-cloud-webhook", db, fetchMock, WEBHOOK_ENV)(await signed(text("quanto custa?")));
      expect(aiCalls(fetchMock)).toHaveLength(0);
      expect(aiUpdates(db)).toEqual([]);
    }
  });

  it("resposta pelo celular pausa a IA na conversa", async () => {
    const db = fakeDb(rows({ ai_enabled: true }), ["owner"]);
    const fetchMock = vi.fn(async () => new Response("{}"));
    const echo = {
      object: "whatsapp_business_account",
      entry: [{ changes: [{ field: "smb_message_echoes", value: {
        metadata: { display_phone_number: "556198741269", phone_number_id: PHONE_ID },
        message_echoes: [{ from: "556198741269", to: "5581999999999", id: "wamid.eco", timestamp: "2", type: "text", text: { body: "Deixa comigo" } }],
      } }] }],
    };
    await loadFunction("whatsapp-cloud-webhook", db, fetchMock, WEBHOOK_ENV)(await signed(echo));
    expect(aiUpdates(db).map((c) => c.payload)).toEqual([{ ai_enabled: false }]);
    expect(aiCalls(fetchMock)).toHaveLength(0);
  });
});

describe("whatsapp-cloud-connect", () => {
  const ENV = {
    SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
    WHATSAPP_APP_ID: "APP1", WHATSAPP_APP_SECRET: "s", WHATSAPP_CLOUD_VERIFY_TOKEN: "v", WHATSAPP_CLOUD_RESERVED_WABA_IDS: "999999",
  };
  const CALLBACK = "https://example.supabase.co/functions/v1/whatsapp-cloud-webhook";
  const req = (body: Record<string, unknown>) => new Request("https://example.supabase.co/functions/v1/whatsapp-cloud-connect", {
    method: "POST", headers: { Authorization: "Bearer owner-jwt", "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  // Meta falsa: WABAs com seus números e assinaturas de app.
  const meta = (wabas: Record<string, { phones: { id: string; display: string; biz?: boolean }[]; subs?: unknown[] }>) =>
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = new URL(url);
      const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (u.pathname.endsWith("/oauth/access_token")) return reply({ access_token: "tok", expires_in: 5184000 });
      if (u.pathname.endsWith("/debug_token")) {
        return reply({ data: { granular_scopes: [{ scope: "whatsapp_business_management", target_ids: Object.keys(wabas) }] } });
      }
      const [, , waba, edge] = u.pathname.split("/");
      if (edge === "phone_numbers") {
        return reply({ data: (wabas[waba]?.phones ?? []).map((p) => ({ id: p.id, display_phone_number: p.display, is_on_biz_app: p.biz ?? true })) });
      }
      if (edge === "subscribed_apps") return reply(init?.method === "POST" ? { success: true } : { data: wabas[waba]?.subs ?? [] });
      return reply({});
    });

  it("sem os ids da janela, conecta o único número compartilhado no login", async () => {
    const db = fakeDb({ whatsapp_cloud_accounts: [], whatsapp_instances: [] });
    const fetchMock = meta({ "111111": { phones: [{ id: "222222", display: "+55 81 99999-9999" }] } });
    const res = await loadFunction("whatsapp-cloud-connect", db, fetchMock, ENV)(req({ code: "c", waba_id: "", phone_number_id: "" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, display_phone_number: "+55 81 99999-9999" });
    const acc = db.calls.find((c) => c.table === "whatsapp_cloud_accounts" && c.op === "upsert")!.payload;
    expect(acc).toMatchObject({ waba_id: "111111", phone_number_id: "222222", user_id: "owner", access_token: "tok" });
    const sub = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find((c) => c[1]?.method === "POST" && c[0].endsWith("/subscribed_apps"))!;
    expect(JSON.parse(String(sub[1].body))).toMatchObject({ override_callback_uri: CALLBACK });
  });

  it("com só o waba_id (FINISH atual da Meta), usa o único número da conta", async () => {
    const db = fakeDb({ whatsapp_cloud_accounts: [], whatsapp_instances: [] });
    const fetchMock = meta({ "111111": { phones: [{ id: "222222", display: "+55 81 1" }] } });
    const res = await loadFunction("whatsapp-cloud-connect", db, fetchMock, ENV)(req({ code: "c", waba_id: "111111", phone_number_id: "" }));
    expect(res.status).toBe(200);
    expect(db.calls.find((c) => c.table === "whatsapp_cloud_accounts" && c.op === "upsert")!.payload).toMatchObject({ waba_id: "111111", phone_number_id: "222222" });
  });

  it("sem os ids, recusa quando há mais de um número e ignora WABAs reservadas", async () => {
    const db = fakeDb({ whatsapp_cloud_accounts: [], whatsapp_instances: [] });
    const fetchMock = meta({
      "111111": { phones: [{ id: "222222", display: "+55 81 1" }, { id: "333333", display: "+55 81 2" }] },
      "999999": { phones: [{ id: "444444", display: "+55 61 reservado" }] },
    });
    const res = await loadFunction("whatsapp-cloud-connect", db, fetchMock, ENV)(req({ code: "c" }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toMatch(/mais de um número/);
    expect(body.error).not.toMatch(/reservado/);
    expect(db.calls.filter((c) => c.op !== "select")).toEqual([]);
  });

  it("recusa WABA que já usa o webhook padrão do app (Avanzo OS)", async () => {
    const db = fakeDb({ whatsapp_cloud_accounts: [], whatsapp_instances: [] });
    const fetchMock = meta({ "111111": { phones: [{ id: "222222", display: "+55 81 1" }], subs: [{ whatsapp_business_api_data: { id: "APP1" } }] } });
    const res = await loadFunction("whatsapp-cloud-connect", db, fetchMock, ENV)(req({ code: "c", waba_id: "111111", phone_number_id: "222222" }));
    expect(res.status).toBe(409);
    expect((fetchMock.mock.calls as unknown as [string, RequestInit][]).some((c) => c[1]?.method === "POST")).toBe(false);
  });
});

describe("send-whatsapp-message pelo WhatsApp oficial", () => {
  const ENV = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY };
  const rows = () => ({
    whatsapp_instances: [{ id: "inst-cloud", user_id: "owner", provider: "cloud_api", name: "Oficial" }],
    whatsapp_cloud_accounts: [{ instance_id: "inst-cloud", phone_number_id: PHONE_ID, access_token: "tok" }],
  });
  const req = (body: Record<string, unknown>) => new Request("https://example.supabase.co/functions/v1/send-whatsapp-message", {
    method: "POST", headers: { Authorization: "Bearer owner-jwt", "Content-Type": "application/json" },
    body: JSON.stringify({ instance_id: "inst-cloud", type: "text", content: "oi", ...body }),
  });

  it("envia pela Meta para o telefone real e devolve o id no formato do Inbox", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ messages: [{ id: "wamid.ok" }] }), { status: 200 }));
    const fn = loadFunction("send-whatsapp-message", fakeDb(rows()), fetchMock, ENV);
    const res = await fn(req({ phone_number: "5581999999999", jid: "999@lid" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, result: { key: { id: "wamid.ok" } } });
    const [url, init] = fetchMock.mock.calls[0] as any[];
    expect(url).toBe(`${cloud.GRAPH_BASE}/${PHONE_ID}/messages`);
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toMatchObject({ to: "5581999999999", text: { body: "oi" } });
  });

  it("resposta da equipe pelo CRM pausa a IA; resposta da própria IA não", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ messages: [{ id: "wamid.ok" }] }), { status: 200 }));
    const human = fakeDb(rows());
    await loadFunction("send-whatsapp-message", human, fetchMock, ENV)(req({ phone_number: "5581999999999", sent_by: "human" }));
    expect(human.calls.filter((c) => c.table === "inbox_conversations").map((c) => c.payload)).toEqual([{ ai_enabled: false }]);
    const ai = fakeDb(rows());
    await loadFunction("send-whatsapp-message", ai, fetchMock, ENV)(req({ phone_number: "5581999999999", sent_by: "ai" }));
    expect(ai.calls.filter((c) => c.table === "inbox_conversations")).toEqual([]);
  });

  it("mostra o motivo da Meta quando passou a janela de 24 horas", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: { code: 131047, message: "Re-engagement" } }), { status: 400 }));
    const fn = loadFunction("send-whatsapp-message", fakeDb(rows()), fetchMock, ENV);
    const res = await fn(req({ phone_number: "5581999999999" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/24 horas/);
  });

  it("sobe o arquivo em base64 para a Meta antes de enviar", async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith("/media") ? { id: "MEDIA1" } : { messages: [{ id: "w" }] }), { status: 200 }));
    const fn = loadFunction("send-whatsapp-message", fakeDb(rows()), fetchMock, ENV);
    const res = await fn(req({ phone_number: "5581999999999", type: "document", content: "", media_base64: "data:application/pdf;base64,aGVsbG8=", media_filename: "a.pdf" }));
    expect(res.status).toBe(200);
    expect((fetchMock.mock.calls[0] as any[])[0]).toBe(`${cloud.GRAPH_BASE}/${PHONE_ID}/media`);
    expect(JSON.parse((fetchMock.mock.calls[1] as any[])[1].body)).toMatchObject({ type: "document", document: { id: "MEDIA1", filename: "a.pdf" } });
  });
});

describe("Renovação do token do WhatsApp oficial", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  const inDays = (d: number) => new Date(now.getTime() + d * 86_400_000).toISOString();
  it("renova só quando faltam 15 dias ou menos e o token ainda vale", () => {
    expect(cloud.tokenNeedsRefresh(inDays(30), now)).toBe(false);
    expect(cloud.tokenNeedsRefresh(inDays(15), now)).toBe(true);
    expect(cloud.tokenNeedsRefresh(inDays(1), now)).toBe(true);
    expect(cloud.tokenNeedsRefresh(inDays(-1), now)).toBe(false);
    expect(cloud.tokenNeedsRefresh(null, now)).toBe(false);
  });

  it("recusa chamada sem o segredo do agendamento e renova pelo endpoint da Meta", async () => {
    const db = fakeDb({ whatsapp_cloud_accounts: [
      { instance_id: "a", access_token: "velho", token_expires_at: new Date(Date.now() + 5 * 86_400_000).toISOString() },
      { instance_id: "b", access_token: "novo", token_expires_at: new Date(Date.now() + 50 * 86_400_000).toISOString() },
    ] });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ access_token: "renovado", expires_in: 5183944 }), { status: 200 }));
    const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, WHATSAPP_APP_ID: "1", WHATSAPP_APP_SECRET: "s" };
    let handler: (req: Request) => Promise<Response>;
    let cronOk = false;
    runInNewContext(transpile(join(process.cwd(), "supabase/functions/whatsapp-cloud-token-refresh/index.ts")), {
      exports: {},
      require: (mod: string) =>
        mod.includes("whatsapp-cloud.ts") ? cloud
          : mod.includes("cron-auth.ts") ? { authenticateCronRequest: () => (cronOk ? null : new Response("Unauthorized", { status: 401 })) }
          : { createClient: () => db.client },
      Deno: { env: { get: (k: string) => (env as Record<string, string>)[k] }, serve: (fn: typeof handler) => { handler = fn; } },
      fetch: fetchMock, Request, Response, URL, JSON, AbortSignal: { timeout: () => undefined }, Date, Number, console: { error: vi.fn(), log: vi.fn() },
    });
    const post = () => new Request("https://x/f", { method: "POST" });
    expect((await handler!(post())).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    cronOk = true;
    const res = await handler!(post());
    expect(await res.json()).toMatchObject({ results: [{ instance_id: "a", status: "refreshed" }] });
    const url = new URL((fetchMock.mock.calls[0] as unknown as [string])[0]);
    expect(url.searchParams.get("grant_type")).toBe("fb_exchange_token");
    expect(url.searchParams.get("set_token_expires_in_60_days")).toBe("true");
    expect(url.searchParams.get("fb_exchange_token")).toBe("velho");
    expect(db.calls.find((c) => c.op === "update")?.payload).toMatchObject({ access_token: "renovado" });
  });
});
