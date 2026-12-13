import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {setup,identities} from './db.mjs';
import {evaluateSelection,digitColors} from '../source-import/dist/game-rules.js';
let db,as,hub;
before(async()=>{
 ({db,as,hub}=await setup());
 for(const user of ['alice','bob','eve'])await hub(user,'accept',{version:'practice-v1'});
});
after(async()=>db?.close());
const cup=async(name,act='read',body={},key=crypto.randomUUID())=>
 (await as(name,'select public.practice_cup($1,$2,$3) c',[act,key,JSON.stringify(body)]))[0].c;
const answers=r=>Object.fromEntries([['entry',r.entry],...r.prompts.map(([a,b],i)=>['answer'+i,a+b])]);
test('daily entry is unique and resumable, tied scores share rank and no identity or balance leaks',async()=>{
 const {day}=await cup('alice');
 const start=crypto.randomUUID();
 const a=await cup('alice','start',{day},start);
 assert.equal(a.prompts.length,5);
 assert.deepEqual((await cup('alice','start',{day},start)).prompts,a.prompts);
 await assert.rejects(cup('alice','start',{day}));
 await assert.rejects(cup('bob','submit',answers(a)));
 await assert.rejects(cup('super'));await assert.rejects(as('alice','select * from aurum.cup_entries'));
 await assert.rejects(cup('alice','submit',{entry:a.entry,score:50}));
 const k=crypto.randomUUID(),p={...answers(a),answer1:0,score:50};
 assert.equal((await cup('alice','submit',p,k)).score,40);
 assert.equal((await cup('alice','submit',p,k)).score,40);
 await assert.rejects(cup('alice','submit',answers(a)));
 const b=await cup('bob','start',{day});
 await cup('bob','submit',{...answers(b),answer3:1});
 const r=await cup('eve','start',{day});
 const out=await cup('eve','submit',answers(r));
 assert.deepEqual(out.standings,[{score:50,place:1,players:1},{score:40,place:2,players:2}]);
 assert.equal(out.prompts,null);
 assert.equal((await hub('alice')).ledger.length,1);
});
test('late submission, paused games, staff and excluded sessions cannot compete',async()=>{
 await db.query("update aurum.cup_entries set score=null,deadline=clock_timestamp()-interval '1 second' where owner_id=$1",[identities.bob.id]);
 const expired=await cup('bob');
 assert.equal(expired.prompts,null);
 await assert.rejects(cup('bob','submit',{entry:expired.entry,answer0:1,answer1:2,answer2:3,answer3:4,answer4:5}),/expired/);
 for(const enabled of [false,true]){
   await as('super',"select public.practice_center('toggle',gen_random_uuid(),$1)",[JSON.stringify({game:'sum',enabled,reason:'Testing'})]);
   if(!enabled)await assert.rejects(cup('bob'),/paused/);
 }
 await hub('eve','exclude');await assert.rejects(cup('eve'));
});
test('server choices agree with the archived game rules across all digit positions, sum, size, parity and color',async()=>{
 const options={color:['red','green','violet'],size:['small','big'],parity:['even','odd']};
 for(const game of ['k3','wingo','trx','fived']){
   for(const position of game==='fived'?[1,2,3,4,5,0]:[1]){
     const variants=game==='k3'?['size','parity']:game==='fived'?['size','parity',...(position?['exact']:[])]:['color','size'];
     for(const variant of variants){
       const pick=variant==='exact'?7:variant==='color'?2:1;
       const r=(await hub(game==='fived'?'bob':'alice','play',{game,position,variant,pick})).games[0];
       const digits=r.outcome.split(' · ').map(Number),number=Number(r.outcome);
       const result={digits,number,colors:digitColors(number),size:number>=5?'big':'small',
         sum:game==='k3'?Number(r.outcome.split(' = ')[1]):digits.reduce((x,y)=>x+y,0)};
       const selection={kind:variant==='exact'?'number':variant,position:position?position-1:'sum',value:options[variant]?.[pick]??pick};
       assert.equal(r.won,evaluateSelection(game,selection,result).won);
       assert.equal(r.variant,variant);assert.equal(r.position,position);
     }
   }
 }
 for(const [game,variant,position,pick] of [['fived','exact',0,4],['fived','size',6,1],['k3','color',1,1],['trx','parity',1,1],['motorace','size',1,1],['wingo','color',1,3]]){
   await assert.rejects(hub('alice','play',{game,variant,position,pick}));
 }
});
