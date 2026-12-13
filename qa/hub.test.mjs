import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {setup,identities} from './db.mjs';
let db,as,hub,room,a,b,e;
const admin=(act,p={},job='super',claims)=>hub(job,act,{reason:'Test fixture',...p},crypto.randomUUID(),true,claims);
const accept=name=>hub(name,'accept',{version:'practice-v1'});
before(async()=>{({db,as,hub,room}=await setup());});
after(async()=>db?.close());
test('transactional smoke scenarios roll back all identity and ledger fixtures',async()=>{
 const {readFile}=await import('node:fs/promises');
 const counts=async()=> (await db.query('select (select count(*) from auth.users) users,(select count(*) from aurum.ledger) entries')).rows;
 const before=await counts();
 for(const name of ['hub_smoke','multiplayer_review','read_batch','staff_expansion']){
   await db.exec(await readFile(new URL('../supabase/tests/'+name+'.sql',import.meta.url),'utf8'));
   assert.deepEqual(await counts(),before);
 }
});
test('fresh profile needs terms, no identity spoof, no direct writes, no staff route or revoked session',async()=>{
 assert.deepEqual(await hub('alice'),{needsAcceptance:true});
 await assert.rejects(hub('alice','topup',{amount:10000}));
 for(const claims of [{session_id:crypto.randomUUID()},{is_anonymous:true}])await assert.rejects(hub('alice','read',{},null,false,claims),/Verified/);
 for(const sql of ['select * from aurum.players','update aurum.players set practice=100','select aurum_social.room_action(\'create\',null,null,null,null)'])await assert.rejects(as('alice',sql),/permission denied/);
 await assert.rejects(admin('read',{},'alice'),/Staff MFA/);
 await assert.rejects(admin('read',{},'super',{aal:'aal1'}),/Staff MFA/);
 await assert.rejects(accept('super'));
 [a,b,e]=await Promise.all(['alice','bob','eve'].map(accept));
 assert.equal((await accept('alice')).player.practice,1000000);
 assert.equal((await hub('bob','read',{code:a.player.code})).player.code,b.player.code);
});
test('separate sandbox bucket, range checks, stable idempotency and conflicting replays',async()=>{
 const k=crypto.randomUUID();
 for(const amount of [0,9999,10001,2000000000,-5,2.1])await assert.rejects(hub('bob','topup',{amount}));
 for(let i=0;i<2;i++)assert.equal((await hub('bob','topup',{amount:10000},k)).player.sandbox,10000);
 await assert.rejects(hub('bob','topup',{amount:20000},k),/conflict/);
 await assert.rejects(hub('bob','allocate',{amount:1000001}));
 assert.equal((await hub('bob')).player.practice,1000000);
});
test('three daily settlements, no task no reward, repeated claims and missed-day protection',async()=>{
 let v=await hub('alice','allocate',{amount:1000000});
 assert.equal((await hub('alice','claim')).player.earned,0);
 for(const [i,expected] of [1030000,1060900,1092727].entries()){
   if(i)await db.exec("update aurum.days set day=day-1 where day=(now() at time zone 'UTC')::date-1;update aurum.days set day=day-1 where day=(now() at time zone 'UTC')::date");
   const k=crypto.randomUUID(),pick={game:'k3',pick:12};
   v=await hub('alice','play',pick,k);
   assert.equal(v.player.compound,expected);
   assert.equal((await hub('alice','play',pick,k)).today.rounds,1);
   assert.equal((await hub('alice','claim')).player.compound,expected);
 }
 assert.equal(v.days.length,3);
 assert.equal(v.player.earned,92727);
});
test('server derives all six solo outcomes, one-time skill puzzle and invalid selections',async()=>{
 for(const [game,pick] of Object.entries({wingo:3,trx:9,fived:0,motorace:1,k3:10})){
   const v=await hub('eve','play',{game,pick,won:true,outcome:'forged'});
   const r=v.games[0];assert.equal(r.game,game);assert.notEqual(r.outcome,'forged');
   const result=game==='motorace'?r.outcome.slice(-1):game==='k3'?r.outcome.split(' = ')[1]:r.outcome[0];
   assert.equal(r.won,Number(result)===pick);
 }
 await assert.rejects(hub('eve','play',{game:'motorace',pick:6}));
 const q=(await hub('eve','puzzle',{level:'expert'})).puzzle;
 const p={game:'sum',challenge:q.challenge,pick:q.a+q.b};
 assert.equal((await hub('eve','play',p)).today.skill,1);
 await assert.rejects(hub('eve','play',p));
});
test('holds are atomic, cannot double-submit or cancel another player, review requires ordered status and reason',async()=>{
 const request=async()=> (await hub('bob','convert',{amount:10000})).requests[0].id;
 const review=(id,status,reason='Reviewed by finance')=>admin('review',{id,status,reason},'finance');
 let id=await request();
 await assert.rejects(request());
 await assert.rejects(hub('eve','cancel',{id}));
 assert.equal((await hub('bob','cancel',{id})).player.practice,1000000);
 await assert.rejects(hub('bob','cancel',{id}));
 id=await request();
 await assert.rejects(review(id,'approved'));
 await review(id,'under_review');
 await assert.rejects(review(id,'rejected',''));
 await review(id,'rejected','Wrong amount');
 let v=await hub('bob');
 assert.equal(v.player.practice,1000000);assert.equal(v.requests[0].events.at(-1).note,'Wrong amount');
 id=await request();
 for(const status of ['under_review','approved','completed'])await review(id,status);
 await assert.rejects(review(id,'completed'));
 v=await hub('bob');assert.equal(v.player.practice,990000);assert.equal(v.requests[0].events.length,4);
});
test('staff permissions, adjustments, search, audit, suspension and support reply',async()=>{
 const code=b.player.code;
 await assert.rejects(admin('grant',{code,amount:100},'finance'));
 await admin('grant',{code,amount:12000000});await admin('remove',{code,amount:500});
 await admin('allocate',{code,amount:10000});
 const v=await admin('read',{code,search:'bob@example.invalid'});
 assert.equal(v.focus.player.promo,11999500);assert.equal(v.focus.player.compound,10000);
 assert.equal(v.customers.length,1);assert.equal(v.audit[0].payload.reason,'Test fixture');
 await admin('suspend',{code},'moderator');await assert.rejects(hub('bob'),/suspended/);
 await admin('resume',{code});
 const id=(await hub('bob','ticket',{message:'Test support'})).tickets[0].id;
 await admin('reply',{id,reason:'We can help'},'support');
 assert.equal((await hub('bob')).tickets[0].reply,'We can help');
});
test('friend request, invite bound to receiver, two-player complete match, replay, reconnect and block',async()=>{
 await admin('grant',{code:a.player.code,amount:100000}); // available virtual points, not a room fee
 const code=b.player.code;
 await hub('alice','friend',{code});
 await assert.rejects(hub('bob','friend',{code:a.player.code}));
 await hub('bob','confirm',{code:a.player.code});
 const rid=(await hub('alice','invite',{code})).rooms[0].id;
 const invite=(await hub('bob')).invites[0];
 await assert.rejects(room('eve','join',null,invite));
 await room('bob','join',null,invite);
 await assert.rejects(room('eve','get',rid));
 await assert.rejects(room('bob','move',rid,null,1,1));
 let state;
 for(const [i,cell] of [1,4,2,5,3].entries()){
   state=await room(i%2?'bob':'alice','move',rid,null,cell,i+1);
   await assert.rejects(room('alice','move',rid,null,cell,i+1));
 }
 assert.equal(state.winner,'X');assert.equal((await room('bob','get',rid)).board,'XXXOO....');
 const activity=async who=>(await as(who,'select public.practice_activity() as a'))[0].a;
 const summary=await activity('alice');
 assert.equal(summary.daily[0].score,3);assert.equal(summary.weekly[0].me,true);
 assert.equal(summary.matches[0].boards.length,5);assert.equal(summary.matches[0].rematch,code);
 assert.equal(summary.sessions.length,1);assert.equal(summary.sessions[0].current,true);
 assert.equal((await activity('bob')).matches[0].outcome,'Lost');
 assert.equal((await activity('eve')).matches,null);
 await hub('alice','block',{code});
 assert.equal((await activity('alice')).weekly,null);
 assert.equal((await activity('alice')).matches[0].rematch,null);
 await assert.rejects(hub('bob','friend',{code:a.player.code}));
 await assert.rejects(room('bob','get',rid));
});
test('pause switch, exclusion, rate limit and ledger reconciliation',async()=>{
 const rules={task:'skill',required:2,bps:300,paused:true,maintenance:false};
 await admin('rules',rules);
 await hub('bob','claim');assert.equal((await hub('bob')).player.earned,0);
 await hub('bob','exclude');await assert.rejects(room('bob','create'));await assert.rejects(hub('bob','play',{game:'trx',pick:4}));
 for(let i=0;i<32;i++){try{await hub('eve','checkin')}catch(err){assert.match(err.message,/Slow down/);break;}}
 await assert.rejects(hub('eve','checkin'),/Slow down/);
 const rows=await db.query('select id from aurum.players p where (practice,promo,compound,sandbox) is distinct from (select row(sum(practice)::bigint,sum(promo)::bigint,sum(compound)::bigint,sum(sandbox)::bigint) from aurum.ledger where owner_id=p.id)');
 assert.equal(rows.rows.length,0);
});
test('MFA guard and separate controlled demo require consent and never change wallet or stats',async()=>{
 const demo=async(name,act,p={})=>(await as(name,'select public.practice_demo($1,$2,$3) d',[act,crypto.randomUUID(),JSON.stringify(p)]))[0].d;
 const before=await hub('alice');
 await assert.rejects(demo('alice','create'));
 const {code}=await demo('super','create');
 await assert.rejects(demo('alice','join',{code}));
 let d=await demo('alice','join',{code,consent:'controlled-demo-v1'});
 await assert.rejects(demo('eve','read',{code}));
 await assert.rejects(demo('alice','win',{code,revision:1,stars:7}));
 for(const act of ['win','loss','draw','ready']){
   d=await demo('super',act,{code,revision:d.revision,stars:7});
   assert.equal(d.result,act);assert.equal(d.stars,act==='ready'?0:7);
 }
 await demo('alice','closed',{code,revision:d.revision});
 const after=await hub('alice');
 assert.deepEqual(after.ledger,before.ledger);assert.deepEqual(after.stats,before.stats);
 await db.query("insert into auth.mfa_factors values($1,'verified')",[identities.alice.id]);
 await assert.rejects(hub('alice','read',{},null,false,{aal:'aal1'}));
 assert.deepEqual(await as('alice','select * from public.practice_profiles',[],{aal:'aal1'}),[]);
});
