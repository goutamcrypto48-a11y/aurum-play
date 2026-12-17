import {points} from './shared.mjs';

const ceiling=1e12;
export function rewardPreview(balance,bps){
 if(!Number.isSafeInteger(balance)||balance<0||balance>ceiling||!Number.isSafeInteger(bps)||bps<0||bps>1000)throw new RangeError('Invalid points');
 return Number((BigInt(balance)*BigInt(bps)+5000n)/10000n);
}
export const nextCredit=(balance,bps)=>Math.min(ceiling-balance,rewardPreview(balance,bps));

// Simulate in integer hundredths, rounding once per qualifying day as in aurum.hub.
// The preview is read-only. No projection is ever submitted or persisted.
export function projection(start,bps,days,missed){
 if(!Number.isInteger(days)||days<1||days>90||!Number.isInteger(missed)||missed<0||missed>days)throw new RangeError('Invalid schedule');
 rewardPreview(start,bps);
 const series=[start];
 let total=start,twice=null;
 for(let day=1;day<=days;day++){
   if(Math.floor(day*missed/days)===Math.floor((day-1)*missed/days))total+=nextCredit(total,bps);
   if(start>0&&total>=2*start&&twice===null)twice=day;
   series.push(total);
 }
 return {total,series,twice};
}

export function activity(d,now){
 const end=Date.parse(d.reset);
 const today=Number.isFinite(end)?end-1:now;
 const records=new Map((d.days||[]).map(day=>[day.day,day]));
 if(d.today?.day)records.set(d.today.day,d.today);
 const days=Array.from({length:14},(_,i)=>{
   const date=new Date(today-(13-i)*86400000).toISOString().slice(0,10);
   const row=records.get(date);
   return {date,active:Number.isSafeInteger(row?.rounds)&&row.rounds>0,reward:row?.paid_at?row.reward:0};
 });
 let streak=0;
 for(let i=days.at(-1).active?13:12;i>=0&&days[i].active;i--)streak++;
 return {days,streak};
}

function forecast(start,bps,days,missed,hi){
 const tr=(a,b)=>hi?b:a;
 const {total,series,twice}=projection(start,bps,days,missed);
 const gain=total-start;
 const line=series.map((v,i)=>(i*300/days).toFixed(1)+','+(94-86*(v-start)/Math.max(1,gain)).toFixed(1)).join(' ');
 const marker=twice===null?'':'<circle cx="'+(twice*300/days)+'" cy="'+(94-86*(series[twice]-start)/gain)+'" r="4" fill="#8df4cf"/>';
 const milestone=start===0?tr('No points stored yet','अभी कोई पॉइंट जमा नहीं है'):
   start*2>ceiling?tr('2× exceeds the points limit','2× पॉइंट सीमा के बाहर है'):
   twice?tr('2× reached on day ','2× लक्ष्य का दिन ')+twice:
   tr('2× target ','2× लक्ष्य ')+points(start*2)+tr(' · beyond this period',' · इस अवधि के बाद');
 return `<div class="projection-data"><span>${tr('Projected points','अनुमानित पॉइंट')}<strong>${points(total)}</strong></span>
 <span>${tr('Points added','अतिरिक्त पॉइंट')}<strong>+${points(gain)}</strong></span></div>
 <svg class="projection-plot" viewBox="-5 0 310 104" aria-hidden="true">
 <path d="M0 8H300M0 51H300M0 94H300" stroke="currentColor" opacity=".18" stroke-dasharray="3 4"/>
 <polygon points="0,94 ${line} 300,94" fill="currentColor" opacity=".10"/>
 <polyline fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" points="${line}"/>${marker}</svg>
 <div class="projection-axis"><span>${tr('Start','शुरू')} · ${points(start)}</span><span>${days-missed} / ${days} ${tr('active days','सक्रिय दिन')}</span></div>
 <p>${milestone}</p>`;
}

export function progression(d,locale,now,blocked){
 const hi=locale==='hi',tr=(a,b)=>hi?b:a;
 const {days,streak}=activity(d,now);
 const start=d.player.compound,rate=d.settings.bps;
 const track=days.map(x=>`<li class="${x.active?'played':''}" title="${x.date} · +${points(x.reward)}"><span class="day-dot">${x.active?'✓':'·'}</span><small>${x.date.slice(-2)}</small></li>`).join('');
 const history=`<section class="panel run-history"><h2>${tr('Solo streak','लगातार सोलो खेल')} · ${streak}${streak===14?'+':''} ${tr(streak===1?'day':'days','दिन')}</h2>
 <ol>${track}</ol><p>${tr('Last 14 days in UTC. A check marks a completed solo round.','पिछले 14 दिन (UTC)। सही का निशान पूरा हुआ सोलो राउंड दिखाता है।')}</p></section>`;
 if(blocked||d.settings.task!=='round'||d.settings.required!==1)return history;
 return history+`<section class="panel projection" lang="${hi?'hi':'en'}"><h2>${tr('Plan your next streak','अगले दिनों का अनुमान')}</h2>
 <p>${tr('Finish one signed-in solo round on each active day. A win is optional.','हर सक्रिय दिन साइन इन करके एक सोलो राउंड पूरा करें। जीत ज़रूरी नहीं है।')} Win Go, K3, 5D, TRX, MotoRace, Sum Sprint.</p>
 <label for="plan-days">${tr('Days ahead','कुल दिन')} <b>30</b></label><input id="plan-days" type="range" min="1" max="90" value="30">
 <label for="plan-missed">${tr('Days missed','छूटे दिन')} <b>0</b></label><input id="plan-missed" type="range" min="0" max="30" value="0">
 <div id="plan-result" aria-live="polite">${forecast(start,rate,30,0,hi)}</div>
 <small>${tr('Estimate from tomorrow at ','कल से अनुमानित दर ')}${rate/100}%. ${tr('Misses are spaced evenly and add zero. Only stored game points count. No cash value.','छूटे दिन समान अंतर पर हैं और कोई पॉइंट नहीं मिलता। सिर्फ़ जमा गेम पॉइंट गिने जाते हैं। कोई नकद मूल्य नहीं है।')}</small></section>`;
}

export function wireProgression(el,d){
 const days=el.querySelector('#plan-days'),missed=el.querySelector('#plan-missed');
 if(!days||!missed)return;
 const output=el.querySelector('#plan-result');
 days.oninput=missed.oninput=()=>{
   missed.max=days.value;
   for(const slider of [days,missed])slider.labels[0].querySelector('b').textContent=slider.value;
   output.innerHTML=forecast(d.player.compound,d.settings.bps,days.valueAsNumber,missed.valueAsNumber,days.closest('[lang]').lang==='hi');
 };
}
