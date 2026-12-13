import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {setup,identities} from './db.mjs';
let db,as,hub,room,a,b;
before(async()=>{
 ({db,as,hub,room}=await setup());
 a=(await hub('alice','accept',{version:'practice-v1'})).player;
 b=(await hub('bob','accept',{version:'practice-v1'})).player;
 await hub('eve','accept',{version:'practice-v1'});
});
after(async()=>db?.close());
const rpc=path=>async(name,act='read',p={},k=crypto.randomUUID(),claims)=>
 (await as(name,'select public.practice_'+path+'($1,$2,$3) r',[act,k,JSON.stringify(p)],claims))[0].r;
const center=rpc('center'),duel=rpc('challenge');
test('only assigned staff may enroll via staff UI, restricted center requires AAL2 super',async()=>{
 for(const [name,allowed] of [['super',true],['alice',false],['support',true]]){
  assert.equal((await as(name,'select public.practice_staff_eligible() ok',[],{aal:'aal1'}))[0].ok,allowed);
 }
 await assert.rejects(center('super','read',{},undefined,{aal:'aal1'}));
 await assert.rejects(center('moderator'));
 await assert.rejects(center('alice','toggle',{game:'k3',enabled:false,reason:'test'}));
});
test('pause prevents new and ongoing games server-side, permits closing and records actor',async()=>{
 const toggle=(game,enabled)=>center('super','toggle',{game,enabled,reason:'Maintenance'});
 const r=await room('alice','create');
 await toggle('tic',false);
 await assert.rejects(room('bob','join',null,r.invite),/paused/);
 await room('alice','cancel',r.id,null,null,r.revision);
 await toggle('tic',true);
 const {invite,id}=(await duel('bob','create',{game:'k3'})).current;
 await duel('alice','join',{invite});
 assert.equal((await toggle('k3',false)).controls.k3,false);
 await assert.rejects(duel('alice','pick',{id,pick:10}),/paused/);
 await assert.rejects(hub('alice','play',{game:'k3',pick:5}),/paused/);
 await duel('bob','close',{id});
 await toggle('k3',true);
 await toggle('sum',false);await assert.rejects(hub('bob','puzzle'),/paused/);await toggle('sum',true);
 assert.equal((await db.query("select * from aurum.operations where action='center_toggle' and actor=$1",[identities.super.id])).rows.length,6);
});
test('owner-only change counters and strict clocks, consent never extends a match',async()=>{
 const {invite,id}=(await duel('alice','create',{game:'sum'})).current;
 const current=(await duel('bob','join',{invite})).current;
 assert.ok(Math.abs(Date.parse(current.expires)-Date.now()-90000)<3000);
 assert.equal((await duel('bob','consent',{id,allow:true})).current.expires,current.expires);
 const rows=await as('alice','select * from public.practice_signals');
 assert.equal(rows.length,1);assert.deepEqual(Object.keys(rows[0]),['owner_id','revision']);
 assert.equal(rows[0].owner_id,identities.alice.id);
 assert.deepEqual(await as('eve','select * from public.practice_signals'),[]);
 await assert.rejects(as('alice','update public.practice_signals set revision=1'));
 await db.query("update aurum.challenges set expires=clock_timestamp()-interval '1 second' where id=$1",[id]);
 await assert.rejects(duel('alice','pick',{id,pick:10}));
 const r=await room('bob','create'),joined=await room('alice','join',null,r.invite);
 assert.ok(Math.abs(Date.parse(joined.expires_at)-Date.now()-120000)<3000);
});
test('notice confidentiality, idempotent delivery and read receipts',async()=>{
 const key=crypto.randomUUID(),p={code:b.code,reason:'Welcome aboard'};
 await center('super','notify',p,key);await center('super','notify',p,key);
 const {inbox}=await center('bob');assert.equal(inbox.length,1);
 const {id}=inbox[0];
 assert.equal((await center('alice')).inbox,null);await assert.rejects(center('alice','open',{id}));
 assert.ok((await center('bob','open',{id})).inbox[0].opened);
 assert.equal((await center('super')).delivered,1);
});
test('one earlier sponsor, verified skill and audited one-time promotional credit',async()=>{
 await assert.rejects(center('bob','refer',{code:b.code}));
 await assert.rejects(center('alice','refer',{code:b.code}));
 await center('bob','refer',{code:a.code});
 await assert.rejects(center('bob','refer',{code:a.code}));
 const p={code:b.code,reason:'Qualified practice referral'},key=crypto.randomUUID();
 await assert.rejects(center('super','approve',p,key));
 const {puzzle:q}=await hub('bob','puzzle');
 await hub('bob','play',{game:'sum',pick:q.a+q.b,challenge:q.challenge});
 assert.equal((await center('super')).queue[0].qualified,true);
 await center('super','approve',p,key);await center('super','approve',p,key);
 await assert.rejects(center('super','approve',p));
 const account=(await hub('alice')).player;
 assert.equal(account.promo,2500);assert.equal(account.practice,a.practice);
 assert.equal((await center('super')).report[0].wins,1);
 await center('eve','refer',{code:b.code});
 const code=(await hub('eve')).player.code;
 await center('super','decline',{code,reason:'Duplicate test'});
 assert.equal((await center('eve')).referral,'declined');
 assert.equal((await hub('bob')).player.promo,0);
});
