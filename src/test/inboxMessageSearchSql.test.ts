import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const OWNER = "00000000-0000-0000-0000-000000000001";
const OTHER = "00000000-0000-0000-0000-000000000002";
const ADMIN = "00000000-0000-0000-0000-000000000003";
const BLOCKED = "00000000-0000-0000-0000-000000000004";
const CONV = "10000000-0000-0000-0000-000000000001";

// Banco mínimo com as funções de acesso que a produção já tem.
const setup = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table public.session_user_id (id uuid);
  create function auth.uid() returns uuid language sql stable as $$ select id from public.session_user_id limit 1 $$;
  create type public.app_role as enum ('admin', 'user');
  create function public.has_role(p uuid, r public.app_role) returns boolean language sql stable
    as $$ select p = '${ADMIN}'::uuid and r = 'admin' $$;
  create function public.has_active_crm_access(p uuid) returns boolean language sql stable
    as $$ select p is not null and p <> '${BLOCKED}'::uuid $$;
  create table public.inbox_messages (
    id uuid primary key default gen_random_uuid(), conversation_id uuid, user_id uuid not null,
    body text, "timestamp" timestamptz, created_at timestamptz not null default now(), is_note boolean
  );
  insert into public.inbox_messages (conversation_id, user_id, body, created_at) values
    ('${CONV}', '${OWNER}', 'Olá, vim pelo Instagram', now() - interval '1 day'),
    ('${CONV}', '${OWNER}', 'Desconto de 50% hoje', now()),
    ('${CONV}', '${OWNER}', 'Desconto de 50 reais', now()),
    ('${CONV}', '${OTHER}', 'Olá, sou de outra conta', now());
`;

const db = async () => {
  const pg = new PGlite();
  await pg.exec(setup);
  await pg.exec(readFileSync("drizzle/migrations/0036_inbox_message_search.sql", "utf8"));
  await pg.exec(readFileSync("drizzle/migrations/0038_inbox_message_search_fast.sql", "utf8"));
  await pg.exec(readFileSync("drizzle/migrations/0040_inbox_message_search_like.sql", "utf8"));
  const search = async (caller: string | null, owner: string, term: string) => {
    await pg.query("delete from public.session_user_id");
    if (caller) await pg.query("insert into public.session_user_id values ($1)", [caller]);
    const { rows } = await pg.query<{ body: string }>("select body from public.search_inbox_messages($1, $2)", [owner, term]);
    return rows.map((r) => r.body);
  };
  return { pg, search };
};

describe("search_inbox_messages", () => {
  it("finds messages ignoring accents and case, only in the requested account", async () => {
    const { search } = await db();
    expect(await search(OWNER, OWNER, "OLA, VIM")).toEqual(["Olá, vim pelo Instagram"]);
    expect(await search(OWNER, OWNER, "olá")).toEqual(["Olá, vim pelo Instagram"]);
  });

  it("treats % and _ as plain text", async () => {
    const { search } = await db();
    expect(await search(OWNER, OWNER, "50%")).toEqual(["Desconto de 50% hoje"]);
    expect(await search(OWNER, OWNER, "de_50")).toEqual([]);
  });

  it("lets an admin search a client account (impersonation)", async () => {
    const { search } = await db();
    expect(await search(ADMIN, OWNER, "instagram")).toEqual(["Olá, vim pelo Instagram"]);
  });

  it("blocks other accounts, blocked access and anonymous calls", async () => {
    const { search } = await db();
    await expect(search(OTHER, OWNER, "olá")).rejects.toThrow(/sem permissão/);
    await expect(search(BLOCKED, BLOCKED, "olá")).rejects.toThrow(/sem permissão/);
    expect(await search(null, OWNER, "olá")).toEqual([]);
    expect(await search(OWNER, OWNER, "o")).toEqual([]);
  });

  it("is callable by signed-in users only", async () => {
    const { pg } = await db();
    const { rows } = await pg.query<{ anon: boolean; auth: boolean }>(`select
      has_function_privilege('anon', 'public.search_inbox_messages(uuid, text)', 'execute') as anon,
      has_function_privilege('authenticated', 'public.search_inbox_messages(uuid, text)', 'execute') as auth`);
    expect(rows[0]).toEqual({ anon: false, auth: true });
  });

  it("keeps the normalizer inlinable (no fixed search_path), so big accounts stay fast", async () => {
    const { pg } = await db();
    const { rows } = await pg.query<{ proconfig: string[] | null; provolatile: string }>(
      "select proconfig, provolatile from pg_proc where proname = 'inbox_search_normalize'");
    expect(rows).toEqual([{ proconfig: null, provolatile: "i" }]);
  });
});
