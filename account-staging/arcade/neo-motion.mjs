// Event-driven presentation for free skill games; no scoring or timing changes.
const selectors={memory:'.memory-card',merge:'.merge-cell',slide:'.slide-tile',connect:'.disc',pattern:'.pattern-pad',target:'.target-cell',word:'.word-letters span'};
export const neoGames=Object.freeze(Object.keys({...selectors,reaction:'.reaction-area'}));
export function neoArtPath(game){
  return neoGames.includes(game.id)?'/art/neo-skill.svg#'+game.id:'/art/'+game.cover+(game.vector?'.svg':'.webp');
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
    if(after.matched&&!before.matched)return {frames:[{transform:'scale(.94)'},{transform:'scale(1.025)',offset:.7},{transform:'none'}],duration:230,easing:'ease-out'};
    if(before.revealed!==after.revealed)return {frames:[{transform:'perspective(600px) rotateY(-75deg)',opacity:.65},{transform:'none',opacity:1}],duration:230,easing:'ease-out'};
  }
  if(game==='connect'&&after.occupied&&!before.occupied)return {frames:[{transform:'translateY(-'+Math.max(24,Math.min(240,after.y||24))+'px)',opacity:.35},{transform:'translateY(3px)',offset:.84,opacity:1},{transform:'none',opacity:1}],duration:300,easing:'cubic-bezier(.45,.05,.75,1)'};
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
    const effect=motionFor(game,before.get(current.key),current);
    if(effect&&typeof current.node.animate==='function')current.node.animate(effect.frames,{duration:effect.duration,easing:effect.easing});
  }
}
