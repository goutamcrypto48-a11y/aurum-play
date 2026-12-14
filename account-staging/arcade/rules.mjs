// Pure rules for the free skill arcade. No balances, network, purchases or prizes.
export const shuffled=(items,rng=Math.random)=>{const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
export const symbols=['SUN','MOON','STAR','LEAF','GEM','WAVE'];
export const memoryStart=(rng=Math.random)=>({deck:shuffled([...symbols,...symbols],rng),open:[],matched:[],moves:0});
export function memoryPick(s,i){
 if(!Number.isInteger(i)||i<0||i>=s.deck.length||s.open.length===2||s.open.includes(i)||s.matched.includes(i))return s;
 return {...s,open:[...s.open,i],moves:s.moves+(s.open.length===1?1:0)};
}
export function memoryResolve(s){
 if(s.open.length!==2)return s;
 const [a,b]=s.open;return {...s,open:[],matched:s.deck[a]===s.deck[b]?[...s.matched,a,b]:s.matched};
}
export const slideGoal=[1,2,3,4,5,6,7,8,0];
export const slideSolved=b=>b.every((v,i)=>v===slideGoal[i]);
export function slideMove(b,i){const z=b.indexOf(0);if(!Number.isInteger(i)||i<0||i>=9||Math.abs(Math.floor(i/3)-Math.floor(z/3))+Math.abs(i%3-z%3)!==1)return b;const a=[...b];[a[i],a[z]]=[a[z],a[i]];return a;}
export function slideStart(rng=Math.random,steps=26){let b=[...slideGoal],prev=-1;for(let k=0;k<steps;k++){const z=b.indexOf(0),valid=b.map((_,i)=>i).filter(i=>i!==prev&&slideMove(b,i)!==b);const i=valid[Math.floor(rng()*valid.length)];prev=z;b=slideMove(b,i);}if(slideSolved(b))b=slideMove(b,7);return b;}
export function mergeLine(line){const a=line.filter(Boolean),out=[];let score=0;for(let i=0;i<a.length;i++){if(a[i]===a[i+1]){const n=a[i]*2;out.push(n);score+=n;i++;}else out.push(a[i]);}while(out.length<4)out.push(0);return {line:out,score};}
export function mergeMove(board,dir){
 if(!['up','down','left','right'].includes(dir))return {board,score:0,changed:false};
 const a=[...board];let score=0;for(let n=0;n<4;n++){const ids=Array.from({length:4},(_,i)=>dir==='left'?n*4+i:dir==='right'?n*4+3-i:dir==='up'?i*4+n:(3-i)*4+n);const moved=mergeLine(ids.map(i=>board[i]));score+=moved.score;ids.forEach((id,i)=>a[id]=moved.line[i]);}
 return {board:a,score,changed:a.some((v,i)=>v!==board[i])};
}
export function spawnTile(b,rng=Math.random){const ids=b.map((v,i)=>v===0?i:-1).filter(i=>i>=0);if(!ids.length)return b;const a=[...b];a[ids[Math.floor(rng()*ids.length)]]=rng()<.9?2:4;return a;}
export const mergeStart=(rng=Math.random)=>spawnTile(spawnTile(Array(16).fill(0),rng),rng);
export const mergeOver=b=>!['up','down','left','right'].some(d=>mergeMove(b,d).changed);
export function connectWinner(b){for(let y=0;y<6;y++)for(let x=0;x<7;x++){const p=b[y*7+x];if(!p)continue;for(const [dx,dy] of [[1,0],[0,1],[1,1],[-1,1]]){const ex=x+3*dx,ey=y+3*dy;if(ex<0||ex>=7||ey<0||ey>=6)continue;if([1,2,3].every(k=>b[(y+k*dy)*7+x+k*dx]===p))return p;}}return 0;}
export function connectDrop(b,col,p){if(!Number.isInteger(col)||col<0||col>6||![1,2].includes(p)||connectWinner(b))return b;for(let y=5;y>=0;y--){const i=y*7+col;if(!b[i]){const a=[...b];a[i]=p;return a;}}return b;}
export const patternPick=(sequence,index,pick)=>pick!==sequence[index]?'miss':index===sequence.length-1?'complete':'next';
export const reactionHit=(phase,now,readyAt)=>phase==='waiting'?{early:true}:phase==='ready'?{ms:Math.max(0,Math.round(now-readyAt))}:null;
export const nextTarget=(last,rng=Math.random)=>{const options=Array.from({length:16},(_,i)=>i).filter(i=>i!==last);return options[Math.floor(rng()*options.length)];};
export const words=['PLANET','ROCKET','JUNGLE','OCEAN','FLOWER','GARDEN','CASTLE','ORANGE','FOREST','PUZZLE','SILVER','CLOUD','BRIDGE','CAMERA','BICYCLE','MOUNTAIN'];
export function scramble(word,rng=Math.random){let a=shuffled([...word],rng).join('');if(a===word){const i=[...word].findIndex(c=>c!==word[0]);if(i>0){const b=[...word];[b[0],b[i]]=[b[i],b[0]];a=b.join('');}}return a;}
export const correctWord=(word,guess)=>String(guess).trim().toUpperCase()===word;

 // Round history is local to the current browser tab; it has no balance or reward authority.
export function readRoundHistory(raw,ids){
  const history=new Map(),allowed=new Set(ids);
  try{
    const input=JSON.parse(typeof raw==='string'&&raw.length<=500000?raw:'[]');
    if(!Array.isArray(input))return history;
    for(const entry of input.slice(0,allowed.size)){
      if(!Array.isArray(entry)||entry.length!==2||!allowed.has(entry[0])||!Array.isArray(entry[1]))continue;
      const rows=entry[1].filter(row=>row&&typeof row.text==='string'&&row.text.trim()&&typeof row.at==='string')
        .slice(0,10).map(row=>({text:row.text.slice(0,240),at:row.at.slice(0,40)}));
      if(rows.length)history.set(entry[0],rows);
    }
  }catch{}
  return history;
}
export function appendRoundHistory(history,id,text,at){
  if(typeof text!=='string'||!text.trim()||typeof at!=='string')return;
  history.set(id,[{text:text.slice(0,240),at:at.slice(0,40)},...(history.get(id)||[])].slice(0,10));
}
