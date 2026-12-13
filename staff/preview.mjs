// Static read-only interface demonstration. No sessions, network requests, storage or real player data.
import {render,sections} from './panel.mjs';
import {centerPanel} from './shared.mjs';
const at='2026-12-13T12:00:00Z';
const example={
 role:'super',settings:{paused:false,maintenance:false,bps:300,task:'round',required:1,announcement:'Sample announcement'},
 metrics:{players:12,online:3,active:6,new:2,practice:2400000,compound:500000},
 rooms:2,rewards:4,popularity:{sum:8,tic:5,k3:3},queue:{pending:2,under_review:1},
 customers:[{code:'DEMO-PLAYER-01',display_name:'Example Player A',email:'example-a@example.invalid',suspended:false},{code:'DEMO-PLAYER-02',display_name:'Example Player B',email:'example-b@example.invalid',suspended:true}],
 focus:{player:{code:'DEMO-PLAYER-01',practice:120000,promo:5000,sandbox:10000,compound:30000},stats:{played:8},days:[],games:[{game:'sum',at,won:true}],ledger:[{id:'DEMO-CREDIT-01',kind:'topup',at,reason:'Illustrative virtual credit',sandbox:10000}],reversible_credits:[{id:'DEMO-CREDIT-01',kind:'topup',promo:0,sandbox:10000,at}]},
 monitor:{generated_at:at,created_today:4,waiting_now:1,active_now:2,rounds_today:16,rooms:[{id:'DEMO-ROOM-01',game:'tic',status:'active',host_code:'DEMO-PLAYER-01',guest_code:'DEMO-PLAYER-02',created_at:at,expires:'2026-12-13T13:00:00Z'}],current_rounds:[{player_code:'DEMO-PLAYER-01',game:'sum',ready_at:at}],completed_rounds:[{player_code:'DEMO-PLAYER-01',game:'sum',at,won:true}]},
 requests:[{id:'DEMO-REQUEST-01',code:'DEMO-PLAYER-01',amount:10000,status:'pending',at}],
 tickets:[{id:'DEMO-TICKET-01',code:'DEMO-PLAYER-02',message:'Example support request.'}],
 audit:[{actor:'Example staff',action:'grant',at,payload:{reason:'Illustrative audit record',amount:5000}}]
};
const controls={controls:{sum:true,tic:true,wingo:true,k3:true,fived:true,trx:true,motorace:false},approved:1,delivered:2,report:[{game:'sum',players:3,rounds:8,wins:5}],queue:[]};
export function previewContent(section){
 if(!sections.includes(section))return '';
 const html=section==='Control'?centerPanel(controls,true):render(example,section);
 return html.replaceAll('Verified database activity','Example dashboard activity').replaceAll('Counts come from the practice database.','All counts shown are fictional examples.').replaceAll('Authorized server-recorded activity only.','Example activity only.').replaceAll('server-recorded practice activity only','fictional practice activity only').replaceAll('Staff · MFA required','Read-only demo').replaceAll('Recorded staff operations','Example staff operations');
}
if(typeof document!=='undefined'){
 const tabs=document.getElementById('tabs'),content=document.getElementById('content');
 function show(section){
  content.innerHTML=previewContent(section);
  for(const control of content.querySelectorAll('button,input,select,textarea,fieldset'))control.disabled=true;
  for(const form of content.querySelectorAll('form'))form.addEventListener('submit',event=>event.preventDefault());
  for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-current',b.textContent===section?'page':'false');
 }
 for(const section of sections){const b=document.createElement('button');b.type='button';b.textContent=section;b.addEventListener('click',()=>show(section));tabs.append(b);}
 show('Overview');
}
