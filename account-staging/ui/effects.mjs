// Effects are optional. The game clock and score never depend on animation completion.
const kit=globalThis.aurumKit;
if(kit){
 const {gsap,confetti,icon}=kit;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const quiet=()=>document.hidden||reduced.matches||document.body.classList.contains('reduced');
 const id=name=>document.getElementById(name);
 const glyphs={back:'ChevronLeft',restart:'RotateCcw','guide-button':'CircleHelp',recent:'History',related:'LayoutGrid'};
 function decorate(node,name){
  if(!node||node.querySelector('svg'))return;
  node.prepend(icon(name));
 }
 for(const [key,name] of Object.entries(glyphs))decorate(id(key),name);
 const sound=id('sound');
 function volume(){
  if(!sound)return;
  sound.querySelector('svg')?.remove();
  decorate(sound,sound.getAttribute('aria-pressed')==='true'?'Volume2':'VolumeX');
 }
 volume();
 if(sound)new MutationObserver(volume).observe(sound,{attributes:true,attributeFilter:['aria-pressed']});
 function enter(node){
  if(!node||quiet())return;
  gsap.fromTo(node,{opacity:.58,y:5},{opacity:1,y:0,duration:.21,ease:'power2.out',overwrite:'auto',clearProps:'opacity,transform'});
 }
 let burstTime=-Infinity,hitTime=-Infinity,layer,fire,release;
 function cleanup(){
  clearTimeout(release);
  fire?.reset();fire=null;
  layer?.remove();layer=null;
  burstTime=hitTime=-Infinity;
 }
 function score(node,big=false){
  if(!node?.isConnected||quiet())return;
  const now=performance.now();
  if(!big&&now-burstTime<420)return;
  burstTime=now;
  const r=node.getBoundingClientRect();
  if(r.width===0||r.bottom<0||r.top>innerHeight)return;
  if(!layer){
   layer=document.createElement('canvas');
   layer.className='particle-layer pointer-events-none';
   layer.setAttribute('aria-hidden','true');
   document.body.append(layer);
   fire=confetti.create(layer,{resize:true,useWorker:false,disableForReducedMotion:true});
  }
  clearTimeout(release);
  release=setTimeout(cleanup,1400);
  fire({particleCount:big?36:10,spread:big?85:64,startVelocity:big?28:16,gravity:.92,
   scalar:big?.87:.6,ticks:big?64:36,colors:['#ffdf87','#56f4db','#ff7290','#fff4bf'],
   origin:{x:(r.x+r.width/2)/innerWidth,y:(r.y+r.height*.55)/innerHeight}});
 }
 function impact(node){
  if(!node||quiet()||performance.now()-hitTime<180)return;
  hitTime=performance.now();
  gsap.fromTo(node,{x:-3},{x:0,duration:.18,ease:'elastic.out(1,.24)',overwrite:'auto',clearProps:'transform'});
 }
 function panel(node){
  if(!node)return;
  for(const el of node.querySelectorAll('[data-icon]'))decorate(el,el.dataset.icon);
  enter(node);
 }
 globalThis.aurumFX=Object.freeze({enter,score,impact,cleanup,panel,decorate});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanup()});
 window.addEventListener('pagehide',cleanup);
 reduced.addEventListener?.('change',cleanup);
 document.addEventListener('toggle',e=>{if(e.target.open)enter(e.target)},true);
 for(const key of ['login','signup','reset','confirm','change','factor']){
  const node=id(key);
  if(node)new MutationObserver(()=>{if(!node.hidden)enter(node)}).observe(node,{attributes:true,attributeFilter:['hidden']});
 }
}
