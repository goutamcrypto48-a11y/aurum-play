import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './db.mjs';
import {GAME_CONFIG} from '../source-import/dist/game-rules.js';
let db,hub;
before(async()=>{
 ({db,hub}=await setup());
 for(const name of ['alice','bob','eve'])await hub(name,'accept',{version:'practice-v1'});
});
after(async()=>db?.close());
const params={game:'wingo',pick:1,position:1,variant:'exact',seconds:30};
test('all 17 archived durations can be started, resumed and cancelled without a result',async()=>{
 let count=0;
 for(const [game,{durations}] of Object.entries(GAME_CONFIG)){
   const user=game==='wingo'||game==='trx'?'alice':'bob';
   for(const seconds of durations){
     const payload={...params,game,pick:4,seconds};
     const {timer}=await hub(user,'timer_start',payload);
     assert.equal(timer.seconds,seconds);assert.equal(timer.selection.game,game);
     assert.ok(Math.abs(Date.parse(timer.ready_at)-Date.now()-seconds*1000)<3000);
     assert.deepEqual((await hub(user)).timer,timer);
     const end=await hub(user,'timer_cancel',{id:timer.id});
     assert.equal(end.timer,null);assert.equal(end.stats.played,0);count++;
   }
 }
 assert.equal(count,17);
});
test('timed choices remain immutable, confidential and resolve exactly once after the server clock',async()=>{
 const start=crypto.randomUUID(),finish=crypto.randomUUID();
 const {timer}=await hub('eve','timer_start',params,start);
 assert.deepEqual((await hub('eve','timer_start',params,start)).timer,timer);
 assert.equal((await hub('alice')).timer,null);
 const p={id:timer.id,pick:8,game:'motorace',won:true};
 await assert.rejects(hub('alice','timer_cancel',p));
 await assert.rejects(hub('eve','timer_start',params));
 await assert.rejects(hub('eve','timer_end',p,finish),/Countdown active/);
 assert.equal((await hub('eve')).stats.played,0);
 await db.query("update aurum.timed_rounds set ready_at=clock_timestamp()-interval '1 second' where id=$1",[timer.id]);
 const result=await hub('eve','timer_end',p,finish);
 assert.equal(result.timer,null);assert.equal(result.games[0].game,'wingo');assert.equal(result.games[0].pick,1);
 assert.equal((await hub('eve','timer_end',p,finish)).stats.played,1);
 await assert.rejects(hub('eve','timer_end',p));
 for(const override of [{seconds:0},{seconds:600},{game:'sum'},{position:5},{variant:'parity'},{pick:10},{pick:null}]){
   await assert.rejects(hub('eve','timer_start',{...params,...override}));
 }
});
