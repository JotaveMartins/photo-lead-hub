// Isolated PostgreSQL fixture only. Does not connect to production.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
const a='00000000-0000-0000-0000-000000000001', b='00000000-0000-0000-0000-000000000002', admin='00000000-0000-0000-0000-000000000003';
const evA='10000000-0000-0000-0000-000000000001', evB='10000000-0000-0000-0000-000000000002';
let checks=0;
const check=(value,expected)=>{assert.deepEqual(value,expected);checks++;};
const denied=async(fn,code='42501')=>{await assert.rejects(fn,e=>e.code===code);checks++;};
const actor=async(uid,role='authenticated')=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('test.uid',$1,false)",[uid]);await db.exec(`SET ROLE ${role}`);};
const migration=readFileSync('supabase/migrations/20261213000000_equipamentos.sql','utf8');
try {
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
 GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;
 CREATE TABLE auth.users(id uuid primary key);
 INSERT INTO auth.users VALUES('${a}'),('${b}'),('${admin}');
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
 CREATE FUNCTION public.has_role(uid uuid,role_name text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT uid='${admin}'::uuid AND role_name='admin' $$;
 CREATE FUNCTION public.has_active_crm_access(uid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT uid IS NOT NULL $$;
 CREATE TABLE public.events(id uuid primary key, user_id uuid not null, titulo text);
 INSERT INTO public.events VALUES('${evA}','${a}','Formatura'),('${evB}','${b}','Casamento');
 GRANT SELECT ON public.events TO authenticated;`);
 await db.exec(migration);
 await db.exec(migration); checks++; // reaplicar não quebra

 await actor(a);
 const cabine=(await db.query("INSERT INTO equipamentos(user_id,nome,categoria,quantidade,montagem_min,desmontagem_min) VALUES($1,'Cabine 360','Cabines',2,120,60) RETURNING id",[a])).rows[0].id;
 await db.query("INSERT INTO equipamento_alocacoes(user_id,equipamento_id,event_id,quantidade,inicio,fim) VALUES($1,$2,$3,1,'2026-12-19 20:00-03','2026-12-20 04:00-03')",[a,cabine,evA]); checks++;
 // outra conta não pode usar o evento de B nem alocar em nome de B
 await denied(()=>db.query("INSERT INTO equipamento_alocacoes(user_id,equipamento_id,event_id,inicio,fim) VALUES($1,$2,$3,'2026-12-19 20:00-03','2026-12-19 22:00-03')",[a,cabine,evB]));
 await denied(()=>db.query("INSERT INTO equipamentos(user_id,nome) VALUES($1,'forjado')",[b]));
 // regras de consistência
 await denied(()=>db.query("INSERT INTO equipamento_alocacoes(user_id,equipamento_id,event_id,inicio,fim) VALUES($1,$2,$3,'2026-12-19 22:00-03','2026-12-19 20:00-03')",[a,cabine,evA]),'23514');
 await denied(()=>db.query("INSERT INTO equipamento_alocacoes(user_id,equipamento_id,situacao,inicio,fim) VALUES($1,$2,'reservado','2026-12-19 20:00-03','2026-12-19 22:00-03')",[a,cabine]),'23514');
 await db.query("INSERT INTO equipamento_alocacoes(user_id,equipamento_id,situacao,inicio,fim) VALUES($1,$2,'manutencao','2026-12-14 08:00-03','2026-12-16 18:00-03')",[a,cabine]); checks++;

 // disponibilidade: janela do mesmo evento, janela encostando na montagem e janela livre
 const disp=async(i,f)=>(await db.query('SELECT nome,quantidade,em_uso,disponivel FROM equipamentos_disponiveis($1,$2,$3)',[a,i,f])).rows;
 check(await disp('2026-12-19 21:00-03','2026-12-19 23:00-03'),[{nome:'Cabine 360',quantidade:2,em_uso:1,disponivel:1}]);
 check(await disp('2026-12-20 04:30-03','2026-12-20 06:00-03'),[{nome:'Cabine 360',quantidade:2,em_uso:1,disponivel:1}]); // conta a montagem de 2h antes
 check(await disp('2026-12-21 10:00-03','2026-12-21 12:00-03'),[{nome:'Cabine 360',quantidade:2,em_uso:0,disponivel:2}]);
 check(await disp('2026-12-15 10:00-03','2026-12-15 12:00-03'),[{nome:'Cabine 360',quantidade:2,em_uso:1,disponivel:1}]); // manutenção

 await actor(b);
 check((await db.query('SELECT * FROM equipamentos')).rows.length,0);
 check((await db.query('SELECT * FROM equipamento_alocacoes')).rows.length,0);
 check((await db.query('SELECT * FROM equipamentos_disponiveis($1,$2,$3)',[a,'2026-12-19 21:00-03','2026-12-19 23:00-03'])).rows.length,0);
 check((await db.query("UPDATE equipamentos SET nome='x' WHERE id=$1 RETURNING id",[cabine])).rows.length,0);

 await actor(admin);
 check((await db.query('SELECT * FROM equipamentos')).rows.length,1);

 await actor('', 'anon');
 await denied(()=>db.query('SELECT * FROM equipamentos'));
 await denied(()=>db.query('SELECT * FROM equipamentos_disponiveis($1,now(),now()+interval \'1 hour\')',[a]));

 // apagar o evento remove as alocações dele
 await db.exec('RESET ROLE');
 await db.query('DELETE FROM events WHERE id=$1',[evA]);
 check((await db.query('SELECT situacao FROM equipamento_alocacoes')).rows,[{situacao:'manutencao'}]);
 console.log(`${checks} equipment checks passed.`);
} finally { await db.close(); }
