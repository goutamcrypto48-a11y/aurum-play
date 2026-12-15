import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { setup, identities } from './db.mjs';
import { createOrderIssuer } from '../server/payment-order.mjs';
import { settings, proof, post } from './payment-fixture.mjs';

const claims = name => ({ sub: identities[name].id, session_id: identities[name].session_id,
  is_anonymous:false, aal:'aal1', role:'authenticated', exp:Math.floor(Date.now()/1000)+300 });
const order = () => ({requestId:randomUUID(), coins:200});
async function fixture(t) {
  const {db, hub} = await setup();
  t.after(()=>db.close());
  const alice = (await hub('alice','accept',{version:'practice-v1'})).player;
  await hub('bob','accept',{version:'practice-v1'});
  const options = {merchant:settings.merchant, orderKey:randomBytes(32),
    transaction: work=>db.transaction(work), verifySession: async name=>identities[name] && claims(name)};
  return {db,hub,alice,options,issue:createOrderIssuer(options)};
}
test('order is bound to a verified current session and never accepts client ownership', async t=>{
  const {db,options,issue} = await fixture(t);
  for(const bad of [{owner:'bob'}, {player:randomUUID()}, {merchant:randomUUID()}, {utr:'123456789012'},
     {coins:199},{coins:201.1},{coins:100001},{coins:'200'},{requestId:'bad'}])
    await assert.rejects(issue('alice',{...order(),...bad}),/Invalid order/);
  for(const name of ['missing','super','eve','']) await assert.rejects(issue(name,order()),/session/);
  for(const bad of [{session_id:identities.bob.session_id},{exp:0},{role:'service_role'},{is_anonymous:true}])
    await assert.rejects(createOrderIssuer({...options,verifySession:()=>({...claims('alice'),...bad})})('alice',order()),/session/);
  await db.query("insert into auth.mfa_factors values($1,'verified')",[identities.alice.id]);
  await assert.rejects(issue('alice',order()),/session/);
  await db.query("update aurum.players set suspended=true where id=$1",[identities.bob.id]);
  await assert.rejects(issue('bob',order()),/session/);
  await db.query('delete from auth.sessions where user_id=$1',[identities.alice.id]);
  await assert.rejects(createOrderIssuer({...options,verifySession:()=>({...claims('alice'),aal:'aal2'})})('alice',order()),/session/);
  assert.equal((await db.query('select * from aurum.payment_orders')).rows.length,0);
});
test('order retry survives restart, rejects changes, isolates players and returns final state',async t=>{
  const {db,hub,issue,options,alice} = await fixture(t);
  const req = order(), pending = await issue('alice',req);
  assert.deepEqual(pending,{id:pending.id,coins:200,paise:20000,state:'pending'});
  assert.deepEqual(await createOrderIssuer(options)('alice',req),pending);
  await assert.rejects(issue('alice',{...req,coins:201}),/conflict/);
  await assert.rejects(issue('alice',order()),/history/);
  const other = await issue('bob',req);
  assert.notEqual(other.id,pending.id);
  assert.equal((await hub('alice')).player.coins,0);
  assert.equal((await db.query('select * from aurum.payment_log')).rows.length,2);
  const {rows:[saved]}=await db.query('select created_at from aurum.payment_orders where id=$1',[pending.id]);
  const event=proof({created_at:new Date(saved.created_at).toISOString(),id:pending.id,coins:200,merchant:settings.merchant,player:alice.code});
  assert.equal(await post(db,event),'approved');
  assert.equal((await issue('alice',req)).state,'approved');
  assert.equal((await hub('alice')).player.coins,200);
  assert.equal((await hub('bob')).player.coins,0);
});
test('hourly cap survives completed orders and preserves exact retries', async t=>{
  const {db,issue} = await fixture(t);
  let last;
  for (let i=0;i<5;i++) {
    last=order();
    const {id}=await issue('alice',last);
    await db.query("update aurum.payment_orders set state='failed',next_check=null where id=$1",[id]);
  }
  await assert.rejects(issue('alice',order()),/history/);
  assert.equal((await issue('alice',last)).state,'failed');
});

import {createReferenceRecorder} from '../server/payment-order.mjs';
test('a UTR binds only a prior authenticated order, stays pending and must match later evidence',async t=>{
 const {db,hub,alice,options,issue}=await fixture(t);
 const request=order(),utr='015982372108',params={...request,utr};
 assert.throws(()=>createReferenceRecorder(options),/Separate/);
 assert.throws(()=>createReferenceRecorder({...options,utrKey:options.orderKey}),/Separate/);
 const claim=createReferenceRecorder({...options,utrKey:settings.utrKey});
 await assert.rejects(claim('alice',params),/Original order/);
 const o=await issue('alice',request);
 await assert.rejects(claim('bob',params),/Original order/);
 await assert.rejects(claim('alice',{...params,coins:700}),/Original order/);
 for(const bad of ['000000000000','1',123456789012,'not a UTR'])await assert.rejects(claim('alice',{...params,utr:bad}),/reference/);
 const ref=await claim('alice',params);
 assert.deepEqual(ref,{id:o.id,state:'pending',reference_received:true});
 assert.deepEqual(await claim('alice',params),ref);
 assert.equal((await hub('alice')).player.coins,0);
 const rows=(await db.query('select * from aurum.order_references')).rows;
 assert.equal(rows.length,1);assert.ok(!JSON.stringify(rows).includes(utr));
 await issue('bob',request);
 await assert.rejects(claim('bob',params),/unavailable/);
 await assert.rejects(claim('alice',{...params,utr:'123456789101'}),/unavailable/);
 const record={...o,merchant:settings.merchant,player:alice.code,created_at:new Date().toISOString()};
 await assert.rejects(post(db,proof(record)),/mismatch/);
 assert.equal((await hub('alice')).player.coins,0);
 const approved=proof(record,{utr});
 assert.equal(await post(db,approved),'approved');
 assert.equal((await claim('alice',params)).state,'approved');
 assert.equal((await hub('alice')).player.coins,200);
});
