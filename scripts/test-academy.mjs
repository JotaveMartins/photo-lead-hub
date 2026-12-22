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
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant select,insert on storage.objects to authenticated;
 create policy crm_active_access on storage.objects as restrictive for all to authenticated using(false);
 set test.admin='false';
 set test.uid='${user}';
 ${crm.slice(0, crm.indexOf("CREATE OR REPLACE FUNCTION public.admin_list_crm_access"))}
 ${migration("20261214180000_academy_lgpd")}
 insert into auth.users values ('${user}',now()),('${other}',now()-interval '61 days');
 set role authenticated;
 set test.admin='true';
 insert into academy_students(user_id,modules) values ('${user}','{growth}'),('${other}','{crm}');
 insert into academy_lessons(module,title,track,position,pdf,video_url)
 select m,m,'A',1,m||'/file.pdf','https://vimeo.com/1' from unnest(array['crm','growth','comercial']) m;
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
// Link de vídeo precisa ser https e PDF precisa ficar na pasta do módulo.
await db.exec("set test.admin='true'");
await assert.rejects(
  db.exec("insert into academy_lessons(module,title,track,video_url) values('crm','x','A','javascript:alert(1)')"),
  /check constraint/,
);
await assert.rejects(
  db.exec("insert into academy_lessons(module,title,track,pdf) values('crm','x','A','growth/a.pdf')"),
  /check constraint/,
);
await db.exec("set test.admin='false'");
// LGPD: aceite só da própria conta, sem editar nem apagar, e com o termo marcado.
await db.exec(
  "insert into lgpd_consents(terms_version,accepted_terms,marketing_consent) values('v1',true,true)",
);
assert.equal((await rows("select user_id from lgpd_consents"))[0].user_id, user);
await assert.rejects(
  db.exec("insert into lgpd_consents(terms_version,accepted_terms) values('v1',false)"),
  /check constraint/,
);
await assert.rejects(
  db.exec(`insert into lgpd_consents(user_id,terms_version,accepted_terms) values('${other}','v1',true)`),
  /permission denied/,
);
await assert.rejects(db.exec("update lgpd_consents set marketing_consent=false"), /permission denied/);
await assert.rejects(db.exec("delete from lgpd_consents"), /permission denied/);
await db.exec(`set test.uid='${other}'`);
assert.deepEqual(await rows("select * from lgpd_consents"), []);
await db.exec("set test.admin='true'");
assert.equal((await rows("select * from lgpd_consents")).length, 1);
// Capas e banner: aluno vê, só o administrador altera, e só caminhos de imagem gerados pelo CRM.
await db.exec(`reset role; ${migration("20261217230000_academy_covers")}; set role authenticated`);
await db.exec("set test.admin='true'");
await db.exec(
  "insert into academy_tracks(module,name,cover,position) values('crm','A','covers/0f0e8a2c-6b7a-4a59-9a43-1c2d3e4f5a6b.png',1)",
);
await db.exec("insert into academy_settings(banner) values('banner/0f0e8a2c-6b7a-4a59-9a43-1c2d3e4f5a6b.webp')");
await assert.rejects(
  db.exec("insert into academy_tracks(module,name,cover) values('crm','B','../academy/crm/file.pdf')"),
  /check constraint/,
);
await assert.rejects(db.exec("insert into academy_settings(id) values(false)"), /check constraint/);
await db.exec("set test.admin='false'");
assert.equal((await rows("select * from academy_tracks")).length, 13);
// Grade inicial entra como rascunho: o aluno não vê; o administrador vê e só publica com vídeo ou PDF.
assert.deepEqual(await rows("select module from academy_lessons"), [{ module: "crm" }]);
await db.exec("set test.admin='true'");
assert.equal((await rows("select * from academy_lessons where not published")).length, 17);
await assert.rejects(
  db.exec("update academy_lessons set published=true where title='Leads'"),
  /check constraint/,
);
await db.exec("update academy_lessons set published=true, video_url='https://youtu.be/abcdefghijk' where title='Termos primordiais'");
await db.exec("insert into academy_lessons(module,title,track,video_url) values('marketing','Tráfego','Meta Ads','https://vimeo.com/2')");
await assert.rejects(
  db.exec("insert into academy_lessons(module,title,track,video_url) values('outra','x','A','https://vimeo.com/2')"),
  /check constraint/,
);
await db.exec("set test.admin='false'");
assert.deepEqual(await rows("select title from academy_lessons"), [{ title: "crm" }]);
await db.exec(`set test.uid='${user}'`);
assert.deepEqual(await rows("select title from academy_lessons order by title"), [
  { title: "Termos primordiais" },
  { title: "growth" },
]);
await db.exec(`set test.uid='${other}'`);
assert.equal((await rows("select banner from academy_settings")).length, 1);
await assert.rejects(
  db.exec("insert into academy_tracks(module,name) values('growth','Invasor')"),
  /row-level security/,
);
assert.equal((await db.query("update academy_tracks set position=9 returning *")).rows.length, 0);
assert.equal((await db.query("delete from academy_settings returning *")).rows.length, 0);
await assert.rejects(
  db.exec("insert into storage.objects values('academy-covers','covers/x.png')"),
  /row-level security/,
);
console.log("academy + lgpd + capas: ok");
// Academy por tipo de conta: cliente da assessoria vê tudo; teste e plano só do CRM veem CRM e o que o admin liberar.
await db.exec(`reset role; ${migration("20261218180000_academy_acesso_por_plano")};
  insert into crm_access_audit(user_id,new_access) select '${user}','{}' where false;
  update crm_account_access set mode='legacy', trial_started_at=null, trial_ends_at=null where user_id='${user}';
  update crm_account_access set mode='trial', trial_started_at=now(), trial_ends_at=now()+interval '30 days' where user_id='${other}';
  set role authenticated; set test.admin='false'`);
const mods = async () => (await rows("select unnest(public.academy_modules()) m order by 1")).map((r) => r.m).join();
await db.exec(`set test.uid='${user}'`);
assert.equal(await mods(), "comercial,crm,financas,growth,marketing");
await db.exec(`set test.uid='${other}'`);
assert.equal(await mods(), "crm");
await db.exec(`reset role; update academy_students set modules='{crm,growth}' where user_id='${other}'; update crm_account_access set mode='manual', plan='anual', valid_until=now()+interval '1 year' where user_id='${other}'; set role authenticated`);
assert.equal(await mods(), "crm,growth");
await assert.rejects(db.exec(`select public.admin_manage_crm_access('${other}','grant_cliente')`), /Somente administradores/);
console.log("academy por tipo de conta: ok");

// Aluno só da Academy: áreas liberadas na Academy, nada do CRM, e bloqueio fecha tudo.
await db.exec(`reset role; ${migration("20261222230000_academy_somente_aluno")}; ${migration("20261222230000_academy_somente_aluno")};
  alter table profiles add primary key (user_id);
  create or replace function public.has_role(uuid,text) returns boolean language sql as $$select current_setting('test.admin')::boolean and $1 = '${user}'$$;
  set role authenticated; set test.admin='true'; set test.uid='${user}'`);
const student = "00000000-0000-0000-0000-000000000003";
await db.exec(`reset role; insert into auth.users values ('${student}',now()); set role authenticated`);
const granted = (await rows(`select public.admin_manage_crm_access('${student}','grant_academy') r`))[0].r;
assert.equal(granted.status, "academy");
assert.equal(granted.allowed, false);
await db.exec(`select public.admin_manage_crm_access('${other}','grant_academy')`);
await db.exec(`set test.admin='false'; set test.uid='${student}'`);
assert.equal(await mods(), "comercial,crm,financas,growth,marketing");
assert.equal((await rows(`select public.has_active_crm_access('${student}') a`))[0].a, false);
await assert.rejects(db.exec(`select public.admin_manage_crm_access('${student}','grant_cliente')`), /Somente administradores/);
// Quem já tinha liberação por área mantém a escolha do admin.
await db.exec(`set test.uid='${other}'`);
assert.equal(await mods(), "crm,growth");
await db.exec(`reset role; insert into profiles values ('${student}',true); set role authenticated; set test.uid='${student}'`);
assert.equal(await mods(), "");
// Assinou o CRM: volta a ter acesso e mantém as áreas.
await db.exec(`reset role; delete from profiles; set role authenticated; set test.admin='true'; set test.uid='${user}';
  select public.admin_manage_crm_access('${student}','grant_anual'); set test.admin='false'; set test.uid='${student}'`);
assert.equal((await rows(`select public.has_active_crm_access('${student}') a`))[0].a, true);
assert.equal(await mods(), "comercial,crm,financas,growth,marketing");
console.log("aluno só da academy: ok");

await db.close();
