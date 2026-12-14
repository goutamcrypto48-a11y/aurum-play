import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './db.mjs';
import {readFile} from 'node:fs/promises';
const uid=()=>crypto.randomUUID();
async function setupCases(t){
 const {as,hub,db}=await setup();
 t.after(()=>db.close());
 for(const player of ['alice','bob'])await hub(player,'accept',{version:'practice-v1'});
 const api=async(who,act,p={},k=uid(),claims={})=>(await as(who,'select public.practice_utr_inquiry($1,$2,$3) r',[act,k,JSON.stringify(p)],claims))[0].r;
 return {as,hub,db,api};
}
test('UTR inquiry accepts leading zeros once, masks history and never changes money',async t=>{
 const {api,hub,as,db}=await setupCases(t);
 const p={utr:'000012349876'};
 for(const utr of [0,123456789123,'','12345','000000000000','1234567891234','12345678912x',null])
   await assert.rejects(api('alice','submit',{utr}),/Invalid reference/);
 await assert.rejects(api('alice','submit',{...p,coins:500}),/Unexpected field/);
 const a=await api('alice','submit',p);
 assert.equal(a.ending,'9876');
 assert.deepEqual(await api('alice','submit',p),a);
 await assert.rejects(api('bob','submit',p),/unavailable/);
 assert.deepEqual((await api('bob','read')).rows,[]);
 await assert.rejects(api('bob','read',{before:a.id}));
 const row=(await api('alice','read')).rows[0];
 assert.equal(row.player,null);assert.equal(row.result,'pending');
 assert(!JSON.stringify(row).includes(p.utr));
 for(const table of ['utr_cases','utr_pepper','utr_checks'])await assert.rejects(as('alice','select * from aurum.'+table));
 for(let i=0;i<4;i++)await api('alice','submit',{utr:'11122233344'+i});
 await assert.rejects(api('alice','submit',{utr:'111222333446'}),/limit/);
 assert.deepEqual(await api('alice','submit',p),a);
 assert.equal((await hub('alice')).player.coins,0);
 assert.equal((await db.query('select * from aurum.payment_orders')).rows.length,0);
});
test('only verified finance staff can compare, with no approval path or UTR in audit',async t=>{
 const {api,db,hub}=await setupCases(t);
 const utr='012345670123', {id}=await api('alice','submit',{utr});
 for(const who of ['alice','moderator','support'])await assert.rejects(api(who,'matched',{id,utr}));
 await assert.rejects(api('finance','read',{},uid(),{aal:'aal1'}));
 await assert.rejects(api('super','submit',{utr}));
 await assert.rejects(api('super','approve',{id,utr}));
 await assert.rejects(api('finance','matched',{id,utr:'777777770123'}),/does not match/);
 const key=uid();
 for(let i=0;i<2;i++)assert.deepEqual(await api('finance','matched',{id,utr},key),{id,result:'matched'});
 await assert.rejects(api('super','not_found',{id}),/Already checked/);
 assert.equal((await api('alice','read')).rows[0].result,'matched');
 const b=await api('bob','submit',{utr:'111222333444'});
 await api('super','not_found',{id:b.id});
 assert.equal((await api('bob','read')).rows[0].result,'not_found');
 const staff=await api('super','read');
 assert.equal(staff.rows.length,2);
 assert(!JSON.stringify(staff).includes(utr));
 assert(!JSON.stringify((await db.query('select * from aurum.operations')).rows).includes(utr));
 assert.equal((await hub('alice')).player.coins,0);
 await assert.rejects(db.exec('delete from aurum.utr_checks'),/append-only/);
});
test('hosted UTR fixture rolls back',async t=>{
 const {db}=await setupCases(t);
 await db.exec(await readFile('supabase/tests/utr_inquiry.sql','utf8'));
 assert.equal((await db.query('select * from aurum.utr_cases')).rows.length,0);
});
