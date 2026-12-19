// Local bonus rounds. State is discarded on navigation. Only the tab remembers best scores.
import {rand,range,shuffle} from './engine.mjs';
const fmt=x=>x.toFixed(2)+'×';
export const flightFactor=t=>Math.exp(t/4800);
export const trafficY=(ms,period,phase,down)=>50+(down?1:-1)*(((ms/period+phase)%1)-.5)*150;
export const liftHeight=(ms,level)=>50-37*Math.cos(ms*(.0021+level*.00018));
const ranks=['High card','Pair','Flush','Run','Pure run','Trio'];
const cardLabel=c=>['2','3','4','5','6','7','8','9','10','J','Q','K','A'][c%13]+['♠','♥','♦','♣'][Math.floor(c/13)];
export function handRank(cards){
 if(cards.length!==3||new Set(cards).size!==3||!cards.every(x=>Number.isInteger(x)&&x>=0&&x<52))throw new RangeError('Invalid hand');
 const [a,b,c]=cards.map(n=>n%13+2).sort((x,y)=>y-x);
 const flush=cards.every(x=>Math.floor(x/13)===Math.floor(cards[0]/13));
 const run=a===14&&b===3&&c===2?3:a-b===1&&b-c===1?a:0;
 if(a===c)return [5,a];
 if(run)return [flush?4:3,run];
 if(a===b||b===c)return [1,b,a===b?c:a];
 return [flush?2:0,a,b,c];
}
export function compareHands(left,right){
 const a=handRank(left),b=handRank(right);
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return Math.sign(a[i]-b[i]);
 return 0;
}

export function play(_,ctx){
 const {stage,stats,controls,el,on,signal,help,button,beep,stopped,end,intro,msg,sideRound:id}=ctx;
 const fx=globalThis.aurumFX;
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 const make=(parent,cls,txt='',tag='div')=>el(tag,parent,txt,cls);
 const board=make(stage,'showcase'),strip=make(board,'flight-strip');
 const scene=make(board,'scene'),bar=make(board,'instrument');
 const bestKey='aurum-arcade-record:'+id;
 let total=0,round=1,best=0,playing=false,paused=false,elapsed=0,last=0,nextPaint=0,frame;
 let paint,pauseButton,primary,handled=false;
 const rounds=id==='royal-three'?5:id==='lift-off'?6:3;
 try{best=Math.max(0,Number(sessionStorage.getItem(bestKey))||0)}catch{}
 const sprite=(parent,type)=>{
  const piece=make(parent,'piece '+type,'','i');
  piece.setAttribute('aria-hidden','true');return piece;
 };
 const update=()=>stats(['Round',round+'/'+rounds],['Score',total],['Best',best||'–']);
 const info=(title,instructions)=>{intro(title,instructions);help.textContent=instructions};
 const action=(text,fn,main=false)=>{
  const b=button(text,()=>{if(!paused&&!handled&&!stopped())fn(b)},main?'primary':'');
  if(main)primary=b;
  return b;
 };
 const clear=()=>{
  handled=false;controls.replaceChildren();scene.replaceChildren();bar.replaceChildren();
  pauseButton=primary=null;board.dataset.phase='ready';update();
 };
 for(let i=0;i<rounds;i++)make(strip,'',String(i+1),'b');
 strip.setAttribute('aria-label','Results in this match');
 function finish(value,caption,short,success){
  if(stopped()||handled)return;
  handled=true;playing=false;cancelAnimationFrame(frame);
  board.dataset.phase=success?'clear':'miss';
  total+=value;update();
  const mark=strip.children[round-1];
  mark.textContent=short;mark.className=success?'passed':'missed';
  const note=caption+' · +'+value+' pts';
  msg(note);
  if(success){fx?.score(scene);beep('score')}else{fx?.impact(scene);beep('impact')}
  controls.replaceChildren();primary=null;
  if(round===rounds){
   const improved=total>best;
   if(improved){
    best=total;update();
    try{sessionStorage.setItem(bestKey,String(best))}catch{}
   }
   end((improved?'New best':'Match complete')+' · '+total+' pts');
   msg(note);
   if(improved)fx?.score(stage,true);
  }else{
   primary=button('Next round',()=>{if(handled){round++;start()}},'primary');
  }
 }
 const stopClock=()=>{playing=false;cancelAnimationFrame(frame)};
 signal.addEventListener('abort',stopClock,{once:true});
 function tick(now){
  if(!playing||paused||stopped())return;
  if(now>=nextPaint-.5){
   elapsed+=Math.min(80,now-last);last=now;
   nextPaint=Math.max(nextPaint+1000/60,now+1);
   paint(elapsed);
  }
  if(playing&&!paused&&!stopped())frame=requestAnimationFrame(tick);
 }
 function toggle(){
  if(!playing||stopped())return;
  paused=!paused;pauseButton.textContent=paused?'Resume':'Pause';
  board.classList.toggle('frozen',paused);
  for(const b of controls.children)if(b!==pauseButton)b.inert=paused;
  if(paused){cancelAnimationFrame(frame);beep('pause')}
  else{last=nextPaint=performance.now();frame=requestAnimationFrame(tick);beep('start')}
 }
 function launch(fn){
  paint=fn;elapsed=0;paused=false;playing=true;board.dataset.phase='active';
  pauseButton=button('Pause',toggle);
  last=nextPaint=performance.now();paint(0);frame=requestAnimationFrame(tick);
 }
 const pause=()=>{if(playing&&!paused)toggle()};
 on(window,'blur',pause);
 on(document,'visibilitychange',()=>{if(document.hidden)pause()});
 for(const key of ['guide-button','round-more','recent','related'])on(document.getElementById(key),'click',pause);
 on(document,'keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||stopped()||e.target.matches('input,select,textarea,[contenteditable]'))return;
  if(document.querySelector('#game-guide.expanded')||document.getElementById('round-tools')?.matches('[popover]')&&document.getElementById('round-tools').matches(':popover-open'))return;
  if(e.code==='KeyP'&&playing){e.preventDefault();if(!e.repeat)toggle()}
  if(e.code==='Space'&&primary&&!paused&&(!e.target.closest('button,a')||e.target.closest('#controls'))){e.preventDefault();if(!e.repeat)primary.click()}
  if(e.code==='KeyL'&&playing&&!paused&&!e.repeat)controls.querySelector('.save-run')?.click();
 });
 on(document,'keyup',e=>{if(e.code==='Space'&&e.target.closest('#controls'))e.preventDefault()});
 function jet(){
  info('FLIGHT','Take off, then land before a hidden storm. A landing scores 100 × the flight factor. A storm scores zero. Set an optional auto-landing before takeoff. Space to launch or land, P to pause.');
  const sky=make(scene,'airspace'),trace=make(sky,'trace-map');
  const clock=make(sky,'jet-clock','0.0 s');
  make(sky,'distant-ridge','','i');
  const marks=make(sky,'flight-marks');
  for(const n of ['2×','4×','8×'])make(marks,'',n,'span');
  trace.innerHTML='<svg viewBox="0 0 320 220" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="haze" x2="0" y2="1"><stop stop-color="#ffb429" stop-opacity=".4"/><stop offset="1" stop-color="#ffb429" stop-opacity=".01"/></linearGradient></defs><path fill="url(#haze)"/><path fill="none" stroke="#ffbf50" stroke-width="4" stroke-linecap="round"/></svg>';
  const [wash,line]=trace.querySelectorAll('path');
  const plane=sprite(sky,'airliner'),storm=sprite(sky,'thunder');
  storm.hidden=true;
  const hud=make(sky,'air-readout');
  const state=make(hud,'','ON RUNWAY','small'),value=make(hud,'','1.00×','strong');
  const limit=2200+rand(11100);
  let auto=0;
  const show=t=>{
   const k=t/13500,x=42+231*k**.76,y=187-145*(.26*k+.74*k*k);
   const path='M 12 193 Q '+(x*.69)+' 193 '+x.toFixed(2)+' '+y.toFixed(2);
   wash.setAttribute('d',path+' V 220 H12Z');line.setAttribute('d',path);
   plane.style.left=x/3.2+'%';plane.style.top=y/2.2+'%';
   plane.style.rotate=-(7+k*30)+'deg';
   value.textContent=fmt(flightFactor(t));
   clock.textContent=(t/1000).toFixed(1)+' s';
  };
  show(0);
  function land(time,hit=false){
   show(time);plane.hidden=hit;storm.hidden=!hit;
   if(hit&&!calm.matches)fx?.enter(storm);
   state.textContent=hit?'STORM':'LANDED';
   const amount=hit?0:Math.round(flightFactor(time)*100);
   finish(amount,hit?'Flight lost':'Safe landing',fmt(flightFactor(time)),!hit);
  }
  bar.setAttribute('role','group');bar.setAttribute('aria-label','Auto land');
  make(bar,'auto-caption','Auto land','span');
  for(const factor of [0,1.5,2,3,5]){
   const option=make(bar,'factor',factor?factor+'×':'Off','button');
   option.setAttribute('aria-pressed',String(factor===auto));
   on(option,'click',()=>{
    if(playing||handled)return;
    auto=factor;
    for(const sibling of bar.querySelectorAll('button'))sibling.setAttribute('aria-pressed',String(option===sibling));
   });
  }
  const launchButton=action('Take off',b=>{
   if(playing)return land(elapsed);
   for(const o of bar.querySelectorAll('button'))o.disabled=true;
   state.textContent='IN FLIGHT';b.textContent='Land';
   msg(auto?'Auto land at '+auto+'× or land earlier.':'Land before the storm to save your score.');
   const target=auto?4800*Math.log(auto):Infinity;
   launch(t=>{
    if(t>=Math.min(limit,target))return target<limit?land(target):land(limit,true);
    show(t);
   });
  },true);
  on(scene,'click',()=>{if(playing&&!paused)launchButton.click()});
  msg('Fly longer for a higher score. A storm ends the flight.');
 }
 function road(){
  info('CROSSING','Hop across eight lanes. Time each jump so the car misses the crossing at landing. Each cleared island is safe. Save your score early or reach the finish for a 100 point bonus. A hit loses only this run. Space to hop, L to save, P to pause.');
  const track=make(scene,'highway');
  const lanes=range(10).map(i=>{
   const lane=make(track,'lane'+(!i||i===9?' verge':''));
   make(lane,'lane-no',!i?'GO':i===9?'★':String(i),'b');
   const car=i&&i<9?sprite(lane,i%3?'coupe':'pickup'):null;
   return {lane,car,period:1850+rand(850),phase:i===1?.66:i===2?.32:rand(100)/100,down:i%2===0};
  });
  const bird=sprite(scene,'bird');
  const signalLamp=make(scene,'cross-signal','READY','b');
  const potential=make(bar,'','0 pts','strong');
  const distance=make(bar,'','0 / 8 lanes');
  const fast=make(bar,'factor','Cruise','button');
  fast.setAttribute('aria-pressed','false');
  let pace=1,step=0,takeoff=null;
  on(fast,'click',()=>{
   if(playing||handled)return;
   pace=pace===1?1.45:1;fast.textContent=pace===1?'Cruise':'Turbo';
   fast.setAttribute('aria-pressed',String(pace>1));
  });
  function locate(t){
   const jump=takeoff===null?0:Math.min(1,(t-takeoff)/260);
   const pos=step+jump;
   track.style.transform='translate3d('+(-Math.min(pos,6)*10)+'%,0,0)';
   bird.style.left=12.5+25*Math.max(pos-6,0)+'%';
   bird.style.top=50-(calm.matches?0:14*Math.sin(jump*Math.PI))+'%';
   for(const r of lanes)if(r.car&&!r.car.hidden){
    r.y=trafficY(t*pace,r.period,r.phase,r.down);
    r.car.style.top=r.y+'%';
    r.car.style.rotate=r.down?'180deg':'0deg';
   }
  }
  locate(0);
  const price=()=>Math.round(step*(step+1)*5*pace);
  const hop=action('Start run',b=>{
   if(!playing){
    b.textContent='Hop';fast.disabled=true;msg('Tap Hop or the road when the signal says GO.');
    launch(t=>{
     // Use the same landing instant for the crossing light and collision.
     locate(takeoff===null?t:Math.min(t,takeoff+260));
     if(takeoff===null){
      const r=lanes[step+1];
      const safe=Math.abs(trafficY((t+260)*pace,r.period,r.phase,r.down)-50)>=23;
      const label=safe?'GO':'WAIT';
      if(signalLamp.textContent!==label){
       signalLamp.textContent=label;signalLamp.dataset.safe=String(safe);
      }
      return;
     }
     if(t-takeoff<260)return;
     takeoff=null;step++;
     const next=lanes[step];
     if(Math.abs(next.y-50)<23){
      signalLamp.textContent='HIT';signalLamp.dataset.safe='false';potential.textContent='0 pts';return finish(0,'Traffic hit','Hit',false);
     }
     signalLamp.textContent=step===8?'FINISH':'SAFE';signalLamp.dataset.safe='true';
     next.lane.classList.add('safe');next.car.hidden=true;
     distance.textContent=step+' / 8 lanes';potential.textContent=price()+' pts';
     if(step===8)return finish(price()+100,'Across! Bonus +100',String(price()+100),true);
     beep('score');fx?.score(bird);
     hop.disabled=save.disabled=false;msg('Hop again or save '+price()+' points.');
    });
   }else if(takeoff===null){
    signalLamp.textContent='HOP';takeoff=elapsed;hop.disabled=save.disabled=true;
   }
  },true);
  const save=action('Save score',()=>{if(step&&takeoff===null)finish(price(),'Score saved',String(price()),true)});
  save.classList.add('save-run');save.disabled=true;
  on(scene,'click',()=>{if(playing&&!paused)hop.click()});
  msg('Cross eight lanes. Tap Cruise for faster traffic and more points.');
 }
 function lift(){
  info('TIMING','Stop the lift with its centre inside the lit floor. Six stops, each one faster. A perfect stop earns 100 points. Space starts or stops, P pauses.');
  const shaft=make(scene,'shaft');
  const target=[65,38,76,24,47,70][round-1];
  const band=make(shaft,'landing-zone');
  band.style.top=(100-target)+'%';
  make(band,'','F'+String(round).padStart(2,'0'),'b');
  const car=sprite(shaft,'lift');
  const height=make(bar,'','13 m','strong');
  make(bar,'','Target '+target+' m · ±8 m');
  const draw=t=>{
   const pos=liftHeight(t,round);
   car.style.top=(100-pos)+'%';
   height.textContent=pos.toFixed(1)+' m';
   band.classList.toggle('aligned',Math.abs(pos-target)<=8);
  };
  draw(0);
  action('Start lift',b=>{
   if(!playing){b.textContent='Stop';msg('Stop when the floor lights up green.');launch(draw);return}
   const diff=Math.abs(liftHeight(elapsed,round)-target);
   const award=diff<=8?100-Math.round(diff*10):0;
   finish(award,diff<=1?'Perfect stop':award?'Floor reached':'Missed the floor',String(award),award>0);
  },true);
  msg('Line up the lift with the gold floor.');
 }
 function royal(){
  info('CARDS','Five hands. Tap one of your cards to replace it once, or keep all three. Reveal to compare. Strongest first: trio, pure run, run, flush, pair, high card. A-2-3 is low. Suits tie. Win 100 points, draw 25.');
  const deck=shuffle(range(52)),own=deck.splice(0,3),dealer=deck.splice(0,3);
  const table=make(scene,'green-table');
  const other=make(table,'card-row');
  const ribbon=make(table,'rank-band','Dealer  •  Hidden');
  const hand=make(table,'card-row');
  const strength=make(bar,'','', 'strong');
  const exchanges=make(bar,'','1 swap left');
  let selected=-1,used=false;
  const card=(parent,c,i,choose=false)=>{
   const name=c===null?'':cardLabel(c);
   const item=make(parent,'royal-card'+(name&&'♥♦'.includes(name.at(-1))?' red':''),'',choose?'button':'div');
   if(!name){item.classList.add('back');sprite(item,'crown');return}
   make(item,'',name.slice(0,-1),'b');make(item,'',name.at(-1),'span');
   if(choose){
    item.setAttribute('aria-label','Select '+name);
    item.setAttribute('aria-pressed',String(i===selected));
    on(item,'click',()=>{
     if(handled||used)return;
     selected=selected===i?-1:i;
     Array.from(hand.children).forEach((child,j)=>child.setAttribute('aria-pressed',String(j===selected)));
     swap.disabled=selected===-1;
     msg(selected===-1?'Select a card or reveal.':'Swap '+cardLabel(own[selected])+' or reveal this hand.');
    });
   }
   return item;
  };
  const showHand=()=>{
   hand.replaceChildren();own.forEach((c,i)=>card(hand,c,i,!used));
   strength.textContent=ranks[handRank(own)[0]];
   fx?.enter(hand);
  };
  dealer.forEach((_,i)=>card(other,null,i));showHand();
  const swap=action('Swap',b=>{
   if(selected<0||used)return;
   used=true;own[selected]=deck.pop();b.disabled=true;
   exchanges.textContent='Swap used';showHand();msg('Reveal both hands to compare.');
  });
  swap.disabled=true;
  action('Reveal',()=>{
   other.replaceChildren();dealer.forEach((c,i)=>card(other,c,i));
   fx?.enter(other);
   for(const b of hand.querySelectorAll('button')){b.disabled=true;b.setAttribute('aria-pressed','false')}
   const outcome=compareHands(own,dealer);
   ribbon.textContent='Dealer · '+ranks[handRank(dealer)[0]];
   exchanges.textContent=outcome>0?'Win':outcome<0?'Loss':'Tie';
   finish(outcome>0?100:outcome<0?0:25,outcome>0?'You win':outcome<0?'Dealer wins':'Draw',exchanges.textContent,outcome>0);
  },true);
  msg('Pick one card to swap, or reveal your hand now.');
 }
 function start(){
  clear();
  ({'jet-rush':jet,'chicken-crossing':road,'royal-three':royal,'lift-off':lift})[id]();
  fx?.enter(scene);
 }
 start();
}
