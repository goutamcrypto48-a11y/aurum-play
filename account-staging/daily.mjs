// A read-only view of the practice hub. Only a server response can award points.
import {points,form} from './shared.mjs';

export function dailyStatus(d,now=Date.now()){
 const a=d.player,r=d.settings,t=d.today||r;
 const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
 const rate=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000;
 if(!a||!r||!t||![a.practice,a.compound,a.earned].every(amount)||!rate(r.bps)||!rate(t.bps)||
   !Number.isSafeInteger(t.required)||t.required<1||!['round','skill','login'].includes(t.task))return null;
 const count=t.task==='login'?Number(!!d.today):(t.task==='round'?t.rounds:t.skill)??0;
 if(!amount(count)||(t.paid_at&&!amount(t.reward)))return null;
 const expired=d.reset!=null&&(!Number.isFinite(Date.parse(d.reset))||Date.parse(d.reset)<=now);
 const blocked=!!(r.paused||r.maintenance||Date.parse(a.excluded_until)>now);
 const state=expired?'refresh':t.paid_at?'credited':blocked?'paused':
  count<t.required?'open':a.compound===0?'empty':'ready';
 return {state,task:t.task,count:Math.min(count,t.required),required:t.required,rate:t.bps/100,
  credit:t.paid_at?t.reward:0,stored:a.compound};
}

export function dailyCard(d,where,locale='en',now=Date.now()){
 const v=dailyStatus(d,now);
 const hi=locale==='hi', tr=(a,b)=>hi?b:a;
 const link=(label,dest='Compound')=>'<button type="button" data-tab="'+dest+'">'+label+'</button>';
 if(!v)return where==='Compound'?'<section class="panel"><h2>Compound</h2><p>'+tr('Game progression is temporarily unavailable. Refresh to load the current rules.','अभी जानकारी उपलब्ध नहीं है। टास्क की जानकारी फिर से लोड करें।')+'</p>'+form('read','',tr('Refresh','फिर जाँचें'))+'</section>':'';
 const {state,task,count,required,rate,credit,stored}=v;
 const label={
  login:tr('Sign in','साइन इन करें'),
  skill:tr('Solve a Sum Sprint puzzle','Sum Sprint का सवाल हल करें'),
  round:tr('Complete a solo round','एक सोलो राउंड पूरा करें')
 }[task];
 const status={
  refresh:tr('New day · refresh your task','नया दिन · टास्क अपडेट करें'),
  credited:tr('Credited today','आज मिल चुके हैं')+' +'+points(credit),
  paused:tr('Rewards paused','रिवॉर्ड रुके हुए हैं'),
  empty:tr('Task complete · no points stored','टास्क पूरा · कोई पॉइंट जमा नहीं है'),
  open:tr('In progress','जारी है'),
  ready:tr('Ready to claim','रिवॉर्ड तैयार है')
 }[state];
 const details=where==='Compound';
 let button=link(tr('Open Compound','कंपाउंड खोलें'));
 if(state==='refresh')button=form('read','',tr('Refresh task','टास्क अपडेट करें'));
 else if(details){
  button=state==='ready'?form('claim','',tr('Claim game points','गेम पॉइंट लें')):
   state==='open'&&task==='skill'?'<button type="button" data-game="sum">'+tr('Play Sum Sprint','Sum Sprint खेलें')+'</button>':
   state==='open'&&task==='round'?link(tr('Choose solo game','सोलो गेम चुनें'),'Games'):
   state==='open'?form('read','',tr('Check sign-in','साइन इन जाँचें')):
   state==='empty'?'<a href="#daily-allocation">'+tr('View options','विकल्प देखें')+'</a>':
   link(tr('Back to games','गेम्स पर जाएँ'),'Games');
 }
 const note=tr('Free game points only. Missed tasks earn zero.','सिर्फ़ मुफ़्त गेम पॉइंट्स। अधूरे टास्क पर कोई रिवॉर्ड नहीं।');
 return `<section class="daily-card" data-daily="${state}" lang="${hi?'hi':'en'}" aria-labelledby="daily-title">
  <div class="daily-mark" aria-hidden="true"><svg viewBox="0 0 72 72" fill="none">
  <circle cx="36" cy="36" r="31" stroke="currentColor" opacity=".18" stroke-width="5"/>
  <circle cx="36" cy="36" r="31" pathLength="100" stroke="currentColor" stroke-dasharray="${Math.round(100*count/required)} 100" stroke-linecap="round" stroke-width="5" transform="rotate(-90 36 36)"/>
  <path d="M23 24h26v9c0 17-26 17-26 0zM23 27h-6c0 8 2 11 7 11m25-11h6c0 8-2 11-7 11M36 46v6m-9 0h18" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg></div>
  <div class="daily-body"><div class="daily-top"><strong id="daily-title">${tr('Compound · Daily task','कंपाउंड · आज का टास्क')}</strong><span>${status}</span></div>
  <h2>${label}</h2>
  <div class="daily-track"><progress aria-label="${label}" value="${count}" max="${required}"></progress><b>${count} / ${required}</b></div>
  <p>${tr('Stored points','जमा पॉइंट')} <b>${points(stored)}</b> · ${tr('Task bonus','टास्क बोनस')} <b>${rate}%</b></p>
  <small>${note}</small></div>
  <div class="daily-action">${button}${d.reset?'<small>'+tr('Resets in','बाकी समय')+' <b id="countdown" role="timer"></b></small>':''}</div></section>`;
}

export function resetText(reset,now,locale='en'){
 const left=Math.ceil((Date.parse(reset)-now)/1000);
 if(!Number.isFinite(left)||left<=0)return locale==='hi'?'अपडेट करें':'Refresh for today';
 return [Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,'0')).join(':');
}
