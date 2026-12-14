import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, identities } from './db.mjs';
import { orderFor, openOrder, proof, post, uid } from './payment-fixture.mjs';

async function fixture(t) {
  const {db,as,hub}=await setup();
  t.after(()=>db.close());
  const alice=(await hub('alice','accept',{version:'practice-v1'})).player;
  const bob=(await hub('bob','accept',{version:'practice-v1'})).player;
  const review=async(who,action,args,key=uid(),claims={})=>
    (await as(who,'select public.staff_review($1,$2,$3) r',[action,key,JSON.stringify(args)],claims))[0].r;
  return {db,as,hub,alice,bob,review};
}
test('review is MFA and role limited, paginated and does not expose picks from pending games',async t=>{
  const {db,alice,bob,as,review}=await fixture(t);
  const p={code:alice.code};
  await db.query("insert into aurum.results(owner_id,game,pick,outcome,won) select $1,'wingo',1,'2',false from generate_series(1,35)",[identities.alice.id]);
  await db.query("insert into aurum.timed_rounds(owner_id,selection,seconds,ready_at) values($1,$2,30,now()+interval '30 seconds')",[identities.alice.id,JSON.stringify({game:'wingo',pick:7})]);
  for(const name of ['alice','finance','support'])
    await assert.rejects(review(name,'games',p),/MFA|restricted/);
  await assert.rejects(review('super','games',p,uid(),{aal:'aal1'}),/MFA/);
  await assert.rejects(review('super','games',{...p,winner:'host'}));
  await assert.rejects(review('super','override',p));
  const a=await review('moderator','games',p);
  assert.equal(a.rounds.length,26);
  assert.deepEqual(Object.keys(a.timer).sort(),['game','ready']);
  const next=await review('super','games',{...p,before:a.rounds[24].id});
  assert.equal(next.rounds.length,10);
  assert.equal(next.rounds[0].id,a.rounds[25].id);
  assert.equal((await review('super','games',{code:bob.code})).rounds.length,0);
  await assert.rejects(review('super','games',{code:bob.code,before:a.rounds[0].id}));
  assert.equal((await db.query("select count(*)::int n from aurum.operations where action='review_games'")).rows[0].n,3);
  await assert.rejects(as('super','select * from aurum.order_reviews'),/permission denied/);
});
test('disputed purchase is unavailable until release or verified return with no double debit',async t=>{
  const {db,as,hub,alice,bob,review}=await fixture(t);
  const order=orderFor(alice.code);
  await openOrder(db,order);
  const e=proof(order), k=uid();
  const req={code:alice.code,order_id:order.id,purchase_id:e.id,reason:'Receiver ledger mismatch',revision:0};
  const history=async()=>(await as('alice',"select public.practice_payments('read',$1,'{}') r",[uid()]))[0].r;
  await assert.rejects(review('super','hold',req),/approved/);
  assert.equal(await post(db,e),'approved');
  for(const who of ['finance','alice','moderator','support'])await assert.rejects(review(who,'hold',req));
  for(const patch of [{code:bob.code},{purchase_id:uid()},{coins:1},{reason:''},{revision:5}])
    await assert.rejects(review('super','hold',{...req,...patch}));
  await assert.rejects(review('super','hold',req,uid(),{aal:'aal1'}),/MFA/);
  assert.equal((await hub('alice')).player.coins,200);
  const held=await review('super','hold',req,k);
  assert.equal(held.held,true);
  assert.deepEqual(await review('super','hold',req,k),held);
  await assert.rejects(review('super','hold',req),/Refresh/);
  const summary=await hub('alice');
  assert.equal(summary.player.coins,0);assert.equal(summary.store_held,200);
  assert.equal(summary.player.practice,alice.practice);assert.equal(summary.player.compound,alice.compound);
  assert.equal((await history()).rows[0].held,true);
  await assert.rejects(as('alice',"select public.practice_store('start_skill',$1,$2)",[uid(),JSON.stringify({consent:'fixed-skill-access-v1'})]),/Insufficient/);
  await review('super','release',{...req,revision:1,reason:'Bank receipt located'});
  assert.equal((await hub('alice')).player.coins,200);
  await review('super','hold',{...req,revision:2});
  const reversal=proof({...order,purchaseId:e.id},{kind:'reversal',original_id:e.id});
  assert.equal(await post(db,reversal),'reversed');
  assert.equal((await history()).rows[0].held,false);
  assert.equal((await hub('alice')).store_held,0);
  assert.equal((await hub('alice')).store_shortfall,0);
  await assert.rejects(review('super','release',{...req,revision:3}),/approved/);
  assert.equal((await db.query('select * from aurum.order_reviews')).rows.length,3);
  await assert.rejects(db.exec('delete from aurum.order_reviews'),/append-only/);
});
test('hosted rehearsal stays rollback-only',async t=>{
 const {db}=await fixture(t);
 const {readFile}=await import('node:fs/promises');
 const sql=await readFile(new URL('../supabase/tests/staff_order_review.sql',import.meta.url),'utf8');
 assert.match(sql,/rollback;\s*$/i);
 await db.exec(sql);
 assert.equal((await db.query('select count(*)::int n from aurum.order_reviews')).rows[0].n,0);
});
