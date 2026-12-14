import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './db.mjs';
import {fixtureMerchant} from './upi-fixture.mjs';
import {uid,settings,proof,post} from './payment-fixture.mjs';
async function start(t){
 const {db,as,hub}=await setup();t.after(()=>db.close());
 for(const name of ['alice','bob'])await hub(name,'accept',{version:'practice-v1'});
 const api=async(name,act,p={},k=uid())=>(await as(name,'select public.practice_upi($1,$2,$3) r',[act,k,JSON.stringify(p)]))[0].r;
 return {db,as,api,hub};
}
test('Disconnected checkout exposes neither payee nor order and rejects direct calls',async t=>{
 const {db,as,api}=await start(t);
 assert.deepEqual(await api('alice','read'),{enabled:false,order:null});
 await fixtureMerchant(db);
 await assert.rejects(api('alice','open',{coins:200}),/unavailable/);
 await assert.rejects(api('finance','read'),/Player required/);
 await assert.rejects(as('alice','select * from aurum.upi_merchant'),/permission denied/);
 assert.equal((await db.query('select * from aurum.payment_orders')).rows.length,0);
});
test('UPI orders resume by identity, with exact integer quantities, cancellation and retry protection',async t=>{
 const {db,api}=await start(t);await (await fixtureMerchant(db))();
 for(const coins of [199,200.1,'500',null,100001])await assert.rejects(api('alice','open',{coins}),/quantity/);
 await assert.rejects(api('alice','open',{coins:500,player:uid()}));
 const k=uid(),a=await api('alice','open',{coins:500},k);
 assert.equal(a.order.coins,500);
 assert.deepEqual(await api('alice','read'),a);
 assert.deepEqual(await api('alice','open',{coins:500}),a);
 assert.equal((await api('bob','read')).order,null);
 const id=a.order.id;
 await assert.rejects(api('bob','cancel',{id}));
 await assert.rejects(api('alice','open',{coins:1000}));
 assert.equal((await api('alice','cancel',{id})).order.state,'failed');
 assert.equal((await api('alice','open',{coins:500},k)).order.state,'failed');
 assert.equal((await api('alice','read')).order,null);
});
test('UTR remains pending until receipt and approval match. Duplicate references never issue credits',async t=>{
 const {db,api,hub}=await start(t);await (await fixtureMerchant(db))();
 const {id}= (await api('alice','open',{coins:200})).order;
 const o={id,player:(await hub('alice')).player.code,merchant:settings.merchant,coins:200,created_at:new Date().toISOString()};
 const utr='000123456789',e=proof(o,{utr});
 await assert.rejects(post(db,e),/reference/i);
 assert.equal((await db.query('select * from aurum.payment_claim(1)')).rows.length,0);
 await assert.rejects(api('bob','submit',{id,utr}));
 for(const invalid of [0,'000000000000','123','12345678901a'])await assert.rejects(api('alice','submit',{id,utr:invalid}));
 const submitted=await api('alice','submit',{id,utr});
 assert.equal(submitted.order.received,true);
 assert.ok(!JSON.stringify(submitted).includes(utr)&&!submitted.order.upiId);
 assert.deepEqual(await api('alice','submit',{id,utr}),submitted);
 const b=(await api('bob','open',{coins:200})).order;
 await assert.rejects(api('bob','submit',{id:b.id,utr}));
 await assert.rejects(api('alice','cancel',{id}));
 assert.equal((await hub('alice')).player.coins,0);
 await assert.rejects(post(db,proof(o)),/reference/i);
 await post(db,e);await post(db,e);
 assert.equal((await hub('alice')).player.coins,200);
 assert.equal((await hub('bob')).player.coins,0);
 assert.equal((await api('alice','read')).order,null);
});
test('native worker reconciles a signed bank receipt and independent approval to the original wallet only',async t=>{
 const {createUpiReconciler}=await import('../server/upi-reconciliation.mjs');
 const {packets}=await import('./payment-fixture.mjs');
 const {db,api,hub}=await start(t);await (await fixtureMerchant(db))();
 const pairs=new Map();
 for(const user of ['alice','bob']){
  const {id,coins}=(await api(user,'open',{coins:2000})).order;
  const utr=user==='alice'?'098765432100':'098765432101';
  await api(user,'submit',{id,utr});
  const order={id,coins,merchant:settings.merchant,player:(await hub(user)).player.code,created_at:new Date().toISOString()};
  pairs.set(id,packets(order,{utr:user==='alice'?utr:'999999999999'}));
 }
 const reconcile=createUpiReconciler({db,settings,receiptFor:async id=>pairs.get(id)[0],approvalFor:async id=>pairs.get(id)[1]});
 const results=await reconcile(2);
 assert.ok(results.includes('pending'));
 assert.equal((await hub('alice')).player.coins,2000);
 assert.equal((await hub('bob')).player.coins,0);
 assert.deepEqual(await reconcile(),[]);
});
