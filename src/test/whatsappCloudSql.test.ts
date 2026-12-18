import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const OWNER = "00000000-0000-0000-0000-000000000001";

// Banco mínimo: whatsapp_instances como na produção e auth.role() controlável.
const setup = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table public.session_role (r text);
  create function auth.role() returns text language sql stable as $$ select r from public.session_role limit 1 $$;
  create table public.whatsapp_instances (
    id uuid primary key default gen_random_uuid(), user_id uuid, name text not null,
    status text, phone_number text, created_at timestamptz default now(), updated_at timestamptz default now()
  );
`;

const db = async () => {
  const pg = new PGlite();
  await pg.exec(setup);
  const migration = readFileSync("drizzle/migrations/0042_whatsapp_cloud_api.sql", "utf8");
  await pg.exec(migration);
  await pg.exec(migration); // pode rodar de novo sem erro
  const as = async (role: string | null) => {
    await pg.query("delete from public.session_role");
    if (role) await pg.query("insert into public.session_role values ($1)", [role]);
  };
  return { pg, as };
};

describe("migração do WhatsApp oficial", () => {
  it("conexões antigas viram evolution e o navegador não cria conexão oficial", async () => {
    const { pg, as } = await db();
    await as("authenticated");
    await pg.query("insert into public.whatsapp_instances (user_id, name) values ($1, 'Comercial')", [OWNER]);
    const { rows } = await pg.query<{ provider: string }>("select provider from public.whatsapp_instances");
    expect(rows).toEqual([{ provider: "evolution" }]);
    await expect(pg.query("insert into public.whatsapp_instances (user_id, name, provider) values ($1, 'x', 'cloud_api')", [OWNER]))
      .rejects.toThrow(/backend/);
    await expect(pg.query("update public.whatsapp_instances set provider = 'cloud_api'")).rejects.toThrow(/backend/);
    // Mudar outros campos continua permitido.
    await pg.query("update public.whatsapp_instances set name = 'Vendas'");
  });

  it("o backend cria a conexão oficial e valores fora da lista são recusados", async () => {
    const { pg, as } = await db();
    await as("service_role");
    const { rows } = await pg.query<{ id: string }>(
      "insert into public.whatsapp_instances (user_id, name, provider) values ($1, 'Oficial', 'cloud_api') returning id", [OWNER]);
    await pg.query(
      "insert into public.whatsapp_cloud_accounts (instance_id, user_id, waba_id, phone_number_id, access_token) values ($1, $2, '1', '2', 't')",
      [rows[0].id, OWNER]);
    await expect(pg.query("insert into public.whatsapp_instances (user_id, name, provider) values ($1, 'x', 'outro')", [OWNER]))
      .rejects.toThrow();
    // Apagar a conexão apaga o token junto.
    await pg.query("delete from public.whatsapp_instances where id = $1", [rows[0].id]);
    const left = await pg.query("select * from public.whatsapp_cloud_accounts");
    expect(left.rows).toEqual([]);
  });

  it("a tabela de tokens fica fechada para anon e authenticated", async () => {
    const { pg } = await db();
    const { rows } = await pg.query<{ rls: boolean }>("select relrowsecurity as rls from pg_class where relname = 'whatsapp_cloud_accounts'");
    expect(rows[0].rls).toBe(true);
    const grants = await pg.query<{ grantee: string }>(
      "select distinct grantee from information_schema.role_table_grants where table_name = 'whatsapp_cloud_accounts' and grantee in ('anon','authenticated')");
    expect(grants.rows).toEqual([]);
    const policies = await pg.query("select * from pg_policies where tablename = 'whatsapp_cloud_accounts'");
    expect(policies.rows).toEqual([]);
  });
});
