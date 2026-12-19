import {rand,range,shuffle} from './engine.mjs';
import {playLocalReveal,reefFishArt,reefSwimClass} from './neo-motion.mjs';
const suits=['♠','♥','♦','♣'];
const rank=c=>c%13+1;
const label=c=>['A',2,3,4,5,6,7,8,9,10,'J','Q','K'][c%13]+suits[Math.floor(c/13)];
export function handValue(cards){
 let total=cards.reduce((n,c)=>n+Math.min(rank(c),10),0);
 return total<=11&&cards.some(c=>rank(c)===1)?total+10:total;
}
export function isMeld(cards){
 if(cards.length!==3||new Set(cards).size!==3)return false;
 const r=cards.map(rank).sort((a,b)=>a-b);
 return r[0]===r[2]||(cards.every(c=>Math.floor(c/13)===Math.floor(cards[0]/13))&&r[0]+1===r[1]&&r[1]+1===r[2]);
}
export function play(n,ctx){
 const {stage,controls,el,on,signal,stats,intro,msg,button,end,stopped,beep,later}=ctx;
 const field=el('div',stage,'','club-field '+(ctx.sideRound||'game-'+n));
 const turns=el('div',stage,'Latest','turns');
 turns.setAttribute('aria-label','Last five moves, newest first');
 for(let i=0;i<5;i++)el('b',turns,'–').setAttribute('aria-hidden','true');
 function record(value,hit){
  const mark=el('b',turns,value);
  if(hit===false){globalThis.aurumFX?.impact(field);beep('impact')}
  if(hit===true)beep('score');
  if(hit!==undefined){
   mark.dataset.hit=String(hit);
   mark.setAttribute('aria-label',value+(hit?', success':', missed'));
  }
  turns.insertBefore(mark,turns.firstElementChild);
  if(turns.childElementCount>5)turns.lastElementChild.remove();
 }
 const face=(s,cls='')=>el('div',field,s,'showpiece '+cls);
 let points=0,round=0;
 function update(total){stats(['Turn',Math.min(round+1,total)+' / '+total],['Score',points])}
 function done(){end('Final score · '+points)}
 function choice(text,fn,cls=''){
  const b=el('button',field,text,cls);b.type='button';
  on(b,'click',()=>{if(!stopped()){beep();fn(b)}});return b;
 }
 function finishTurn(total,result,next){
  round++;update(total);msg(result);
  if(round>=total){done();return}
  controls.replaceChildren();
  button('Next round',next,'primary');
 }
 function deal(cards){
  for(const c of cards){
   const card=el('div',field,label(c),'playing-card '+([1,2].includes(Math.floor(c/13))?'rose':''));
   card.dataset.suit=label(c).at(-1);
  }
 }
 if(ctx.sideRound==='javelin'){
  intro('FIELD','Set the angle and speed to land as close to the marker as possible. Five throws. Every metre off target costs one of ten points.');
  const scene=face('','throw-field');
  const goal=el('b',scene,'','distance-goal');
  const spear=el('i',scene,'','spear');
  const panel=el('div',field,'','throw-panel');
  function slider(name,min,max,value,units){
   const label=el('label',panel,name);
   const output=el('strong',label);
   const input=el('input',label);
   Object.assign(input,{type:'range',min,max,value});
   input.setAttribute('aria-label',name);
   const sync=()=>{output.textContent=input.value+units};
   on(input,'input',sync);sync();
   return input;
  }
  const angle=slider('Angle',15,75,40,'°'),speed=slider('Speed',12,30,20,' m/s');
  let target;
  function aim(){
   target=20+rand(61);
   goal.textContent='Target  '+target+' m';
   goal.setAttribute('aria-label','Target '+target+' metres');
   update(5);
  }
  const launch=button('Throw',()=>{
   if(launch.disabled)return;
   const theta=angle.valueAsNumber*Math.PI/180,v=speed.valueAsNumber;
   const distance=Math.round(v*v*Math.sin(2*theta)/9.81);
   const award=Math.max(0,10-Math.abs(target-distance));
   launch.disabled=angle.disabled=speed.disabled=true;
   const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:880;
   const width=scene.clientWidth,height=scene.clientHeight;
   const frames=range(31).map(i=>{
    const t=i/30,dx=distance*t*width/118;
    const dy=-v*v*Math.sin(theta)**2*2*t*(1-t)*height/58;
    return {transform:'translate('+dx+'px,'+dy+'px) rotate('+Math.atan((2*t-1)*Math.tan(theta))+'rad)'};
   });
   spear.getAnimations().forEach(a=>a.cancel());
   spear.animate(frames,{duration,fill:'forwards'});
   later(()=>{
    if(stopped())return;
    points+=award;round++;record(distance+'m',award>0);
    msg(distance+' m · Target '+target+' m · +'+award+' points');
    if(round===5){update(5);done();return}
    aim();launch.disabled=angle.disabled=speed.disabled=false;
   },duration);
  },'primary');
  aim();return;
 }
 if(ctx.sideRound==='hand-duel'){
  intro('HAND DUEL','Rock beats scissors, paper beats rock and scissors beat paper. Win as many of nine throws as you can.');
  const signs=['✊','✋','✌️'],names=['Rock','Paper','Scissors'];
  const hands=face('','hands');
  const own=el('div',hands,'?');el('small',hands,'VS');const rival=el('div',hands,'?');
  update(9);
  names.forEach((name,i)=>button(name,()=>{
   const other=rand(3),tie=i===other,win=(i-other+3)%3===1;
   own.textContent=signs[i];rival.textContent=signs[other];
   own.dataset.hand=names[i].toLowerCase();rival.dataset.hand=names[other].toLowerCase();
   own.setAttribute('aria-label',names[i]);rival.setAttribute('aria-label',names[other]);
   hands.setAttribute('aria-label',name+' against '+names[other]);
   playLocalReveal(own,'dice',0);playLocalReveal(rival,'dice',1);
   record(tie?'Draw':win?'Win':'Miss',tie?undefined:win);
   if(win)points++;
   round++;update(9);msg(name+' vs '+names[other]+' · '+(tie?'Draw':win?'You win':'Opponent wins'));
   if(round===9)done();
  }));
  return;
 }
 if(ctx.sideRound==='crown-flip'){
  intro('CROWN FLIP','Call crown or star before each flip. Ten flips, one point for each correct call.');
  const coin=face('','flip-disc');
  const names=['Crown','Star'];
  update(10);
  names.forEach((name,i)=>button(name,()=>{
   const side=rand(2),win=i===side;
   const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:510;
   for(const b of controls.children)b.disabled=true;
   coin.dataset.face=names[side];coin.setAttribute('aria-label',names[side]);
   coin.animate([{transform:'rotateX(0deg)'},{transform:'translateY(-32px) rotateX(360deg)'},{transform:'rotateX(720deg)'}],{duration,easing:'ease-in-out'});
   later(()=>{
    if(stopped())return;
    for(const b of controls.children)b.disabled=false;
    if(win)points++;
    record(names[side],win);round++;update(10);msg(names[side]+' · '+(win?'Correct':'Miss'));
    if(round===10)done();
   },duration);
  }));
  return;
 }
 if(n===61){
  intro('FLIGHT','Climb one step at a time, or tap Auto to climb every 1.4 seconds. Land to record altitude. Six steps per flight. A hidden storm ends the flight. Five flights, no stakes.');
  function fly(){
   field.replaceChildren();controls.replaceChildren();update(5);
   const sky=face('','ascent'),storm=2+rand(6);
   const gauge=el('strong',sky,'0 m','altitude');
   el('span',sky,'','aircraft').setAttribute('aria-hidden','true');
   let height=0,automatic=false,finished=false;
   msg('Climb by hand or take off on Auto. Land before the storm.');
   function settle(stormy){
    if(finished||stopped())return;
    finished=true;
    const score=stormy?0:height*100;
    record(score+'m',!stormy);
    points+=score;
    sky.classList.remove('automatic');
    if(stormy){sky.classList.add('storm');gauge.textContent='Storm'}
    finishTurn(5,stormy?'Storm · no altitude recorded.':'Landed at '+score+' m.',fly);
   }
   const land=button('Land',()=>settle(false));
   land.disabled=true;
   function climb(){
    if(finished||stopped())return;
    height++;
    sky.dataset.step=height;
    gauge.textContent=height*100+' m';
    land.disabled=false;
    if(height===storm||height===6){settle(height===storm);return}
    msg(automatic?'Auto climb · Tap Land to keep this altitude.':height*100+' m · Land or climb higher.');
    if(automatic)later(tick,1400);
   }
   function tick(){
    if(finished||stopped())return;
    if(document.hidden){later(tick,300);return}
    climb();
   }
   const manual=button('Climb',climb,'primary');
   button('Auto',auto=>{
    automatic=true;
    auto.disabled=manual.disabled=true;
    sky.classList.add('automatic');
    land.className='primary';
    if(height)later(tick,1400);else climb();
   });
  }fly();return;
 }
 if(n===62){
  intro('GEM TRAIL','Reveal ten gems before hitting three traps. Numbers show how many traps touch the revealed square, including diagonals.');
  const bad=new Set(shuffle(range(25)).slice(0,5));let hit=0;
  const draw=()=>stats(['Gems',points+' / 10'],['Traps',hit+' / 3']);
  draw();
  for(let i=0;i<25;i++){
   const b=choice('?',node=>{
    node.disabled=true;
    if(bad.has(i)){node.textContent='×';node.className='hazard';hit++}
    else{
     points++;node.className='found';
     const neighbours=[...bad].filter(j=>Math.abs(i%5-j%5)<=1&&Math.abs(Math.floor(i/5)-Math.floor(j/5))<=1).length;
     node.textContent=String(neighbours);
    }
    node.setAttribute('aria-label','Tile '+(i+1)+(bad.has(i)?', trap':', gem, adjacent traps '+node.textContent));
    record(bad.has(i)?'Trap':'Gem',!bad.has(i));draw();if(points===10||hit===3)end((points===10?'Trail cleared':'Out of lives')+' · '+points+' gems');
   });b.setAttribute('aria-label','Tile '+(i+1));
  }return;
 }
 if(n===63){
  intro('PEG DROP','Choose a starting lane. The ball bounces left or right at each peg. Edge pockets score more. Eight drops.');
  const grid=el('div',field,'','pegs');
  const cells=range(63).map(i=>el('span',grid,(i%9+Math.floor(i/9))%2?'·':'','peg'));
  const awards=[10,6,3,2,1,2,3,6,10];
  const pockets=awards.map(a=>el('b',grid,a));
  let busy=false;update(8);
  for(const lane of [2,4,6])button(['Left','Centre','Right'][lane/2-1],()=>{
   if(busy)return;busy=true;for(const b of controls.children)b.disabled=true;
   pockets.forEach(p=>p.classList.remove('lit'));
   let x=lane,y=0,previous=lane;
   const smooth=!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
   const move=()=>{
    if(stopped())return;
    grid.querySelector('.ball')?.classList.remove('ball');
    const cell=cells[y*9+x];
    cell.classList.add('ball');
    if(y&&smooth)cell.animate?.([
     {transform:'translate('+((previous-x)*100)+'%,-100%)'},
     {transform:'translate('+((previous-x)*55)+'%,-95%)',offset:.45},
     {transform:'none'}
    ],{duration:85,easing:'ease-in'});
    previous=x;
    if(y===6){pockets[x].classList.add('lit');record('+'+awards[x]);points+=awards[x];round++;busy=false;for(const b of controls.children)b.disabled=false;update(8);msg('Pocket +'+awards[x]);if(round===8)done();return}
    x+=x===0?1:x===8?-1:rand(2)?1:-1;y++;later(move,85);
   };move();
  });return;
 }
 if(n===64){
  intro('HIGH OR LOW','Ace is low. Predict whether the next card is higher or lower. Ties score zero. Eight predictions.');
  const pack=shuffle(range(52));let c=pack.pop();deal([c]);update(8);
  for(const dir of [-1,1])button(dir<0?'Lower':'Higher',()=>{
   const next=pack.pop(),delta=Math.sign(rank(next)-rank(c));
   field.replaceChildren();deal([c,next]);c=next;round++;
   record(label(next),dir===delta);if(dir===delta)points++;
   update(8);msg((!delta?'Tie':dir===delta?'Correct':'Miss')+' · Compare with '+label(c));
   if(round===8)done();
  });return;
 }
 if(n===65){
  intro('TOWER STEPS','Choose a door on each floor. One is blocked. A blocked door costs a life. Climb eight floors with three lives.');
  let lives=3;
  function floor(){
   field.replaceChildren();stats(['Floor',points+1],['Lives',lives]);
   const block=rand(3);
   range(3).forEach(i=>choice(String.fromCharCode(65+i),node=>{
    for(const b of field.children)b.disabled=true;
    record(node.textContent,i!==block);if(i===block){lives--;node.textContent='×';node.className='hazard';msg('Blocked · one life lost')}
    else{points++;node.className='found';node.textContent='✓';msg('Floor cleared')}
    stats(['Cleared',points],['Lives',lives]);
    if(!lives||points===8)end((points===8?'Summit reached':'Tower closed')+' · '+points+' floors');
    else later(floor,450);
   },'door'));
  }floor();return;
 }
 if(n===66){
  intro('STAR GRID','Select five numbers from 1–20. Draw five stars and score one for each match. Three rounds.');
  function select(){
   field.replaceChildren();controls.replaceChildren();update(3);const picked=new Set();
   const draw=button('Draw stars',()=>{
    const stars=new Set(shuffle(range(20)).slice(0,5));let hits=0;
    [...field.children].forEach((b,i)=>{
     b.disabled=true;
     if(stars.has(i)){b.textContent='★'+(i+1);b.className=picked.has(i)?'found':'star';if(picked.has(i))hits++}
    });
    record(hits+'/5',hits>0);points+=hits;finishTurn(3,hits+' matching stars',select);
   },'primary');draw.disabled=true;
   range(20).forEach(i=>choice(i+1,b=>{
    if(picked.has(i))picked.delete(i);else if(picked.size<5)picked.add(i);
    b.setAttribute('aria-pressed',String(picked.has(i)));draw.disabled=picked.size!==5;
    msg(picked.size+' / 5 selected');
   }));
  }select();return;
 }
 if(n===67){
  intro('PRISM WHEEL','Pick a colour. The top marker shows the result. Each colour appears four times. Six spins.');
  const wheel=face('','prism');let busy=false;update(6);
  const colours=['Coral','Mint','Gold'];
  colours.forEach((color,i)=>button(color,()=>{
   if(busy)return;busy=true;for(const b of controls.children)b.disabled=true;
   const sector=rand(12);wheel.setAttribute('class','showpiece prism slot'+sector+(round%2?' odd':''));
   later(()=>{
    busy=false;for(const b of controls.children)b.disabled=false;record(colours[sector%3],sector%3===i);if(sector%3===i)points++;round++;update(6);
    msg('Result · '+colours[sector%3]+(sector%3===i?' · Correct':' · Miss'));
    if(round===6)done();
   },720);
  }));return;
 }
 if(n===68){
  intro('DICE DUEL','Call low (2–6), seven or high (8–12). Seven scores three, a correct range scores one. Six rolls.');
  const dice=face('','duel');
  function showDice(a,b,motion=false){dice.replaceChildren();const first=el('span',dice,'','die-face');dice.append(document.createTextNode(' '));const second=el('span',dice,'','die-face');for(const [die,value] of [[first,a],[second,b]]){
    die.dataset.value=value;
    for(let i=0;i<9;i++)el('i',die,'','pip');
   }
   dice.setAttribute('aria-label','Dice '+a+' and '+b);if(motion){playLocalReveal(dice,'cup');playLocalReveal(first,'dice',0);playLocalReveal(second,'dice',1);}}
  showDice(1,1);update(6);
  ['Low','Seven','High'].forEach((t,i)=>button(t,()=>{
   const a=rand(6)+1,b=rand(6)+1,win=Math.sign(a+b-7)===i-1;
   showDice(a,b,true);record(a+b,win);
   points+=win?(i===1?3:1):0;round++;update(6);msg('Total '+(a+b)+(win?' · Correct':' · Miss'));
   if(round===6)done();
  }));return;
 }
 if(n===69){
  intro('REEF CATCH','Tap Cast while the fish crosses the golden centre gate. Ten casts. The fish gets faster after every catch.');
  const water=face('','water reef-scene');
  water.setAttribute('aria-label','Reef Catch playfield, golden centre is the timing gate');
  const gate=el('div',water,'','reef-gate');gate.setAttribute('aria-hidden','true');
  for(let i=0;i<3;i++){const plant=el('i',water,'','reef-plant reef-plant-'+i);plant.setAttribute('aria-hidden','true')}
  const fish=el('span',water,'','reef-swimmer swim0 reef-right');fish.innerHTML=reefFishArt;fish.setAttribute('aria-hidden','true');
  let x=0,dir=1,t=0,frame,lastClass=fish.className;
  const swim=now=>{
   if(stopped())return;
   if(!document.hidden)x+=Math.min(48,now-(t||now))*(.048+points*.005)*dir;
   t=now;if(x>=100||x<=0)dir=x>=100?-1:1;
   x=Math.max(0,Math.min(100,x));const nextClass=reefSwimClass(x,dir);if(nextClass!==lastClass){fish.className=nextClass;lastClass=nextClass;}
   frame=requestAnimationFrame(swim);
  };
  frame=requestAnimationFrame(swim);signal.addEventListener('abort',()=>cancelAnimationFrame(frame));
  update(10);
  button('Cast',()=>{const caught=x>=38&&x<=62;round++;record(caught?'✓':'×',caught);if(caught)points++;update(10);msg(caught?'Caught!':'Missed the gate');
   if(caught&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&typeof gate.animate==='function'){
    gate.getAnimations?.().forEach(a=>a.cancel());
    gate.animate([{opacity:1},{opacity:.55},{opacity:1}],{duration:260,easing:'ease-out'});
   }
   if(round===10)done()},'primary');return;
 }
 if(n===70){
  intro('REEL MATCH','Tap a reel to hold it. Spin the others. Match three identical gems in eight spins. A match resets all reels.');
  const symbols=['✦','◆','●','▲'],values=[0,1,2],held=new Set();update(8);
  const tiles=values.map((v,i)=>choice(symbols[v],b=>{
   if(held.has(i))held.delete(i);else if(held.size<2)held.add(i);
   b.setAttribute('aria-pressed',String(held.has(i)));msg(held.size+' reels held');
  },'reel'));
  const faces=tiles.map(b=>{b.replaceChildren();return el('span',b,'','reel-symbol')});
  function paint(i){
   faces[i].dataset.symbol=values[i];
   tiles[i].setAttribute('aria-label','Reel '+(i+1)+', '+['Amethyst','Sapphire','Ruby','Amber'][values[i]]);
  }
  values.forEach((_,i)=>paint(i));
  button('Spin',()=>{
   tiles.forEach((b,i)=>{if(!held.has(i)){values[i]=rand(4);paint(i);playLocalReveal(faces[i],'reel',i);}});
   round++;
   const unique=new Set(values).size;record(unique===1?'×3':unique===2?'×2':'–',unique===1);
   if(unique===1){
    points++;msg('Triple match!');held.clear();tiles.forEach(b=>b.setAttribute('aria-pressed','false'));
   }else msg('Hold matching symbols before the next spin.');
   update(8);if(round===8)done();
  },'primary');return;
 }
 if(n===71){
  intro('MELD SPRINT','Select three consecutive ranks of one suit (ace low), or three equal ranks. Complete three hands in as few attempts as possible.');
  let tries=0;
  function hand(){
   const suit=rand(4)*13,r=rand(11),meld=round===1?[r,r+13,r+26]:[r+suit,r+suit+1,r+suit+2];
   const cards=shuffle([...meld,...shuffle(range(52).filter(c=>!meld.includes(c))).slice(0,3)]);
   const pick=new Set();field.replaceChildren();controls.replaceChildren();update(3);
   const check=button('Check meld',()=>{
    tries++;
    if(!isMeld([...pick])){msg('Try another set of three.');return}
    record('+'+Math.max(1,11-tries),true);points+=Math.max(1,11-tries);tries=0;
    for(const b of field.children)b.disabled=true;
    finishTurn(3,'Meld complete',hand);
   },'primary');check.disabled=true;
   cards.forEach(c=>{const card=choice(label(c),b=>{
    if(pick.has(c))pick.delete(c);else if(pick.size<3)pick.add(c);
    b.setAttribute('aria-pressed',String(pick.has(c)));check.disabled=pick.size!==3;
   },'playing-card '+([1,2].includes(Math.floor(c/13))?'rose':''));card.dataset.suit=label(c).at(-1)});
   Array.from(field.querySelectorAll('.playing-card')).forEach((card,i)=>playLocalReveal(card,'card',i%3));
  }hand();return;
 }
 if(n===72){
  intro('TWENTY ONE','Draw or stand. Reach 21 without going over. The dealer stands on all 17s. An ace counts as 1 or 11. Five hands.');
  function hand(){
   const deck=shuffle(range(52)),player=[deck.pop(),deck.pop()],dealer=[deck.pop(),deck.pop()];
   controls.replaceChildren();update(5);
   function view(show){
    field.replaceChildren();el('b',field,'Dealer · '+(show?handValue(dealer):'?'),'hand');deal(show?dealer:dealer.slice(0,1));
    if(!show)el('div',field,'✦','playing-card reverse');
    el('b',field,'You · '+handValue(player),'hand');deal(player);
   }
   function settle(){
    const score=handValue(player);
    while(score<=21&&handValue(dealer)<17)dealer.push(deck.pop());
    const house=handValue(dealer);view(true);
    const win=score<=21&&(house>21||score>house);record(score,win);if(win)points++;
    finishTurn(5,win?'You win':score>21?'Bust':score===house?'Draw':'Dealer wins',hand);
   }
   button('Draw',()=>{player.push(deck.pop());if(handValue(player)>=21)settle();else view(false)});
   button('Stand',settle,'primary');view(false);if(handValue(player)===21)settle();
  }hand();
 }
}
