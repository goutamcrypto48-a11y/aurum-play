import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {catalog,lobbyCategory,lobbyCategories,lobbyQuery,readArcadeSound,writeArcadeSound} from '../account-staging/catalog.mjs';
import {localReveal,racerTilt,roadPhase} from '../account-staging/arcade/neo-motion.mjs';
test('Neo filters retain all 72 titles and all 65 isolated local games',()=>{
  const categories=lobbyCategories(catalog);
  for(const c of ['All','Number','Racing','Brain','Board','Memory','Puzzle','Reflex','Word','Action'])assert.ok(categories.includes(c),c);
  assert.equal(lobbyQuery(catalog).length,72);
  assert.equal(lobbyQuery(catalog,'All','',true).length,65);
  assert.deepEqual(lobbyQuery(catalog,'Memory').map(g=>g.id),['memory','pattern']);
  assert.ok(lobbyQuery(catalog,'Reflex').some(g=>g.id==='target'));
  assert.ok(lobbyQuery(catalog,'Word').some(g=>g.id==='word'));
  const ids=categories.slice(1).flatMap(c=>lobbyQuery(catalog,c).map(g=>g.id));
  assert.equal(ids.length,72);assert.equal(new Set(ids).size,72);
  assert.equal(catalog.find(g=>g.id==='memory').cat,'Brain');
});
test('Sound defaults off, persists only the local setting, and tolerates unavailable storage',()=>{
 const m=new Map(),s={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 assert.equal(readArcadeSound(s),false);assert.equal(writeArcadeSound(true,s),true);
 assert.equal(readArcadeSound(s),true);assert.equal(writeArcadeSound(false,s),false);
 assert.equal(readArcadeSound(s),false);
 const blocked={getItem(){throw Error()},setItem(){throw Error()}};
 assert.equal(readArcadeSound(blocked),false);assert.equal(writeArcadeSound(true,blocked),true);
});
test('Local presentation uses bounded effects and reduced-motion-safe tilt',()=>{
 for(const k of ['cup','dice','reel','card']){
   const m=localReveal(k,2);assert.ok(m.duration>0&&m.duration<=400);assert.ok(m.delay<=200);
   assert.ok(m.frames.at(-1).transform==='none'||['rotate(0deg)','translateY(0) rotateX(0deg)'].includes(m.frames.at(-1).transform));
 }
 assert.equal(localReveal('unknown'),null);
 assert.equal(racerTilt(100),.22);assert.equal(racerTilt(-100),-.22);assert.equal(racerTilt(3,true),0);
 assert.equal(roadPhase(44,0,40),36);assert.equal(roadPhase(-4,0,40),4);
});
test('Root defaults to the dark Neo lobby with a direct free memory link and intact auth forms',async()=>{
 const html=await readFile(new URL('../account-staging/index.html',import.meta.url),'utf8');
 assert.match(html,/class="neo-root neo-lobby-active"/);
 assert.match(html,/NEO ARCADE/);assert.match(html,/Play something <em>different/);
 assert.match(html,/href="\/arcade\/#game=memory"/);assert.match(html,/id="guest-sound"/);
 assert.match(html,/id="login" hidden/);assert.match(html,/id="reset" hidden/);
 const manifest=JSON.parse(await readFile(new URL('../account-staging/manifest.webmanifest',import.meta.url),'utf8'));
 assert.equal(manifest.theme_color,'#0c0a12');assert.equal(manifest.start_url,'/');
});
test('Spotlight lists 14 free boards and 6 solo titles without changing category counts',()=>{
 const all=lobbyQuery(catalog,'Spotlight');
 assert.equal(new Set(all.map(g=>g.id)).size,20);
 assert.equal(lobbyQuery(catalog,'Spotlight','',true).length,14);
 assert.deepEqual(lobbyQuery(catalog,'Spotlight','moto').map(g=>g.id),['motorace']);
 assert.equal(lobbyQuery(catalog,'Spotlight','moto',true).length,0);
});
