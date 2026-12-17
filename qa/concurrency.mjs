// Local disposable PostgreSQL only. Do not accept a deployment URL or shared data directory.
import {readFileSync,writeFileSync,cpSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {setup,identities} from './db.mjs';
const root=mkdtempSync('/tmp/aurum-pg-'),bin=process.env.PGBIN||'';
const run=(name,...args)=>execFileSync(join(bin,name),args,{encoding:'utf8',timeout:30000});
let active=null,pool;
const password=crypto.randomUUID(),port=31000+Math.floor(Math.random()*20000);
writeFileSync(join(root,'pass'),password+'\n',{mode:0o600});
function start(name){
 const dir=join(root,name);
 run('pg_ctl','-D',dir,'-l',join(root,'server.log'),'-o',"-h 127.0.0.1 -p "+port+" -c unix_socket_directories='' -c max_connections=112 -c shared_buffers=32MB",'-w','start');
 active=dir;
 pool=new Pool({host:'127.0.0.1',port,password,user:'postgres',database:'postgres',max:100,connectionTimeoutMillis:12000});
}
async function stop(){
 if(!active)return;
 await pool.end();run('pg_ctl','-D',active,'-m','smart','-w','stop');active=null;
}
const txApi=c=>({exec:s=>c.query(s),query:(s,args)=>c.query(s,args)});
try{
 run('initdb','-U','postgres','--no-locale','-E','UTF8','-A','scram-sha-256','--pwfile='+join(root,'pass'),'-D',join(root,'primary'));
 start('primary');
 const transaction = async work=>{
   const c=await pool.connect();
   try{
     await c.query('begin');const value=await work(txApi(c));await c.query('commit');return value;
   }catch(e){await c.query('rollback');throw e;}finally{c.release();}
 };
 const {hub,as,room}=await setup({...txApi(pool),transaction});
 const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
 await Promise.all(many(12,()=>hub('alice','accept',{version:'practice-v1'})));
 const step=(key)=>as('alice',"select public.practice_club('save',$1,$2) r",[key,JSON.stringify({game:'slide',level:1,revision:0,steps:[6]})]);
 const races=await Promise.allSettled(many(8,()=>step(crypto.randomUUID())));
 assert.equal(races.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(races.filter(r=>r.reason?.code==='PT409').length,7);
 const same=crypto.randomUUID();
 const repeat=await Promise.all(many(6,()=>as('alice',"select public.practice_club('save',$1,$2) r",[same,JSON.stringify({game:'slide',level:1,revision:1,steps:[7,8]})])));
 assert.ok(repeat.every(r=>r[0].r.levels.some(l=>l.game==='slide'&&l.level===1&&l.complete&&l.best===3&&l.revision===2)));
 console.log('PASS: 8 competing saves, 7 stale revisions, 6 identical finish retries');
 const op=crypto.randomUUID();
 await Promise.all(many(12,()=>hub('alice','allocate',{amount:500000},op)));
 await Promise.all(many(10,()=>hub('alice','play',{game:'wingo',pick:1})));
 const requests=await Promise.allSettled(many(10,()=>hub('alice','convert',{amount:10000})));
 assert.equal(requests.filter(r=>r.status==='fulfilled').length,0);
 for(const failure of requests.filter(r=>r.status==='rejected'))assert.equal(failure.reason.code,'42501');
 const initial=await hub('alice');
 assert.equal(initial.player.compound,515000);assert.equal(initial.player.practice,500000);
 assert.equal(initial.today.rounds,10);assert.equal(initial.ledger.length,3);
 // Disposable sessions. Each request runs in an independent transaction on the local pool.
 await Promise.all(['bob','eve'].map(who=>hub(who,'accept',{version:'practice-v1'})));
 const match=await room('alice','create');
 const claimants=['bob','eve'];
 const joins=await Promise.allSettled(claimants.map(who=>room(who,'join',null,match.invite)));
 assert.equal(joins.filter(j=>j.status==='fulfilled').length,1);
 const who=claimants[joins.findIndex(j=>j.status==='fulfilled')];
 const other=claimants.find(name=>name!==who);
 await assert.rejects(room(other,'get',match.id),/unavailable/i);
 const round=await room(who,'get',match.id);
 assert.equal(round.revision,1);
 for(const [index,cell] of [1,4,2,5,3].entries()){
   const actor=index%2?who:'alice';
   const attempts=await Promise.allSettled(many(10,()=>room(actor,'move',match.id,null,cell,index+1)));
   assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1);
   assert.equal(attempts.filter(a=>a.reason?.code==='40001').length,9);
   const state=await room(actor==='alice'?who:'alice','get',match.id);
   assert.equal(state.revision,index+2);
   assert.equal(state.board.replaceAll('.','').length,index+1);
 }
 const result=await room(who,'get',match.id);
 assert.equal(result.status,'finished');assert.equal(result.winner,'X');
 assert.equal(result.board,'XXXOO....');
 assert.deepEqual((await hub('alice')).ledger,initial.ledger);
 console.log('PASS: one guest slot, 2 competing joins, 5 turns, 45 duplicate moves rejected, no wallet impact');
 // Concurrent payment delivery uses disposable signatures and the loopback-only cluster.
 const {orderFor,proof,openOrder,post}=await import('./payment-fixture.mjs');
 const o=orderFor((await hub('bob')).player.code);await openOrder(pool,o);
 const event=proof(o);
 const copies=await Promise.all(many(16,()=>post(pool,event)));
 assert.equal(copies.filter(x=>x==='approved').length,1);
 assert.equal(copies.filter(x=>x==='replayed').length,15);
 const shared='999111777222';
 const pairs=await Promise.all(['bob','eve'].map(async name=>{
   const order=orderFor((await hub(name)).player.code);
   await openOrder(pool,order);return proof(order,{utr:shared});
 }));
 const outcomes=await Promise.all(pairs.map(e=>post(pool,e)));
 assert.deepEqual(outcomes.sort(),['approved','duplicate']);
 const refund=proof({...o,purchaseId:event.id},{kind:'refund',original_id:event.id});
 const returns=await Promise.all(many(12,()=>post(pool,refund)));
 assert.equal(returns.filter(x=>x==='refunded').length,1);
 assert.equal(returns.filter(x=>x==='replayed').length,11);
 const balance=async()=> (await hub('bob')).player.coins+(await hub('eve')).player.coins;
 assert.equal(await balance(),200);
 console.log('PASS: single credit across 16 deliveries, one UTR across two players, one refund across 12 retries');
 const {createOrderIssuer}=await import('../server/payment-order.mjs');
 const {randomBytes}=await import('node:crypto');
 const issue=createOrderIssuer({transaction,merchant:o.merchant,orderKey:randomBytes(32),
   verifySession:async()=>({sub:identities.alice.id,session_id:identities.alice.session_id,
     is_anonymous:false,aal:'aal2',role:'authenticated',exp:Math.floor(Date.now()/1000)+60})});
 const request={requestId:crypto.randomUUID(),coins:200};
 const attempts=await Promise.all(many(14,()=>issue('fixture',request)));
 assert.equal(new Set(attempts.map(a=>a.id)).size,1);
 const extra=await Promise.allSettled(many(10,()=>issue('fixture',{...request,requestId:crypto.randomUUID()})));
 assert(extra.every(a=>a.status==='rejected' && /history/.test(a.reason.message)));
 const check=await pool.query('select count(*)::int as n from aurum.payment_orders where owner_id=$1',[identities.alice.id]);
 assert.equal(check.rows[0].n,1);
 console.log('PASS: one pending order from 14 deliveries, 10 competing new orders held');
 const reviewOrder=orderFor((await hub('eve')).player.code);
 await openOrder(pool,reviewOrder);
 const reviewed=proof(reviewOrder);
 assert.equal(await post(pool,reviewed),'approved');
 const holdBody={code:reviewOrder.player,order_id:reviewOrder.id,purchase_id:reviewed.id,revision:0,reason:'Isolated settlement review'};
 const review=(verb,payload)=>as('super','select public.staff_review($1,$2,$3) as r',[verb,crypto.randomUUID(),JSON.stringify(payload)]);
 const holds=await Promise.allSettled(many(8,()=>review('hold',holdBody)));
 assert.equal(holds.filter(r=>r.status==='fulfilled').length,1);
 assert(holds.filter(r=>r.status==='rejected').every(r=>r.reason.code==='PT409'));
 assert.equal(await balance(),200);
 const back=proof({...reviewOrder,purchaseId:reviewed.id},{kind:'reversal',original_id:reviewed.id});
 const race=await Promise.allSettled([review('release',{...holdBody,revision:1}),post(pool,back)]);
 assert.equal(race[1].value,'reversed');
 if(race[0].status==='rejected')assert.match(race[0].reason.message,/Original approved receipt required/);
 assert.equal(await balance(),200);
 console.log('PASS: one hold across eight attempts, no second deduction after simultaneous release and reversal');
 const utrInquiry=async(who,act,p)=>(await as(who,'select public.practice_utr_inquiry($1,$2,$3) r',[act,crypto.randomUUID(),JSON.stringify(p)]))[0].r;
 const report={utr:'001122332211'};
 const submissions=await Promise.all(many(10,()=>utrInquiry('bob','submit',report)));
 assert.equal(new Set(submissions.map(x=>x.id)).size,1);
 const competing=await Promise.allSettled(['bob','eve'].map(who=>utrInquiry(who,'submit',{utr:'003344556677'})));
 assert.equal(competing.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(competing.find(r=>r.status==='rejected').reason.code,'PT409');
 const caseId=submissions[0].id;
 const checks=await Promise.allSettled([utrInquiry('finance','matched',{id:caseId,...report}),utrInquiry('super','not_found',{id:caseId})]);
 assert.equal(checks.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(checks.find(r=>r.status==='rejected').reason.code,'PT409');
 assert.equal(await balance(),200);
 console.log('PASS: ten UTR submits share a case, one claimant across two accounts, one review across two staff');
 const clients=await Promise.all(many(100,()=>pool.connect()));clients.forEach(c=>c.release());
 const started=performance.now();
 const times=await Promise.all(many(100,async()=>{
   const t=performance.now(),v=await hub('alice');assert.deepEqual(v.player,initial.player);return performance.now()-t;
 }));
 times.sort((a,b)=>a-b);
 console.log({reads:100,wallMs:Math.round(performance.now()-started),p50Ms:Math.round(times[49]),p95Ms:Math.round(times[94]),maxMs:Math.round(times[99])});
 await stop();
 cpSync(join(root,'primary'),join(root,'restore'),{recursive:true});
 start('restore');
 assert.equal((await room(who,'get',match.id)).board,result.board);
 const cloud=await as('alice',"select public.practice_club('read',null,'{}') r");
 assert.equal(cloud[0].r.levels.find(l=>l.game==='slide'&&l.level===1).best,3);
 assert.equal(await balance(),200);
 const restored=await hub('alice');
 assert.deepEqual(restored.player,initial.player);
 assert.deepEqual(restored.ledger,initial.ledger);
 assert.deepEqual(restored.requests,initial.requests);
 console.log('PASS: concurrent enrollment, allocation replay, reward, retired conversion denial and cold restore');
 // Synthetic merchant in this throwaway PostgreSQL cluster only.
 const {settings}=await import('./payment-fixture.mjs');
 await pool.query("insert into aurum.upi_merchant(merchant,vpa,payee,utr_key) values($1,'checkout@invalid','Example Store',$2)",[settings.merchant,settings.utrKey]);
 await pool.query("create or replace function aurum.store_ready() returns boolean language sql stable set search_path='' as $$ select true $$");
 const upi=async(who,act,p)=>(await as(who,'select public.practice_upi($1,$2,$3) r',[act,crypto.randomUUID(),JSON.stringify(p)]))[0].r.order;
 const opened=await Promise.all(many(10,()=>upi('bob','open',{coins:500})));
 assert.equal(new Set(opened.map(r=>r.id)).size,1);
 const competitor=await upi('eve','open',{coins:500});
 const claims=await Promise.allSettled([['bob',opened[0]],['eve',competitor]].map(([name,row])=>upi(name,'submit',{id:row.id,utr:'990000111222'})));
 assert.equal(claims.filter(r=>r.status==='fulfilled'&&r.value.received).length,1);
 assert.equal(claims.find(r=>r.status==='rejected').reason.code,'PT409');
 const w=claims[0].status==='fulfilled'?'bob':'eve',win=claims.find(r=>r.status==='fulfilled').value;
 const signed=proof({id:win.id,player:(await hub(w)).player.code,merchant:settings.merchant,coins:500,created_at:new Date().toISOString()},{utr:'990000111222'});
 await Promise.all([...many(8,()=>upi(w,'read',{})),...many(8,()=>post(pool,signed))]);
 assert.equal((await pool.query('select count(*)::int as n from aurum.payment_receipts where order_id=$1',[win.id])).rows[0].n,1);
 await pool.query("update aurum.upi_merchant set direct_enabled=true");
 const native=await upi('alice','open',{coins:500}),utr='901234560000';
 const old=(await hub('alice')).player.coins;
 const submits=await Promise.all(many(12,()=>upi('alice','submit',{id:native.id,utr})));
 assert.ok(submits.every(r=>r.audit==='deferred'));
 assert.equal((await hub('alice')).player.coins,old);
 const events=async id=>(await pool.query('select kind,coins::int from aurum.direct_events where order_id=$1 order by at',[id])).rows;
 assert.deepEqual(await events(native.id),[{kind:'deferred',coins:0}]);
 await pool.query("insert into auth.mfa_factors(user_id,status) select id,'verified' from aurum.staff where role in ('super','finance')");

 const decisions=await Promise.allSettled(many(8,i=>as(i%2?'finance':'super',
   "select public.review_coin_purchase('reject',$1,$2) r",[crypto.randomUUID(),JSON.stringify({id:native.id,reason:'No incoming payment'})])));
 assert.equal(decisions.filter(r=>r.status==='fulfilled').length,1);
 assert.ok(decisions.every(r=>r.status==='fulfilled'||r.reason.code==='PT409'));
 const audited=await hub('alice');assert.equal(audited.player.coins,old);assert.equal(audited.instant_blocked,true);
 assert.deepEqual(await events(native.id),[{kind:'deferred',coins:0},{kind:'reject',coins:0}]);
 const next=await upi('alice','open',{coins:500}),second='901234560001';
 await upi('alice','submit',{id:next.id,utr:second});
 assert.equal((await hub('alice')).player.coins,old);
 const confirmations=await Promise.allSettled(many(8,i=>as(i%2?'finance':'super',
   "select public.review_coin_purchase('confirm',$1,$2) r",[crypto.randomUUID(),JSON.stringify({id:next.id,utr:second,reason:'Statement matched'})])));
 assert.equal(confirmations.filter(r=>r.status==='fulfilled').length,1);
 assert.ok(confirmations.every(r=>r.status==='fulfilled'||r.reason.code==='PT409'));
 assert.deepEqual(await events(next.id),[{kind:'deferred',coins:0},{kind:'confirm',coins:500}]);
 assert.equal((await hub('alice')).player.coins,old+500);
 console.log('PASS: 12 submissions issue zero, 8 concurrent rejections issue zero, 8 verified confirmations credit once');
 console.log('PASS: 10 concurrent UPI opens share one order, two claimants share no reference, 8 reads and 8 deliveries settle once');
}catch(err){console.error(readFileSync(join(root,'server.log'),'utf8').slice(-1200));throw err;}finally{await stop();rmSync(root,{recursive:true,force:true});}
