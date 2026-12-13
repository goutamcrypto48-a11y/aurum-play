import {test} from 'node:test';
import assert from 'node:assert/strict';
import {subscribe} from '../account-staging/live.mjs';
import {STAGING_ORIGIN} from '../account-staging/profile-api.mjs';

function simulator(t,fail=false){
 const original=Object.fromEntries(['WebSocket','setTimeout','clearTimeout','setInterval','clearInterval'].map(k=>[k,globalThis[k]]));
 t.after(()=>Object.assign(globalThis,original));
 const pending=new Map(),sockets=[],states=[];
 let calls=0;
 globalThis.setInterval=globalThis.setTimeout=(fn,ms)=>{pending.set(fn,ms);return fn;};
 globalThis.clearTimeout=globalThis.clearInterval=fn=>pending.delete(fn);
 globalThis.WebSocket=class{
   constructor(url){
     if(fail){fail=false;throw new Error('Socket unavailable');}
     this.url=url;this.sent=[];this.readyState=1;sockets.push(this);
   }
   send(packet){this.sent.push(JSON.parse(packet));}
   close(){this.readyState=3;this.onclose();}
   receive(event,payload,extra={}){this.onmessage({data:JSON.stringify({topic:this.sent[0].topic,event,payload,...extra})});}
   join(){this.onopen();this.receive('system',{extension:'postgres_changes',status:'ok'});}
 };
 const userId=crypto.randomUUID(),token='synthetic-session';
 const stop=subscribe({origin:STAGING_ORIGIN,userId,token,publishableKey:'public',expiresAt:Date.now()+100000},
   ()=>calls++,flag=>states.push(flag));
 function advance(){
   const [cb]=[...pending.keys()].sort((a,b)=>pending.get(a)-pending.get(b));
   if(pending.get(cb)!==25000)pending.delete(cb);
   cb();
 }
 return {sockets,states,advance,stop,pending,userId,token,calls:()=>calls};
}

test('owner-only live invalidation, heartbeat recovery, stale socket rejection and sign-out',t=>{
 const {sockets,states,advance,stop,pending,userId,token,calls}=simulator(t);
 const first=sockets[0];first.join();
 assert.ok(!first.url.includes(token));assert.equal(first.sent[0].payload.access_token,token);
 assert.equal(first.sent[0].payload.config.postgres_changes[0].filter,'owner_id=eq.'+userId);
 const signal=owner_id=>({data:{record:{owner_id}}});
 first.receive('postgres_changes',signal(crypto.randomUUID()));assert.equal(calls(),1);
 first.receive('postgres_changes',signal(userId));assert.equal(calls(),2);
 advance();assert.equal(first.sent[1].event,'heartbeat');
 first.receive('phx_reply',{status:'ok'},{topic:'phoenix',ref:first.sent[1].ref});
 advance();assert.equal(first.readyState,1);
 advance();assert.equal(first.readyState,3);assert.equal(states.at(-1),false);
 advance();const second=sockets[1];second.join();assert.equal(states.at(-1),true);
 first.receive('postgres_changes',signal(userId));assert.equal(calls(),3);
 stop();assert.equal(pending.size,0);assert.equal(second.readyState,3);
 second.receive('postgres_changes',signal(userId));assert.equal(calls(),3);
});
test('a browser that blocks WebSocket creation stays in polling mode and can reconnect',t=>{
 const {states,sockets,advance,stop,pending}=simulator(t,true);
 assert.equal(states.at(-1),false);assert.equal(sockets.length,0);
 advance();sockets[0].join();assert.equal(states.at(-1),true);
 stop();assert.equal(pending.size,0);
});
