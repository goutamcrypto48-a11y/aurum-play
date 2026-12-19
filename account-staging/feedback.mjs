// Original, locally synthesized game cues. No asset requests or background audio.
// Each voice is [frequency, start, duration] in hertz and seconds.
const voices=Object.freeze({
 impact:[[225,0,.075],[280,.022,.05]], score:[[587,0,.054],[880,.045,.082]],
 tap:[[490,0,.054]], tile:[[392,0,.06],[587,.038,.085]],
 start:[[392,0,.06],[523,.058,.10]], pause:[[440,0,.07],[330,.055,.08]],
 match:[[659,0,.08],[988,.065,.13]], finish:[[523,0,.10],[659,.072,.11],[784,.15,.18]],
 retry:[[370,0,.09],[294,.075,.12]], round:[[440,0,.09],[554,.065,.14]]
});
export function cueNotes(name,category){
 const base=Object.hasOwn(voices,name)?voices[name]:voices.tap;
 const shift=['Board','Cards','Puzzle'].includes(category)?.84:
   ['Sports','Racing','Action'].includes(category)?1.125:1;
 return base.map(([hz,at,duration])=>[Math.round(hz*shift),at,duration]);
}
function audioBus(){
 const bus=globalThis.aurumKit?.Howler;
 if(bus?.usingWebAudio){
   bus.volume();
   if(bus.ctx)return bus.ctx;
 }
 return new (window.AudioContext||window.webkitAudioContext)();
}
export function makeCues(create=audioBus){
 let ctx,last=-Infinity;
 const active=new Set();
 function unlock(){
   try{
     if(!ctx||ctx.state==='closed')ctx=create();
     if(ctx.state==='suspended')ctx.resume().catch(()=>{});
     return ctx;
   }catch{return null}
 }
 function silence(){
   for(const o of active){try{o.stop()}catch{}}
   active.clear();last=-Infinity;
 }
 function play(name='tap',category=''){
   const audio=unlock();
   if(!audio)return;
   const t=audio.currentTime;
   if(name==='tap'&&t-last<.045)return;
   if(['finish','retry','round','pause'].includes(name))silence();
   if(active.size>5)return;
   last=t;
   try{
     for(const [hz,offset,duration] of cueNotes(name,category)){
       const start=t+offset,osc=audio.createOscillator(),env=audio.createGain();
       osc.type=name==='tap'?'triangle':'sine';
       osc.frequency.setValueAtTime(hz,start);
       env.gain.setValueAtTime(.0001,start);
       env.gain.exponentialRampToValueAtTime(.038,start+.006);
       env.gain.exponentialRampToValueAtTime(.0001,start+duration);
       const bus=globalThis.aurumKit?.Howler;
       if(name==='impact')osc.frequency.exponentialRampToValueAtTime(70,start+duration);
       osc.connect(env);env.connect(bus?.ctx===audio&&bus.masterGain?bus.masterGain:audio.destination);
       active.add(osc);
       osc.onended=()=>{active.delete(osc);osc.disconnect();env.disconnect()};
       osc.start(start);osc.stop(start+duration+.005);
     }
   }catch{silence()}
 }
 return {unlock,play,silence};
}
