/* global __dirname */
const {PGlite}=require('@electric-sql/pglite');const fs=require('fs'),ROOT=process.env.DOSR_ROOT||require('path').join(__dirname,'../..');let bad=0;const is=(n,g,w)=>{const o=JSON.stringify(g)===JSON.stringify(w);if(!o)bad++;console.log((o?'ok   ':'FAIL ')+n+(o?'':' got '+JSON.stringify(g)))};
(async()=>{const db=new PGlite();const U='00000000-0000-0000-0000-000000000001',V='00000000-0000-0000-0000-000000000002';
await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;
create table public.stacks(id uuid primary key default gen_random_uuid(), user_id uuid, compound_name text); insert into stacks(user_id,compound_name) values('${U}','A');`);
await db.exec(fs.readFileSync(ROOT+'/supabase/migrations/0012_settings.sql','utf8'));
await db.exec(`grant select,insert,update on public.user_settings to authenticated; insert into auth.users values('${U}'),('${V}'); insert into user_settings(user_id,theme) values('${U}','dark'),('${V}','dark');`);
const m=fs.readFileSync(ROOT+'/supabase/migrations/0044_stack_item_plan_and_deletes.sql','utf8');await db.exec(m);await db.exec(m);is('runs without 0041/0043, twice',1,1);
is('rows untouched',(await db.query('select compound_name,item_start from stacks')).rows,[{compound_name:'A',item_start:null}]);
const as=async(u,f,role='authenticated')=>{await db.exec(`set t.uid='${u}'; set role ${role};`);try{return await f()}catch(e){return 'ERR '+e.message}finally{await db.exec('reset role')}};
const note=(l,a,c)=>db.query('select note_deletes($1,$2,$3)',[l,a,c]).then(r=>r.rows[0].note_deletes?'ok':'none');const get=async(u)=>{const d=(await db.query('select deleted_ids d from user_settings where user_id=$1',[u])).rows[0]?.d;return d&&Object.fromEntries(Object.entries(d).map(([k,v])=>[k,Object.keys(v).sort()]))};
await as(U,()=>note('doses',['1','2'],[]));await as(U,()=>note('doses',['3'],['1']));await as(U,()=>note('weights',['2026-12-01'],[]));
is('two saves merge, put back clears',await get(U),{doses:['2','3'],weights:['2026-12-01']});is('other account untouched',await get(V),null);
await as(U,()=>db.query(`insert into user_settings(user_id,theme) values('${U}','light') on conflict(user_id) do update set theme='light'`));is('an old version saving settings keeps it',(await get(U)).doses,['2','3']);
await as(U,()=>note('doses',Array.from({length:1000},(_,i)=>'n'+i),[]));is('kept to 1000',(await get(U)).doses.length,1000);
is('signed out refused',/^ERR/.test(await as('',()=>note('doses',['1'],[]),'anon')),true);is('no user refused',/not signed in/.test(await as('',()=>note('doses',['1'],[]))),true);is('bad list refused',/bad list/.test(await as(U,()=>note('a b',['1'],[]))),true);is('empty and null args',await as(U,()=>note('doses',null,null)),'ok');
await db.exec(`delete from auth.users where id='${U}'`);is('account deletion clears it',await get(U),undefined);is('no settings row: says so',await as(U,()=>note('doses',['1'],[])),'none');
console.log(bad?bad+' FAILED':'sql ok');process.exit(bad?1:0)})().catch(e=>{console.log('THROWN',e.message);process.exit(1)})
