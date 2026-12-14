import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './db.mjs';
import {fixtureMerchant} from './upi-fixture.mjs';
import {uid,proof,settings,post} from './payment-fixture.mjs';

async function init(t){
 const {db,hub,as}=await setup(); t.after(()=>db.close());
 await fixtureMerchant(db);
 await db.query('update aurum.upi_merchant set direct_enabled=true');
 for(const who of ['alice','bob'])await hub(who,'accept',{version:'practice-v1'});
 const rpc=fn=>async(who,act,p={},key=uid(),claims={})=>(await as(who,'select public.'+fn+'($1,$2,$3) r',[act,key,JSON.stringify(p)],claims))[0].r;
 const upi=rpc('practice_upi'),review=rpc('review_coin_purchase'),history=rpc('practice_payments'),wallet=rpc('practice_store');
 const start=async(who,utr)=>{
  const {order}=await upi(who,'open',{coins:500});
  await upi(who,'submit',{id:order.id,utr});
  return order.id;
 };
 return {db,hub,as,upi,review,history,wallet,start};
}
test('direct UPI posts one provisional entry, isolated sync, MFA audit, decline and offender deferral',async t=>{
 const {db,hub,as,upi,review,history,wallet,start}=await init(t);
 const a=await hub('alice'),utr='001234567891',id=await start('alice',utr);
 const v=await upi('alice','submit',{id,utr});
 assert.equal(v.order.audit,'advance');assert.equal(v.enabled,true);
 assert.equal((await hub('alice')).player.coins,500);
 assert.equal((await wallet('alice','sync',{player:a.player.code})).provisional,500);
 await assert.rejects(wallet('bob','sync',{player:a.player.code}),/mismatch/);
 await assert.rejects(upi('bob','submit',{id,utr}));
 const row=(await history('finance','read')).rows[0];
 assert.equal(row.ending,'7891');assert.equal(row.audit,'advance');assert.equal(row.player,a.player.code);
 assert.ok(!JSON.stringify(row).includes(utr));
 const p={id,reason:'Missing from statement'};
 for(const who of ['bob','support','alice'])await assert.rejects(review(who,'reject',p),/MFA/);
 await assert.rejects(review('finance','reject',p,uid(),{aal:'aal1'}),/MFA/);
 await assert.rejects(review('super','confirm',{...p,utr:'987654321098'}),/match/);
 const k=uid();
 assert.equal((await review('super','reject',p,k)).change,-500);
 await review('super','reject',p,k);
 await assert.rejects(review('super','reject',p),/reviewed/);
 assert.equal((await hub('alice')).player.coins,0);
 assert.equal((await hub('alice')).instant_blocked,true);
 const next='123456789876',oid=await start('alice',next);
 assert.equal((await hub('alice')).player.coins,0);
 assert.equal((await upi('alice','read')).order.audit,'deferred');
 assert.equal((await review('finance','confirm',{id:oid,utr:next,reason:'Statement matched'})).change,500);
 assert.equal((await hub('alice')).player.coins,500);
 assert.equal((await hub('alice')).instant_blocked,true);
 assert.equal((await history('super','read')).summary.difference,0);
 assert.equal((await hub('bob')).player.coins,0);
 await assert.rejects(as('alice','select * from aurum.direct_events'));
 await assert.rejects(db.query('delete from aurum.direct_events'));
});
test('confirmation never doubles coins and reversal after skill use preserves shortfall',async t=>{
 const {db,hub,review,history,wallet,start}=await init(t);
 const utr='100099992345',id=await start('bob',utr),a=await hub('bob');
 const event=proof({id,merchant:settings.merchant,player:a.player.code,coins:500,created_at:new Date().toISOString()},{utr});
 await assert.rejects(post(db,event),/manual review/);
 assert.equal((await review('finance','confirm',{id,utr,reason:'Statement matched'})).change,0);
 assert.equal((await hub('bob')).player.coins,500);
 await wallet('bob','start_skill',{consent:'fixed-skill-access-v1'});
 assert.equal((await hub('bob')).player.coins,499);
 assert.equal((await review('super','revoke',{id,reason:'Reference disputed'})).change,-500);
 const after=await hub('bob');assert.equal(after.player.coins,0);assert.equal(after.store_shortfall,1);
 assert.equal(after.player.practice,a.player.practice);
 assert.equal((await history('super','read')).summary.difference,0);
 assert.equal((await history('bob','read')).rows[0].state,'reversed');
});
