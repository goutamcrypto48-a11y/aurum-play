// Disposable PostgreSQL with simulated Supabase Auth context. Never opens a network connection.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
const sql=path=>readFile(new URL('../supabase/'+path,import.meta.url),'utf8');
export const identities=Object.fromEntries(['alice','bob','eve','super','finance','moderator','support'].map(name=>[name,{id:crypto.randomUUID(),session_id:crypto.randomUUID()}]));
export async function setup(db=new PGlite()){
 await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth; grant usage on schema auth to authenticated;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now(),is_anonymous boolean default false,banned_until timestamptz);
 create table auth.mfa_factors(user_id uuid,status text,factor_type text default 'totp');
 create table auth.sessions(id uuid primary key,user_id uuid,user_agent text,created_at timestamptz,updated_at timestamptz,not_after timestamptz);
 create function auth.jwt() returns jsonb language sql as $$select current_setting('request.jwt.claims',true)::jsonb$$;
 create function auth.uid() returns uuid language sql as $$select (auth.jwt()->>'sub')::uuid$$;`);
 for(const file of (await readdir(new URL('../supabase/migrations/',import.meta.url))).sort()){
  if(file.endsWith('.sql'))await db.exec(await sql('migrations/'+file));
 }
 await db.exec(await sql('tests/practice_profile_isolation.sql'));
 for(const [name,{id,session_id}] of Object.entries(identities)){
   await db.query('insert into auth.users(id,email) values($1,$2)',[id,name+'@example.invalid']);
   await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[session_id,id]);
   if(['super','finance','moderator','support'].includes(name))await db.query('insert into aurum.staff values($1,$2)',[id,name]);
 }
 async function as(name,query,values=[],claims={}){
  const {id,session_id}=identities[name];
  return db.transaction(async tx=>{
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:id,session_id,is_anonymous:false,aal:'aal2',...claims})]);
    return (await tx.query(query,values)).rows;
  });
 }
 const hub=async(name,act='read',p={},k=crypto.randomUUID(),staff=false,claims)=>(await as(name,'select public.'+(staff?'staff':'practice')+'_hub($1,$2,$3) as value',[act,k,JSON.stringify(p)],claims))[0].value;
 const room=async(name,act,rid=null,invite=null,cell=null,rev=null)=>(await as(name,'select public.practice_room_action($1,$2,$3,$4,$5) as value',[act,rid,invite,cell,rev]))[0].value;
 // Test-only historical hold fixture; this database is disposable.
 async function seedLegacyRequest(name,amount){
  const {id,session_id}=identities[name],k=crypto.randomUUID();
  if(!Number.isSafeInteger(amount)||amount<100)throw Error('Invalid fixture amount');
  return db.transaction(async tx=>{
   await tx.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:id,session_id,is_anonymous:false,aal:'aal2'})]);
   await tx.query("select aurum.once_only($1,$2,'convert',$3::jsonb)",[id,k,JSON.stringify({amount})]);
   const rid=(await tx.query("insert into aurum.requests(owner_id,amount,status) values($1,$2,'pending') returning id",[id,amount])).rows[0].id;
   await tx.query("insert into aurum.events(request_id,actor,status,note) values($1,$2,'pending','Practice points reserved')",[rid,id]);
   await tx.query("select aurum.post($1,$2,'hold','Historical QA fixture',-$3::bigint)",[id,k,amount]);
   return rid;
  });
 }
 return {db,as,hub,room,seedLegacyRequest};
}
