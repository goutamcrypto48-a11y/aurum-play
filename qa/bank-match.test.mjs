// Disposable local records only. No contact with payment or hosted services.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './db.mjs';
import {fixtureMerchant} from './upi-fixture.mjs';

export async function bankFixture(t){
 const env=await setup(),{db,as,hub}=env;
 t.after(()=>db.close());
 await fixtureMerchant(db);
 await db.exec("insert into auth.mfa_factors(user_id,status) select id,'verified' from aurum.staff where role in ('super','finance'); update aurum.upi_merchant set direct_enabled=true");
 const rpc=async(who,fn,act,p,claims={})=>(await as(who,'select public.'+fn+'($1,$2,$3) r',[act,crypto.randomUUID(),JSON.stringify(p)],claims))[0].r;
 const rows=[];
 for(const [who,coins,utr] of [['alice',200,'010101012345'],['bob',500,'020202022345']]){
   await hub(who,'accept',{version:'practice-v1'});
   const {order:{id}}=await rpc(who,'practice_upi','open',{coins});
   await rpc(who,'practice_upi','submit',{id,utr});
   rows.push({id,utr,paise:coins*100,direction:'CR',status:'POSTED',at:new Date().toISOString()});
 }
 const send=(act,items=rows,who='finance',claims={},attested=act==='apply')=>
   rpc(who,'match_upi_statement',act,{rows:items,attested},claims);
 const balances=async()=>[(await hub('alice')).player.coins,(await hub('bob')).player.coins];
 return {...env,rows,send,balances};
}
test('statement imports require finance, a live session, MFA and attestation',async t=>{
 const {rows,send,balances,db}=await bankFixture(t);
 for(const role of ['alice','support','moderator'])await assert.rejects(send('apply',rows,role));
 await assert.rejects(send('apply',rows,'finance',{aal:'aal1'}));
 await assert.rejects(send('apply',rows,'finance',{session_id:crypto.randomUUID()}));
 await assert.rejects(send('apply',rows,'finance',{},false));
 await db.exec("update auth.mfa_factors set status='unverified'");
 await assert.rejects(send('apply'));
 assert.deepEqual(await balances(),[0,0]);
});
test('statement preview is read only and a mismatched row rolls back all credits',async t=>{
 const {rows,send,balances}=await bankFixture(t);
 const [a,b]=rows;
 for(const patch of [{status:'FAILED'},{status:'REVERSED'},{status:'PENDING'},{direction:'DR'},{utr:a.utr},{id:a.id},{paise:20.01},{name:'extra'},{at:'bad'}])
   await assert.rejects(send('apply',[a,{...b,...patch}]));
 for(const patch of [{paise:20000},{utr:'030303032345'},{at:'2020-01-01T00:00:00.000Z'},{at:'2099-01-01T00:00:00.000Z'},{id:crypto.randomUUID()}]){
   const input=[a,{...b,...patch}];
   const preview=await send('preview',input);
   assert.equal(preview.count,1);
   assert.equal(preview.coins,200);
   await assert.rejects(send('apply',input));
   assert.deepEqual(await balances(),[0,0]);
 }
});
test('two verified entries post once and a second operator cannot issue them again',async t=>{
 const {rows,send,balances,db,hub}=await bankFixture(t);
 const practice=(await hub('alice')).player.practice;
 const before=await send('preview');
 assert.deepEqual(await balances(),[0,0]);
 assert.equal(before.count,2);assert.equal(before.coins,700);
 const done=await send('apply',rows,'super');
 assert.ok(done.results.every(r=>r.result==='posted'));
 assert.deepEqual(await balances(),[200,500]);
 await assert.rejects(send('apply'));
 assert.equal((await send('preview')).count,0);
 assert.deepEqual(await balances(),[200,500]);
 assert.equal((await hub('alice')).player.practice,practice);
 const ledger=(await db.query("select reason,coins from aurum.direct_events where kind='confirm'")).rows;
 assert.equal(ledger.length,2);
 assert.equal(ledger[0].reason,ledger[1].reason);
 for(const {utr} of rows)assert.ok(!JSON.stringify([before,done,ledger]).includes(utr));
});
