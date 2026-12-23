/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import ts from "typescript";
import { runInNewContext } from "node:vm";
import * as metaShared from "../../supabase/functions/_shared/meta-conversions";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import {
  buildConversionRequest,
  describeMetaError,
  extractCloudAdReferral,
  extractEvolutionAdReferral,
  normalizePhoneForMeta,
  type ConversionSettings,
} from "../../supabase/functions/_shared/meta-conversions";
import { parseCloudWebhook } from "../../supabase/functions/_shared/whatsapp-cloud";

const NOW = new Date("2026-12-21T12:00:00Z");
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

const settings = (over: Partial<ConversionSettings> = {}): ConversionSettings => ({
  enabled: true, dataset_id: "111", page_id: "222", waba_id: null,
  test_event_code: null, ...over,
});

const input = (over: Record<string, unknown> = {}) => ({
  eventId: "ev-1", eventTime: "2026-12-21T11:00:00Z",
  value: 4500, leadPhone: "61999998888", ctwaClid: "ARAkLkA8rmlFeiCktEJQ", wabaId: null, ...over,
});

describe("leitura do clique do anúncio", () => {
  it("Evolution: externalAdReply no data.contextInfo ou dentro da mensagem", () => {
    const data = { contextInfo: { externalAdReply: { ctwaClid: " abc ", sourceId: "120", sourceType: "ad", sourceUrl: "https://fb.me/x" } } };
    expect(extractEvolutionAdReferral(data)).toEqual({ ctwaClid: "abc", sourceId: "120", sourceType: "ad", sourceUrl: "https://fb.me/x" });
    const nested = { message: { extendedTextMessage: { text: "oi", contextInfo: { externalAdReply: { ctwaClid: "zz" } } } } };
    expect(extractEvolutionAdReferral(nested)?.ctwaClid).toBe("zz");
    expect(extractEvolutionAdReferral({ message: { conversation: "oi" } })).toBeNull();
    expect(extractEvolutionAdReferral({ contextInfo: { externalAdReply: { sourceId: "1" } } })).toBeNull();
  });

  it("API oficial: referral vira adReferral só nas mensagens recebidas", () => {
    expect(extractCloudAdReferral({ referral: { ctwa_clid: "c1", source_id: "9", source_type: "ad" } }))
      .toEqual({ ctwaClid: "c1", sourceId: "9", sourceType: "ad", sourceUrl: null });
    const parsed = parseCloudWebhook({
      object: "whatsapp_business_account",
      entry: [{ changes: [{ field: "messages", value: {
        metadata: { phone_number_id: "P", display_phone_number: "556100000000" },
        messages: [{ id: "m1", from: "5561999998888", timestamp: "1797000000", type: "text", text: { body: "Oi" },
          referral: { ctwa_clid: "clid-1", source_id: "ad-1", source_type: "ad" } }],
      } }] }],
    });
    expect(parsed.messages[0].adReferral?.ctwaClid).toBe("clid-1");
  });
});

describe("montagem do evento para a Meta", () => {
  it("normaliza telefone brasileiro com DDI", () => {
    expect(normalizePhoneForMeta("(61) 99999-8888")).toBe("5561999998888");
    expect(normalizePhoneForMeta("5561999998888")).toBe("5561999998888");
    expect(normalizePhoneForMeta("123")).toBeNull();
  });

  it("com clique e sem WABA: ctwa_clid + página + telefone com hash", async () => {
    const r = await buildConversionRequest(settings(), input(), NOW);
    expect(r.kind).toBe("send");
    if (r.kind !== "send") return;
    expect(r.datasetId).toBe("111");
    const ev = (r.body.data as any[])[0];
    expect(ev).toMatchObject({
      event_name: "Purchase", event_id: "ev-1", action_source: "business_messaging",
      messaging_channel: "whatsapp", event_time: Math.floor(Date.parse("2026-12-21T11:00:00Z") / 1000),
    });
    expect(ev.user_data).toEqual({ ctwa_clid: "ARAkLkA8rmlFeiCktEJQ", page_id: "222", ph: [sha("5561999998888")] });
    expect(ev.custom_data).toEqual({ currency: "BRL", value: 4500 });
    expect(r.body.partner_agent).toBe("avanzo_crm");
    expect(r.body.test_event_code).toBeUndefined();
  });

  it("número da API oficial usa a WABA do número; venda leva valor em BRL", async () => {
    const r = await buildConversionRequest(settings({ test_event_code: "TEST1" }),
      input({ wabaId: "777" }), NOW);
    if (r.kind !== "send") throw new Error(r.kind);
    const ev = (r.body.data as any[])[0];
    expect(ev.user_data.whatsapp_business_account_id).toBe("777");
    expect(ev.user_data.page_id).toBeUndefined();
    expect(ev.custom_data).toEqual({ currency: "BRL", value: 4500 });
    expect(r.body.test_event_code).toBe("TEST1");
  });

  it("sem clique não envia; sem valor pede para preencher", async () => {
    expect(await buildConversionRequest(settings(), input({ ctwaClid: null }), NOW)).toMatchObject({ kind: "skip" });
    expect(await buildConversionRequest(settings(), input({ value: null }), NOW)).toMatchObject({ kind: "error", reason: expect.stringContaining("valor") });
    expect(await buildConversionRequest(settings(), input({ value: 0 }), NOW)).toMatchObject({ kind: "error" });
  });

  it("recusa configuração incompleta, conta desligada e evento com mais de 7 dias", async () => {
    expect(await buildConversionRequest(settings({ dataset_id: " " }), input(), NOW)).toMatchObject({ kind: "error" });
    expect(await buildConversionRequest(settings({ page_id: null }), input(), NOW)).toMatchObject({ kind: "error" });
    expect(await buildConversionRequest(settings({ enabled: false }), input(), NOW)).toMatchObject({ kind: "skip" });
    expect(await buildConversionRequest(settings(), input({ eventTime: "2026-12-10T00:00:00Z" }), NOW))
      .toMatchObject({ kind: "skip" });
  });

  it("erro da Meta vira texto curto em português", () => {
    expect(describeMetaError(401, { error: { code: 190 } })).toMatch(/Token da Meta/);
    expect(describeMetaError(400, { error: { code: 100, message: "Invalid parameter" } })).toMatch(/^A Meta recusou a venda \(código 100\)\. Confira/);
  });
});

// ---------------------------------------------------------------------------
// Migração (PGlite)
// ---------------------------------------------------------------------------
const OWNER = "00000000-0000-0000-0000-000000000001";
const ADMIN = "00000000-0000-0000-0000-0000000000aa";
const OTHER = "00000000-0000-0000-0000-000000000002";

const setup = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table public.session_user_id (id uuid);
  create function auth.uid() returns uuid language sql stable as $$ select id from public.session_user_id limit 1 $$;
  create function public.has_role(_user_id uuid, _role text) returns boolean language sql stable as
    $$ select _user_id = '${ADMIN}'::uuid and _role = 'admin' $$;
  create table public.pipeline_stages (id uuid primary key default gen_random_uuid(), user_id uuid, name text, stage_role text, legacy_status text);
  create table public.leads (
    id uuid primary key default gen_random_uuid(), user_id uuid not null, nome text, whatsapp text,
    stage_id uuid, valor numeric, deleted_at timestamptz
  );
  create table public.inbox_conversations (
    id uuid primary key default gen_random_uuid(), user_id uuid, lead_id uuid, contact_number text, contact_lid text
  );
  create table public.webhook_logs (id uuid primary key default gen_random_uuid(), user_id uuid, event text, payload jsonb, created_at timestamptz default now());
`;

const db = async (before = "") => {
  const pg = new PGlite();
  await pg.exec(setup);
  if (before) await pg.exec(before);
  const migration = readFileSync("drizzle/migrations/0053_meta_vendas.sql", "utf8");
  await pg.exec(migration);
  await pg.exec(migration); // pode rodar de novo sem erro
  const stage = async (role: string) =>
    (await pg.query<{ id: string }>("insert into public.pipeline_stages (user_id, name, stage_role) values ($1, $2, $2) returning id", [OWNER, role])).rows[0].id;
  return { pg, stage };
};

describe("migração das vendas para a Meta", () => {
  it("fila: uma venda por lead, só com clique de anúncio e com a conta ligada", async () => {
    const { pg, stage } = await db();
    const novo = await stage("lead");
    const ganho = await stage("won");
    const lead = async (nome: string, click: string | null) => {
      const id = (await pg.query<{ id: string }>("insert into public.leads (user_id, nome, stage_id, valor) values ($1, $2, $3, 3000) returning id", [OWNER, nome, novo])).rows[0].id;
      await pg.query("insert into public.inbox_conversations (user_id, lead_id, ad_ctwa_clid) values ($1, $2, $3)", [OWNER, id, click]);
      return id;
    };
    const move = (id: string, to: string) => pg.query("update public.leads set stage_id = $1 where id = $2", [to, id]);
    const queue = async () => (await pg.query<{ lead_id: string; event_name: string; value: string }>("select lead_id, event_name, value from public.meta_conversion_events")).rows;

    await move(await lead("Conta sem configuração", "c0"), ganho);
    await pg.query("insert into public.meta_conversion_settings (user_id, dataset_id) values ($1, '1')", [OWNER]);
    await move(await lead("Conta desligada", "c1"), ganho);
    expect(await queue()).toEqual([]);

    await pg.query("update public.meta_conversion_settings set enabled = true");
    await move(await lead("Sem anúncio", null), ganho);
    const id = await lead("De anúncio", "c2");
    expect(await queue()).toEqual([]);
    await move(id, ganho);
    await move(id, novo);
    await move(id, ganho);
    const rows = await queue();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ lead_id: id, event_name: "Purchase" });
    expect(Number(rows[0].value)).toBe(3000);
  });

  it("configuração: dono lê, só admin grava; fila só leitura no navegador", async () => {
    const { pg } = await db();
    const policies = await pg.query<{ policyname: string; cmd: string; qual: string | null; with_check: string | null }>(
      "select policyname, cmd, qual, with_check from pg_policies where tablename in ('meta_conversion_settings','meta_conversion_events')");
    for (const p of policies.rows) {
      expect(p.qual ?? "").not.toMatch(/^true$/);
      expect(p.with_check ?? "").not.toMatch(/^true$/);
      if (p.cmd !== "SELECT") expect(`${p.qual ?? ""} ${p.with_check ?? ""}`).toMatch(/has_role/);
    }
    const eventGrants = await pg.query<{ privilege_type: string }>(
      "select privilege_type from information_schema.role_table_grants where table_name = 'meta_conversion_events' and grantee = 'authenticated'");
    expect(eventGrants.rows.map((r) => r.privilege_type)).toEqual(["SELECT"]);
    const anon = await pg.query(
      "select 1 from information_schema.role_table_grants where table_name like 'meta_conversion_%' and grantee = 'anon'");
    expect(anon.rows).toEqual([]);
  });

  it("recupera cliques de anúncio dos webhook_logs para as conversas", async () => {
    const before = `
      insert into public.inbox_conversations (user_id, contact_number, contact_lid) values
        ('${OWNER}', '5561999998888', null), ('${OWNER}', '5561911112222', '2233445566'), ('${OTHER}', '5561999998888', null);
      insert into public.webhook_logs (user_id, event, payload, created_at) values
        ('${OWNER}', 'messages.upsert', '{"data":{"key":{"remoteJid":"5561999998888@s.whatsapp.net","fromMe":false},"contextInfo":{"externalAdReply":{"ctwaClid":"old","sourceId":"1"}}}}', now() - interval '2 days'),
        ('${OWNER}', 'messages.upsert', '{"data":{"key":{"remoteJid":"5561999998888@s.whatsapp.net","fromMe":false},"contextInfo":{"externalAdReply":{"ctwaClid":"new","sourceId":"2"}}}}', now() - interval '1 day'),
        ('${OWNER}', 'messages.upsert', '{"data":{"key":{"remoteJid":"2233445566@lid","fromMe":false},"contextInfo":{"externalAdReply":{"ctwaClid":"lid-clid"}}}}', now()),
        ('${OWNER}', 'messages.upsert', '{"data":{"key":{"remoteJid":"5561933334444@s.whatsapp.net","fromMe":true},"contextInfo":{"externalAdReply":{"ctwaClid":"mine"}}}}', now()),
        ('${OWNER}', 'messages.upsert', '{"data":{"key":{"remoteJid":"5561911112222@s.whatsapp.net","fromMe":false},"contextInfo":{"externalAdReply":{"ctwaClid":"too-old"}}}}', now() - interval '40 days');
    `;
    const { pg } = await db(before);
    const { rows } = await pg.query<{ user_id: string; contact_number: string; ad_ctwa_clid: string | null; ad_source_id: string | null }>(
      "select user_id, contact_number, ad_ctwa_clid, ad_source_id from public.inbox_conversations order by user_id, contact_number");
    expect(rows).toEqual([
      { user_id: OWNER, contact_number: "5561911112222", ad_ctwa_clid: "lid-clid", ad_source_id: null },
      { user_id: OWNER, contact_number: "5561999998888", ad_ctwa_clid: "new", ad_source_id: "2" },
      { user_id: OTHER, contact_number: "5561999998888", ad_ctwa_clid: null, ad_source_id: null },
    ]);
  });
});

// ---------------------------------------------------------------------------
// Edge Function meta-conversions (com banco e Meta simulados)
// ---------------------------------------------------------------------------

function loadMetaFunction(opts: { cronOk: boolean; caller: any; canAct?: boolean; stageRole?: string; fetchResponse: any; token?: string; reportsToken?: string }) {
  const updates: { table: string; payload: any; id: unknown }[] = [];
  const deleted: unknown[] = [];
  const rows: Record<string, any[]> = {
    meta_conversion_events: [{ id: "ev1", user_id: OWNER, lead_id: "l1", status: "pending", attempts: 0, event_time: new Date().toISOString(), value: 4500 }],
    meta_conversion_settings: [{ user_id: OWNER, enabled: true, dataset_id: "999", page_id: "222", waba_id: null, test_event_code: null }],
    leads: [{ id: "l1", whatsapp: "61999998888", valor: 5000, deleted_at: null, stage_id: "s1" }],
    pipeline_stages: [{ stage_role: opts.stageRole ?? "won" }],
    inbox_conversations: [{ ad_ctwa_clid: "CLID", instance_id: "inst" }],
    whatsapp_cloud_accounts: [],
  };
  const from = (table: string) => {
    let pendingUpdate: any = null;
    let deleting = false;
    const q: any = {
      select: () => q, in: () => q, lt: () => q, order: () => q, limit: () => q, not: () => q,
      eq: (_c: string, v: unknown) => { if (pendingUpdate) updates.push({ table, payload: pendingUpdate, id: v }); if (deleting) deleted.push(v); return q; },
      delete: () => { deleting = true; return q; },
      update: (p: any) => { pendingUpdate = p; return q; },
      maybeSingle: async () => ({ data: rows[table][0] ?? null, error: null }),
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(resolve({ data: pendingUpdate ? null : rows[table], error: null })),
    };
    return q;
  };
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(opts.fetchResponse.body), { status: opts.fetchResponse.status }));
  const env: Record<string, string> = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "svc", ...(opts.token === undefined ? { META_CAPI_ACCESS_TOKEN: "tok" } : {}), ...(opts.reportsToken ? { META_ACCESS_TOKEN: opts.reportsToken } : {}) };
  let handler!: (req: Request) => Promise<Response>;
  const source = ts.transpileModule(readFileSync("supabase/functions/meta-conversions/index.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  runInNewContext(source, {
    exports: {},
    require: (m: string) =>
      m.includes("cron-auth") ? { authenticateCronRequest: () => (opts.cronOk ? null : new Response("no", { status: 401 })) }
        : m.includes("caller-auth") ? { authenticateCaller: async () => opts.caller, canActFor: async () => opts.canAct ?? false }
          : m.includes("whatsapp-cloud") ? { GRAPH_BASE: "https://graph.facebook.com/v25.0" }
            : m.includes("meta-conversions") ? metaShared
              : { createClient: () => ({ from }) },
    Deno: { env: { get: (k: string) => env[k] }, serve: (fn: typeof handler) => { handler = fn; } },
    fetch: fetchMock, Request, Response, URL, JSON, AbortSignal: { timeout: () => undefined }, Date, Number, Map, encodeURIComponent,
    crypto: globalThis.crypto, TextEncoder, console: { error: vi.fn(), log: vi.fn() },
  });
  const post = (body: unknown = {}) => handler(new Request("https://x/f", { method: "POST", body: JSON.stringify(body) }));
  return { post, fetchMock, updates, deleted };
}

describe("função meta-conversions", () => {
  it("recusa quem não é o agendamento nem usuário com acesso à conta", async () => {
    const anon = loadMetaFunction({ cronOk: false, caller: null, fetchResponse: { status: 200, body: {} } });
    expect((await anon.post()).status).toBe(401);
    const other = loadMetaFunction({ cronOk: false, caller: { kind: "user", userId: OTHER }, canAct: false, fetchResponse: { status: 200, body: {} } });
    expect((await other.post({ user_id: OWNER })).status).toBe(403);
    expect(anon.fetchMock).not.toHaveBeenCalled();
    expect(other.fetchMock).not.toHaveBeenCalled();
  });

  it("agendamento envia o evento ao dataset e marca como enviado", async () => {
    const f = loadMetaFunction({ cronOk: true, caller: null, fetchResponse: { status: 200, body: { events_received: 1 } } });
    const res = await f.post();
    expect(await res.json()).toMatchObject({ processed: 1, sent: 1 });
    const [url, init] = f.fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v25.0/999/events");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    const sentBody = JSON.parse(String(init.body));
    expect(sentBody.data[0]).toMatchObject({ event_name: "Purchase", event_id: "ev1", custom_data: { currency: "BRL", value: 5000 }, user_data: { ctwa_clid: "CLID", page_id: "222" } });
    expect(f.updates.find((u) => u.table === "meta_conversion_events")?.payload).toMatchObject({ status: "sent", ctwa_clid: "CLID" });
  });

  it("lead que saiu de Fechado Ganho antes do envio sai da fila", async () => {
    const f = loadMetaFunction({ cronOk: true, caller: null, stageRole: "open", fetchResponse: { status: 200, body: { events_received: 1 } } });
    await f.post();
    expect(f.fetchMock).not.toHaveBeenCalled();
    expect(f.deleted).toEqual(["ev1"]);
  });

  it("erro da Meta conta tentativa e guarda o motivo", async () => {
    const f = loadMetaFunction({ cronOk: true, caller: null, fetchResponse: { status: 400, body: { error: { code: 100, message: "Invalid parameter" } } } });
    expect(await (await f.post()).json()).toMatchObject({ error: 1 });
    expect(f.updates.find((u) => u.table === "meta_conversion_events")?.payload).toMatchObject({ status: "error", attempts: 1 });
  });

  it("sem o token próprio usa o token dos relatórios", async () => {
    const f = loadMetaFunction({ cronOk: true, caller: null, token: "", reportsToken: "rel", fetchResponse: { status: 200, body: { events_received: 1 } } });
    await f.post();
    const [, init] = f.fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer rel");
  });

  it("sem token configurado responde 503 sem chamar a Meta", async () => {
    const f = loadMetaFunction({ cronOk: true, caller: null, token: "", fetchResponse: { status: 200, body: {} } });
    expect((await f.post()).status).toBe(503);
    expect(f.fetchMock).not.toHaveBeenCalled();
  });
});
