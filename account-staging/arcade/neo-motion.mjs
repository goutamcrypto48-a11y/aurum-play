// Event-driven presentation for free skill games; no scoring or timing changes.
import {referenceMemorySymbol,catalogArtPath} from '../catalog.mjs';
const selectors={memory:'.memory-card',merge:'.merge-cell',slide:'.slide-tile',connect:'.disc',pattern:'.pattern-pad',target:'.target-cell',word:'.word-letters span'};
export const neoGames=Object.freeze(Object.keys({...selectors,reaction:'.reaction-area'}));
export function neoArtPath(game){
  return catalogArtPath(game);
}
export function motionFor(game,before,after){
  if(!before||!after)return null;
  if(game==='slide'){
    const x=before.x-after.x,y=before.y-after.y;
    if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)+Math.abs(y)<1)return null;
    return {frames:[{transform:'translate('+x+'px,'+y+'px)'},{transform:'none'}],duration:160,easing:'cubic-bezier(.2,.8,.2,1)'};
  }
  if(before.signature===after.signature)return null;
  if(game==='memory'){
    if(after.matched&&!before.matched)return {cue:'neo-match',frames:[{transform:'scale(.97)'},{transform:'scale(1.035)',offset:.55},{transform:'none'}],duration:215,easing:'ease-out'};
    if(before.revealed!==after.revealed)return {target:'turn',cue:after.revealed?'neo-reveal':null,frames:[{transform:'rotateY('+(before.revealed?180:0)+'deg)'},{transform:'rotateY('+(after.revealed?180:0)+'deg)'}],duration:235,easing:'cubic-bezier(.4,0,.2,1)'};
  }
  if(game==='connect'&&after.occupied&&!before.occupied)return {frames:[{transform:'translateY(-'+Math.max(24,Math.min(240,after.y||24))+'px)',opacity:.35},{transform:'translateY(3px)',offset:.84,opacity:1},{transform:'none',opacity:1}],duration:235,easing:'cubic-bezier(.45,.05,.75,1)'};
  if(game==='merge'&&after.occupied)return {frames:[{transform:'scale(.9)',opacity:.85},{transform:'none',opacity:1}],duration:145,easing:'ease-out'};
  if(game==='word')return {frames:[{opacity:.65,transform:'translateY(5px)'},{opacity:1,transform:'none'}],duration:180,easing:'ease-out'};
  // Reaction, target and sequence timing is intentionally unaffected.
  return null;
}
function read(stage,game){
  const selector=selectors[game];
  if(!selector)return [];
  const frame=game==='connect'?stage.getBoundingClientRect():null;
  return [...stage.querySelectorAll(selector)].map((node,i)=>{
    const cl=node.classList,rect=game==='slide'||frame?node.getBoundingClientRect():null;
    return {node,key:node.dataset.key??String(i),signature:node.className+'|'+node.textContent,
      x:rect?.left??0,y:rect?(frame?rect.top-frame.top:rect.top):0,
      matched:cl.contains('matched'),revealed:cl.contains('revealed'),
      faceMark:game==='memory'?node.querySelector('.card-face>span')?.textContent:'',
      faceLabel:game==='memory'?node.querySelector('.card-face>small')?.textContent:'',
      occupied:game==='connect'?cl.contains('p1')||cl.contains('p2'):cl.contains('tile')};
  });
}
export function captureMotion(stage,game){
  if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return null;
  return new Map(read(stage,game).map(({node,...v})=>[v.key,v]));
}
export function playMotion(stage,game,before){
  if(!before?.size||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  for(const current of read(stage,game)){
    const old=before.get(current.key),effect=motionFor(game,old,current);
    if(!effect)continue;
    const target=effect.target==='turn'?current.node.querySelector('.card-turn'):current.node;
    if(effect.cue)current.node.classList.add(effect.cue);
    if(!target||typeof target.animate!=='function')continue;
    // Only the previously visible face is retained while a mismatched card closes.
    const closing=game==='memory'&&old?.revealed&&!current.revealed;
    const mark=closing?current.node.querySelector('.card-face>span'):null;
    const label=closing?current.node.querySelector('.card-face>small'):null;
    if(mark)mark.innerHTML=referenceMemorySymbol(old.faceLabel);if(label)label.textContent=old.faceLabel||'';
    const animation=target.animate(effect.frames,{duration:effect.duration,easing:effect.easing});
    if(closing){
      // A new turn may reopen this node before its old close finishes.
      const clear=()=>{
        if(current.node.classList.contains('revealed'))return;
        if(mark)mark.textContent='';
        if(label)label.textContent='';
      };
      animation.finished?.then(clear,clear);
    }
  }
}


// Cosmetic motion for the isolated free arcade, never a source of outcomes.
const activeReveals=new WeakMap();
export function localReveal(kind,index=0){
  const delay=Math.max(0,Math.min(2,index))*45;
  if(kind==='cup')return {frames:[{transform:'rotate(0deg)'},{transform:'rotate(-5deg)'},{transform:'rotate(5deg)'},{transform:'rotate(0deg)'}],duration:150,delay:0};
  if(kind==='dice')return {frames:[{transform:'translateY(-9px) rotateX(-240deg) rotateY(180deg)'},{transform:'translateY(-15px) rotateX(-80deg) rotateY(40deg)',offset:.62},{transform:'translateY(2px) rotateX(0deg) rotateY(0deg)',offset:.85},{transform:'none'}],duration:370,delay:100+delay};
  if(kind==='reel')return {frames:[{transform:'translateY(-65%) rotateX(-480deg)',opacity:.3},{transform:'translateY(7%) rotateX(-70deg)',opacity:.85,offset:.77},{transform:'translateY(0) rotateX(0deg)',opacity:1}],duration:390,delay};
  if(kind==='card')return {frames:[{transform:'rotateY(-80deg)',opacity:.55},{transform:'none',opacity:1}],duration:210,delay};
  return null;
}
export function playLocalReveal(node,kind,index=0){
  if(!node||typeof node.animate!=='function')return;
  activeReveals.get(node)?.cancel();
  if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const motion=localReveal(kind,index);if(!motion)return;
  const animation=node.animate(motion.frames,{duration:motion.duration,delay:motion.delay,easing:'cubic-bezier(.16,.8,.25,1)',fill:'backwards'});
  activeReveals.set(node,animation);
  const clear=()=>{if(activeReveals.get(node)===animation)activeReveals.delete(node)};
  animation.finished?.then(clear,clear);
}
export function racerTilt(vx,reduced=false){
  return reduced||!Number.isFinite(vx)?0:Math.max(-.22,Math.min(.22,vx*.05));
}
export function roadPhase(distance,y,period=40){
  if(![distance,y,period].every(Number.isFinite)||period<=0)return 0;
  return ((y-distance)%period+period)%period;
}


// Bounded, deterministic visual feedback for existing local skill games.
// All coordinates are presentation-only; the simulation never reads these.
export function impactSpecks(x,y,age,reduced=false){
  if(reduced||![x,y,age].every(Number.isFinite)||age<0||age>=18)return [];
  const t=age/18,alpha=(1-t)*.85;
  return Array.from({length:6},(_,i)=>{
    const angle=i*Math.PI/3+.23;
    const radius=3+20*(1-(1-t)*(1-t));
    return {x:x+Math.cos(angle)*radius,y:y+Math.sin(angle)*radius,r:1.2+1.6*(1-t),alpha};
  });
}
export function ballTrail(samples,reduced=false){
  if(reduced||!Array.isArray(samples))return [];
  return samples.slice(-5).filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)).map(([x,y],i)=>({x,y,r:2.6+i*.64,alpha:.07+i*.055}));
}
export function mineCellAppearance(value){
  if(value==='✹')return 'mine-hit';
  if(value==='⚑')return 'mine-flag';
  if(value==='·')return 'mine-clear';
  return Number.isInteger(value)&&value>=1&&value<=8?'mine-number-'+value:'mine-covered';
}
// Original supplied Windward illustration (07_Sprites_And_Game_Assets/objects/tide-choir.svg).
// SVG geometry only; not a captured reference game asset.
export const reefFishArt='<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path fill="#57e7d6" d="M9 55Q36 7 74 44L97 26 93 71 72 60Q39 93 9 55Z"/><path d="M31 39Q44 57 31 70M47 36Q61 50 45 72M56 38Q72 56 56 68" fill="none" stroke="#125167" stroke-width="5"/><circle cx="21" cy="51" r="4" fill="#0b2435"/><path fill="#ffce79" d="M37 32L63 16 61 36Z"/></svg>';
export function reefSwimClass(x,dir){
  const at=Number.isFinite(x)?Math.round(Math.min(100,Math.max(0,x))):0;
  return 'swim'+at+' reef-swimmer '+(dir<0?'reef-left':'reef-right');
}
