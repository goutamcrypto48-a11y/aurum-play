export {makeCues} from './feedback.mjs';
export {resetText} from './daily.mjs';
import {catalog,roundTimes as durations,paceName} from './catalog.mjs';
import {hundredths} from './shared.mjs';
export {hundredths};
import {esc,points,when,card,form,hidden,list,ledger} from './shared.mjs';

export const games=[
 ['wingo','Win Go','Choose a digit',0,9],['fived','5D','Predict the first of five digits',0,9],
 ['k3','K3','Choose the total of three dice',3,18],['trx','Trx Win Go','Choose a digit',0,9],
 ['motorace','MotoRace','Pick the winning rider',1,5],['sum','Sum Sprint','Solve the sum within five minutes']
];
const tutorial={
 wingo:'Choose one number from 0 to 9. The server draws one digit. An exact match wins.',
 fived:'Choose a digit for the leftmost position. All five digits are revealed together. Only the first decides your result.',
 k3:'Choose a total from 3 to 18. The server rolls three six-sided dice. Your pick must match their sum.',
 trx:'Pick a digit from 0 to 9. The server draws an independent number for this round. An exact match wins.',
 motorace:'Pick a rider from 1 to 5. Each rider has the same chance of finishing first. The result is set before the finish animation.',
 sum:'Choose a difficulty and start a puzzle. Enter the total within five minutes. A new puzzle replaces the old one.'
};
export const gallery=(rail=false)=>'<div class="gallery'+(rail?' game-rail':'')+'">'+games.map(([id,title])=>
 `<button data-game="${id}"><img width="416" height="416" loading="lazy" decoding="async" alt="" src="/assets/${id}.webp">${title}</button>`).join('')+
 '<button data-tab="Friends"><img width="416" height="416" loading="lazy" decoding="async" alt="" src="/assets/tictactoe.webp">Tic-tac-toe</button></div>';

export {durations};
function timeOptions(id){
 const periods=[0,...durations[id]];
 return '<div class="pace" role="group" aria-label="Round time">'+
 periods.map(s=>'<button type="button" data-pace="'+s+'" aria-pressed="'+(!s)+'">'+paceName(s)+'</button>').join('')+
 '</div><select hidden aria-label="Round time" name="seconds">'+periods.map(s=>'<option value="'+s+'">'+s+'</option>').join('')+
 '</select><small id="timer-hint" hidden>Pick locks until reveal. Cancel to discard the round.</small>';
}
function recap(games,id){
 const recent=(games||[]).filter(r=>r.game===id);
 const rows=recent.map(r=>'<li><span>'+esc(choiceLabel(r))+'<small class="played-at">'+esc(when(r.at))+'</small></span><strong>'+esc(r.outcome)+'</strong><b class="'+(r.won?'good':'miss')+'">'+(r.won?'Correct':'Miss')+'</b></li>').join('');
 const wins=recent.filter(r=>r.won).length;
 const tally=new Map();
 for(const row of recent){
   const key=choiceLabel(row);
   if(!tally.has(key))tally.set(key,{total:0,correct:0});
   const group=tally.get(key);
   group.total++;
   if(row.won)group.correct++;
 }
 const picks=[...tally].map(([key,g])=>'<div class="pick-record"><b>'+esc(key)+'</b><progress max="'+g.total+'" value="'+g.correct+'"></progress><span>'+g.correct+' / '+g.total+'</span></div>').join('');
 return '<div class="past"><div class="recap-tabs"><button data-recap="history" aria-pressed="true">Game history</button><button data-recap="chart" aria-pressed="false">My chart</button><button data-recap="picks" aria-pressed="false">My picks</button></div>'+
 '<div data-view="history">'+(rows?'<ul><li><b>Pick</b><b>Result</b><b>Round</b></li>'+rows+'</ul>':'<p>Your completed rounds will appear here.</p>')+'</div>'+
 '<div data-view="chart" hidden><p>'+wins+' correct out of '+recent.length+' recent rounds</p><div class="trace">'+recent.slice().reverse().map(r=>'<span title="'+esc(when(r.at))+'" class="'+(r.won?'good':'miss')+'">'+(r.won?'✓':'×')+'</span>').join('')+
 '</div><small>Oldest to newest · From your last 15 solo rounds across games.</small></div>'+
 '<div data-view="picks" hidden><p>Correct answers by pick</p>'+(picks||'<small>Play a round to see your picks.</small>')+'</div></div>';
}
export function timedPanel(t){
 if(!t)return '';
 const game=games.find(g=>g[0]===t.selection.game);
 const id=hidden('id',t.id);
 return '<section class="panel timer-panel"><small>TIMED PRACTICE</small><h2>'+esc(game?.[1])+' · '+esc(choiceLabel(t.selection))+'</h2>'+
   '<strong id="round-time" class="clock"></strong><progress id="round-meter" max="'+Number(t.seconds)+'" value="0" aria-label="Round progress"></progress><p>One timed round at a time. Reveal after the countdown to record a round. Cancelling discards this pick.</p>'+
   '<div class="row">'+form('timer_end',id+'<button disabled>Reveal result</button>')+form('timer_cancel',id,'Cancel timed round')+'</div></section>';
}
const choices={color:['Red','Green','Violet'],size:['Small','Big'],parity:['Even','Odd']};
function variants(id){
 const kinds=id==='motorace'?['exact']:['exact','size',...(['wingo','trx'].includes(id)?['color']:['parity'])];
 return (id==='fived'?[1,2,3,4,5,0]:[1]).flatMap(position=>kinds.filter(kind=>position||kind!=='exact').map(kind=>{
   const prefix=id==='fived'?(position?'Digit '+position+' · ':'Total · '):'';
   const label=prefix+({exact:id==='k3'?'Dice total':'Number',size:'Small or big',color:'Colour',parity:'Even or odd'})[kind];
   return {kind,position,label};
 }));
}
export function choiceLabel(r){
 const label=choices[r.variant]?.[r.pick]??Number(r.pick);
 return (r.game==='fived'?(r.position===0?'Total':'Digit '+(r.position||1))+' · ':'')+label;
}
function outcome(r,hi=false){
 const digits=String(r.outcome).match(/\d/g)||[];
 let art='';
 if(r.game==='k3')art=digits.slice(0,3).map(n=>'<span class="die">'+String.fromCodePoint(0x267f+Number(n))+'</span>').join('');
 if(['wingo','trx','fived'].includes(r.game))art=digits.slice(0,5).map((n,i)=>'<span class="orb '+(r.game==='fived'?(r.position===i+1?'focus':''):(n%2?'green':'red')+('05'.includes(n)?' violet':''))+'">'+n+'</span>').join('');
 if(r.game==='motorace')art='<div class="track">'+[1,2,3,4,5].map(n=>'<div class="lane '+(n===Number(digits[0])?'first':'')+'"><span>'+n+' ▸</span></div>').join('')+'</div>';
 if(r.game==='sum')art='<span class="sum-result">'+esc(r.outcome.split(' = ')[1])+'</span>';
 return `<div class="round-end ${r.won?'win':''}" role="status"><div aria-hidden="true">${art}</div>
 <b>${r.won?(hi?'सही जवाब':'Correct'):(hi?'फिर कोशिश करें':'Try again')} · ${esc(r.outcome)}</b><small>${hi?"आपका जवाब":"Your pick"} · ${esc(choiceLabel(r))} · ${when(r.at)}</small></div>`;
}
// Alternate controls switch the active variant. Only the active group submits a pick.
function pickBoard(id,modes,kind,choice,min,max){
 const layered=id==='wingo'||id==='trx';
 const groups=layered?['color','exact','size']:[kind];
 return groups.map(group=>{
  const low=group==='exact'?min:0;
  const values=choices[group]||Array.from({length:max-min+1},(_,i)=>i+min);
  const layout=group!=='exact'?'group-grid':id==='k3'?'dice-grid':'';
  const mode=modes.findIndex(m=>m.kind===group);
  const options=values.map((value,i)=>{
   const tone=group!=='exact'?value:!layered?'tile':[0,5].includes(i)?'dual'+i:i%2?'green':'red';
   if(group!==kind)return '<button type="button" data-mode="'+mode+'" data-quick="'+(i+low)+'" data-tone="'+tone+'"><span>'+value+'</span></button>';
   return '<label data-tone="'+tone+'"><input type="radio" name="pick" value="'+(i+low)+'" '+(choice===i+low?'checked':'')+'><span>'+value+'</span></label>';
  }).join('');
  return '<div class="pick-grid '+layout+'">'+options+'</div>';
 }).join('');
}
function recentResults(games,id){
 if(!['wingo','trx','fived','motorace','k3'].includes(id))return '';
 const rounds=(games||[]).filter(g=>g.game===id).slice(0,5);
 if(!rounds.length)return '';
 const cells=rounds.map(g=>{
  const digits=String(g.outcome).match(/\d/g)||[];
  const value=id==='k3'?digits.slice(0,3).reduce((total,n)=>total+Number(n),0):id==='fived'?digits.slice(0,5).join(''):digits[0];
  const tone=['wingo','trx'].includes(id)?['0','5'].includes(value)?'dual'+value:Number(value)%2?'green':'red':'tile';
  return '<b data-tone="'+tone+'">'+esc(value??'–')+'</b>';
 }).join('');
 return '<div class="latest-picks" aria-label="My results, newest first"><small>Latest first</small>'+cells+'</div>';
}
export function play(d,id,level='easy',pick,mode=0,locale='en'){
 const game=games.find(g=>g[0]===id);
 if(!game)return '';
 const [,title,help,min,max]=game,q=d.puzzle,last=d.games?.find(x=>x.game===id);
 const cover=catalog.find(row=>row.id===id).cover;
 const face='<img src="/assets/'+id+'.webp" alt="">';
 let controls,guide=tutorial[id];
 const hi=id==='sum'&&locale==='hi';
 if(id==='sum'){
   if(hi)guide='पाँच मिनट में जोड़ हल करें। नया सवाल चुनने पर पुराना सवाल हट जाएगा।';
   controls=form('puzzle','<label>'+(hi?'स्तर':'Difficulty')+'<select name="level">'+['easy','medium','expert'].map((l,i)=>'<option value="'+l+'" '+(level===l?'selected':'')+'>'+(hi?['आसान','मध्यम','कठिन'][i]:l)+'</option>').join('')+'</select></label>',hi?'नया सवाल':'New puzzle');
   if(q)controls+=form('play',hidden('game',id)+hidden('challenge',q.challenge)+sprintBoard(q,hi),hi?'जवाब जाँचें':'Check answer');
 }else{
   const modes=variants(id),{kind,position,label}=modes[mode]||modes[0];
   const low=kind==='exact'?min:0;
   const values=choices[kind]||Array.from({length:max-min+1},(_,i)=>i+min);
   const choice=Number.isInteger(pick)&&pick>=low&&pick<low+values.length?pick:low;
   const options=pickBoard(id,modes,kind,choice,min,max);
   const selector=modes.length>1?'<label>Play style<select id="play-style">'+modes.map((m,i)=>'<option value="'+i+'" '+(i===mode?'selected':'')+'>'+m.label+'</option>').join('')+'</select></label>':'';
   const target=id==='fived'?(position?'digit '+position:'the sum of all five digits'):id==='k3'?'the dice total':'the drawn digit';
   if(kind==='size')guide='Predict the size of '+target+'. Big starts at '+(id==='k3'?11:position?5:23)+'.';
   if(kind==='parity')guide='Will '+target+' be even or odd? Zero counts as even.';
   if(kind==='color')guide='Even digits are red and odd digits are green. Zero and five also count as violet.';
   if(kind==='exact'&&id==='fived')guide='Choose a number for '+target+', counting from the left. The server reveals all five together.';
   const tabs=modes.length===1?'':'<div class="choice-tabs" role="group" aria-label="Pick type">'+modes.map((m,i)=>m.position===position?
    '<button type="button" data-mode="'+i+'" aria-pressed="'+(i===mode)+'">'+({exact:id==='k3'?'Total':'Number',size:'Big / Small',color:'Colour',parity:'Odd / Even'})[m.kind]+'</button>':'').join('')+'</div>';
   const digits=id==='fived'?'<div class="place-tabs" role="group" aria-label="Digit position">'+[1,2,3,4,5,0].map(n=>{
    const index=modes.findIndex(m=>m.position===n&&m.kind===(!n&&kind==='exact'?'size':kind));
    return '<button type="button" data-mode="'+index+'" aria-pressed="'+(n===position)+'">'+(n?'ABCDE'[n-1]:'Σ')+'</button>';
   }).join('')+'</div>':'';
   controls='<div class="native-mode">'+selector+'</div>'+form('play',(d.timer?'':timeOptions(id))+digits+tabs+hidden('game',id)+hidden('variant',kind)+hidden('position',position)+`<fieldset><legend>${kind==='exact'&&id!=='fived'?help:label}</legend>${options}<button type="button" data-random-pick>Random pick</button></fieldset>`,'Play round');
 }
 return `<section class="panel arena arena-${id}"><div class="game-title">${face}<div><small>${hi?'मुफ़्त अभ्यास':'FREE PRACTICE'}</small><h2>${title}</h2></div><button class="secondary" data-tab="Games">${hi?"सभी गेम":"All games"}</button></div>
 <div class="round-strip"><div class="arena-image"><img src="/art/${cover}.webp" width="640" height="400" decoding="async" alt="">${id!=='sum'&&!d.timer?'<output id="pace-readout" aria-label="Selected duration" class="tabular-nums">Instant</output>':''}</div>
 <div><small>${last?(hi?'पिछला नतीजा':'LAST RESULT'):(hi?'कैसे खेलें':'HOW TO PLAY')}</small>${last?'<b>'+esc(last.outcome)+'</b>':''}<p>${guide}</p></div></div>
 ${recentResults(d.games,id)}<div class="arena-controls">${controls}</div>${last?outcome(last,hi):''}${recap(d.games,id)}</section>`;
}
export {rewardPreview} from './progression.mjs';
import {nextCredit,progression,wireProgression} from './progression.mjs';
export function allocationPreview(a,t,input){
 const amount=hundredths(input);
 if(amount<100||amount>a.practice||a.compound+amount>1e12)throw new Error('Choose at least 1 point within the available practice balance.');
 return {amount,remaining:a.practice-amount,total:a.compound+amount,bonus:nextCredit(a.compound+amount,t.bps)};
}
function chart(days){
 if(!days?.length)return '';
 const max=Math.max(1,...days.map(d=>d.reward||0));
 return '<div class="reward-chart">'+[...days].reverse().map(day=>{
   const amount=Number(day.reward||0);
   const height=Math.round(80*amount/max);
   return `<div><svg viewBox="0 0 28 90" aria-hidden="true"><rect x="4" y="2" width="20" height="85" rx="7" fill="currentColor" opacity=".12"/><rect x="4" y="${87-height}" width="20" height="${height}" rx="6" fill="currentColor"/></svg><small>${esc(day.day.slice(-2))}</small></div>`;
 }).join('')+'</div>';
}
export function compound(d,task,locale='en',now=Date.now()){
 const hi=locale==='hi',tr=(en,hindi)=>hi?hindi:en;
 const a=d.player,t=d.today||d.settings,limit=Math.min(a.practice,1e12-a.compound);
 const blocked=d.settings.paused||d.settings.maintenance||Date.parse(a.excluded_until)>now;
 const rate=t.paid_at?d.settings.bps:t.bps;
 const allocate=blocked?tr('<p>Allocations are paused.</p>','<p>अभी पॉइंट जमा नहीं कर सकते।</p>'):limit<100?tr('<p>No earned game points available to allocate.</p>','<p>जमा करने के लिए कम से कम एक उपलब्ध गेम पॉइंट चाहिए।</p>'):
   form('allocate',`<label>${hi?"गेम पॉइंट स्थायी रूप से जमा करें":"Move earned game points permanently"}<input name="amount" type="number" inputmode="decimal" min="1" max="${limit/100}" step=".01" required></label>
   <div class="shortcuts">${[25,50,100].map(n=>`<button type="button" class="secondary" data-fraction="${n}">${n}%</button>`).join('')}</div>
   <output id="allocation-estimate" aria-live="polite" lang="${hi?'hi':'en'}">${tr('Choose how many points to move. You cannot undo this.','जितने पॉइंट जमा करने हैं, उतने लिखें। जमा किए गए पॉइंट वापस नहीं ले सकेंगे।')}</output>`,hi?'पॉइंट जमा करें':'Allocate');
 const help=blocked?tr('Rewards are paused.','अभी रिवॉर्ड रुके हुए हैं।'):t.paid_at?
  tr('Today’s reward has already been credited. New allocations count toward the next eligible day.','आज का रिवॉर्ड मिल चुका है। अब जमा किए गए पॉइंट अगले योग्य दिन से गिने जाएँगे।'):
  tr('Only a completed task earns points. Missed days earn zero.','जिस दिन टास्क पूरा करेंगे, उसी दिन बोनस मिलेगा।');
 const estimate=blocked?'':tr('Next eligible reward estimate','अगले रिवॉर्ड का अनुमान')+' · '+points(nextCredit(a.compound,rate));
 const history=list(d.days,x=>{
   const basis=points(x.basis),percent=Number(x.bps)/100;
   const note=x.paid_at?tr('Based on '+basis+' points at '+percent+'%',basis+' पॉइंट का '+percent+'%'):tr('No reward credited','रिवॉर्ड नहीं मिला');
   return `<b>${esc(x.day)} · +${points(x.reward)}</b><small>${note}</small>`;
 },tr('Complete a task to see your history here.','टास्क पूरा करने के बाद यहाँ पुराना रिकॉर्ड दिखेगा।'));
 return `<section class="compound-hero"><div><small>${tr('COMPOUND · GAME POINTS ONLY','कंपाउंड · सिर्फ़ गेम पॉइंट')}</small>
 <h1>${points(a.compound)}</h1><p>${tr('Earned','अब तक मिले')} +${points(a.earned)} · ${rate/100}% ${tr('per eligible day','हर योग्य दिन')}</p></div>
 <div><b>${estimate}</b><p>${help}</p><small>${tr('Game progression only. No cash value, withdrawal or investment return.','ये पॉइंट सिर्फ़ गेम के लिए हैं। इन्हें पैसे में नहीं बदल सकते।')}</small></div></section>
 ${task}${progression(d,locale,now,blocked)}<div id="daily-allocation">${card(tr('Allocate points','मुफ़्त पॉइंट जमा करें'),'<p><b>'+points(a.practice)+'</b> '+
 tr('earned game points available. Purchased coins and promotional points are not eligible.','गेम पॉइंट उपलब्ध हैं। खरीदे गए कॉइन और प्रमोशनल पॉइंट जमा नहीं कर सकते।')+'</p>'+allocate)}</div>`+
 card(tr('Last 14 active days','पिछले 14 सक्रिय दिन'),chart(d.days)+history)+
 ((d.ledger?.length||d.requests?.length)?'<div class="point-history">'+card(tr('Recent game point activity','गेम पॉइंट का हाल का रिकॉर्ड'),
 ledger(d.ledger||[])+(d.requests?.length?'<h3>'+tr('Past practice requests','पिछले अनुरोध')+'</h3>'+list(d.requests,r=>'<b>'+esc(r.status)+'</b>'+list(r.events,event=>esc(event.note))):''))+'</div>':'')+
 form('read','',tr('Refresh','फिर जाँचें'));
}
export function wireAllocation(el,d){
 wireProgression(el,d);
 const input=el.querySelector('[data-act=allocate] input[name=amount]');
 if(!input)return;
 const output=el.querySelector('#allocation-estimate');
 const hi=output.lang==='hi';
 const rule=d.today?.paid_at?d.settings:d.today||d.settings;
 input.oninput=()=>{
   try{
     const v=allocationPreview(d.player,rule,input.value);
     output.textContent=hi?
      'जमा करने के बाद शेष पॉइंट '+points(v.remaining)+' · कंपाउंड '+points(v.total)+' · अगला अनुमानित रिवॉर्ड +'+points(v.bonus)+'। जमा किए गए पॉइंट वापस नहीं ले सकेंगे।':
      'After allocation · Game points '+points(v.remaining)+' · Compound '+points(v.total)+
       (d.settings.paused?' · Rewards paused':' · Next eligible reward +'+points(v.bonus))+'. This move is permanent.';
   }catch(error){output.textContent=hi?'उपलब्ध सीमा में कम से कम 1 पॉइंट लिखें। दशमलव के बाद दो अंक तक लिख सकते हैं।':error.message;}
 };
 el.querySelectorAll('[data-fraction]').forEach(btn=>btn.onclick=()=>{
   input.value=(Math.max(100,Math.floor(Math.min(d.player.practice,1e12-d.player.compound)*Number(btn.dataset.fraction)/100))/100).toFixed(2);
   input.oninput();
 });
}

// A tactile input surface for the existing server-checked solo puzzle.
export function keypadValue(current,key){
 const value=/^\d{0,3}$/.test(current)?current:'';
 if(key==='erase')return value.slice(0,-1);
 if(key==='clear')return '';
 if(!/^[0-9]$/.test(key)||value.length===3)return value;
 return (value+key).replace(/^0+(?=\d)/,'');
}
export function wireSprint(root){
 const field=root.querySelector('#sum-entry');
 if(!field)return;
 for(const button of root.querySelectorAll('[data-sprint]')){
   button.onclick=()=>{
     field.value=keypadValue(field.value,button.dataset.sprint);
     field.dispatchEvent(new Event('input',{bubbles:true}));
   };
 }
}
function sprintBoard(q,hi){
 const keys=['1','2','3','4','5','6','7','8','9','clear','0','erase'];
 const clear=hi?'साफ़ करें':'Clear',erase=hi?'एक अंक हटाएँ':'Backspace';
 const answer=hi?'जवाब':'Answer';
 return '<div class="sum-deck"><time id="sum-clock" class="clock"></time><label for="sum-entry"><span class="sum-equation"><strong>'+Number(q.a)+'</strong> + <strong>'+Number(q.b)+'</strong> = ?</span><span>'+answer+'</span></label>'+
 '<input id="sum-entry" name="pick" type="number" inputmode="numeric" autocomplete="off" required min="2" max="400" step="1" placeholder="?">'+
 '<div class="sum-pad">'+keys.map(key=>'<button type="button" class="secondary" data-sprint="'+key+'" aria-label="'+(key==='erase'?erase:key==='clear'?clear:key)+'">'+(key==='erase'?'⌫':key==='clear'?clear:key)+'</button>').join('')+'</div></div>';
}
