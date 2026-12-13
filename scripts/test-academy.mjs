// Run with @electric-sql/pglite installed alongside this script. No remote database.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const migration = (name) =>
  readFileSync("supabase/migrations/" + name + ".sql", "utf8");
const crm = migration("20261103120000_crm_trial_access");
const user = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
await db.exec(`
 create role authenticated;
 create role anon;
 create role service_role;
 create schema auth;
 create schema storage;
 grant usage on schema auth,storage to authenticated;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
 create table profiles(user_id uuid,bloqueado boolean);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 create function auth.role() returns text language sql as $$select 'authenticated'::text$$;
 create function public.has_role(uuid,text) returns boolean language sql as $$select current_setting('test.admin')::boolean$$;
 create table storage.buckets(id text,name text,public boolean,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant select,insert on storage.objects to authenticated;
 create policy crm_active_access on storage.objects as restrictive for all to authenticated using(false);
 set test.admin='false';
 set test.uid='${user}';
 ${crm.slice(0, crm.indexOf("CREATE OR REPLACE FUNCTION public.admin_list_crm_access"))}
 ${migration("20261213120000_academy")}
 insert into auth.users values ('${user}',now()),('${other}',now()-interval '61 days');
 set role authenticated;
 set test.admin='true';
 insert into academy_students(user_id,modules) values ('${user}','{growth}'),('${other}','{crm}');
 insert into academy_lessons(module,title,track,position,pdf)
 select m,m,'A',1,m||'/file.pdf' from unnest(array['crm','growth','comercial']) m;
 insert into storage.objects select 'academy',pdf from academy_lessons;
 set test.admin='false';
`);
const rows = async (sql) => (await db.query(sql)).rows;
assert.deepEqual(await rows("select module from academy_lessons"), [
  { module: "crm" },
]);
assert.deepEqual(await rows("select name from storage.objects"), [
  { name: "crm/file.pdf" },
]);
await assert.rejects(
  db.exec("insert into academy_students(user_id) values(gen_random_uuid())"),
  /row-level security/,
);
await assert.rejects(
  db.exec("insert into storage.objects values('academy','crm/fake.pdf')"),
  /row-level security/,
);
await db.exec(
  "insert into academy_progress(lesson_id) select id from academy_lessons",
);
assert.equal((await rows("select * from academy_progress")).length, 1);
await db.exec(`set test.uid='${other}'`);
assert.deepEqual(await rows("select * from academy_progress"), []);
assert.deepEqual(await rows("select name from storage.objects"), [
  { name: "crm/file.pdf" },
]);
await db.exec(
  `reset role; update crm_account_access set trial_started_at=now()-interval '61 days',trial_ends_at=now()-interval '1 day' where user_id='${user}'; set role authenticated; set test.uid='${user}'`,
);
assert.deepEqual(await rows("select module from academy_lessons"), [
  { module: "growth" },
]);
assert.deepEqual(await rows("select name from storage.objects"), [
  { name: "growth/file.pdf" },
]);
await db.close();
