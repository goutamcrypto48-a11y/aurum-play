import {test,after,before} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './db.mjs';
let db,as,hub,a,b;
before(async()=>{
 ({db,as,hub}=await setup());
 [a,b]=await Promise.all(['alice','bob','eve'].map(name=>hub(name,'accept',{version:'practice-v1'})));
 await hub('alice','friend',{code:b.player.code});await hub('bob','confirm',{code:a.player.code});
});
after(async()=>db?.close());
const challenge=async(name,act,p={},k=crypto.randomUUID())=>(await as(name,'select public.practice_challenge($1,$2,$3) as d',[act,k,JSON.stringify(p)]))[0].d;
test('sealed picks across six games, private invites, replay and third-party exclusion',async()=>{
 for(const game of ['sum','k3','wingo','fived','trx','motorace']){
   const {id,invite}=(await challenge('alice','create',{game,code:b.player.code})).current;
   assert.ok(invite);
   await assert.rejects(challenge('eve','join',{invite}));
   await assert.rejects(challenge('eve','read',{id}));
   const room=(await challenge('bob','join',{invite})).current;
   assert.equal(room.phase,'active');
   const pick=game==='sum'?room.prompt.split(' + ').map(Number).reduce((a,b)=>a+b):4;
   const key=crypto.randomUUID();
   await challenge('alice','pick',{id,pick},key);
   await challenge('alice','pick',{id,pick},key);
   await assert.rejects(challenge('alice','pick',{id,pick:5}));
   const hidden=(await challenge('bob','read',{id})).current;
   assert.equal(hidden.hostPick,null);assert.equal(hidden.details,null);
   const finished=(await challenge('bob','pick',{id,pick:3})).current;
   assert.equal(finished.phase,'finished');assert.equal(finished.hostPick,pick);
   assert.ok(finished.details);if(game==='sum'&&pick!==3)assert.equal(finished.winner,'host');
 }
 assert.equal((await hub('alice')).ledger.length,1);
});
test('opt-in queue matches once, spectator code requires both approvals, revocation invalidates it',async()=>{
 const {id}=(await challenge('alice','queue',{game:'sum'})).current;
 assert.equal((await challenge('bob','queue',{game:'sum'})).current.id,id);
 assert.equal((await challenge('alice','consent',{id,allow:true})).current.viewer,null);
 const {viewer}=(await challenge('bob','consent',{id,allow:true})).current;
 assert.ok(viewer);
 const seen=(await challenge('eve','watch',{viewer})).current;
 assert.equal(seen.side,'spectator');assert.equal(seen.viewer,null);
 await assert.rejects(challenge('eve','pick',{id,pick:5}));
 await challenge('bob','consent',{id,allow:false});
 await assert.rejects(challenge('eve','watch',{viewer}));
 await challenge('alice','close',{id});
});
