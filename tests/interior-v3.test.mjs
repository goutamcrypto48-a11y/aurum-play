import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {impactSpecks,ballTrail,mineCellAppearance,reefFishArt,reefSwimClass} from '../account-staging/arcade/neo-motion.mjs';
test('visual impact is deterministic, bounded, and disabled for reduced motion',()=>{
 const a=impactSpecks(20,30,0);
 assert.equal(a.length,6);assert.deepEqual(a,impactSpecks(20,30,0));
 assert.ok(impactSpecks(20,30,17).every(p=>p.alpha<a[0].alpha&&Math.hypot(p.x-20,p.y-30)<=23));
 for(const age of [-1,18,40,NaN])assert.deepEqual(impactSpecks(20,30,age),[]);
 assert.deepEqual(impactSpecks(20,30,0,true),[]);
});
test('ball trails are finite snapshots, not simulation authority',()=>{
 const positions=Array.from({length:10},(_,i)=>[i,i*2]);const copy=structuredClone(positions);
 const trail=ballTrail(positions);assert.equal(trail.length,5);assert.equal(trail[0].x,5);
 assert.ok(trail[0].alpha<trail[4].alpha);
 assert.deepEqual(positions,copy);assert.deepEqual(ballTrail(positions,true),[]);
 assert.deepEqual(ballTrail([[NaN,3],null,[3,Infinity]]),[]);
});
test('Minesweeper states distinguish flags, numbers, covered and visible hazards',()=>{
 assert.equal(mineCellAppearance(''),'mine-covered');
 assert.equal(mineCellAppearance('·'),'mine-clear');
 assert.equal(mineCellAppearance('⚑'),'mine-flag');
 assert.equal(mineCellAppearance('✹'),'mine-hit');
 for(let i=1;i<=8;i++)assert.equal(mineCellAppearance(i),'mine-number-'+i);
 assert.equal(mineCellAppearance(10),'mine-covered');
});
test('reef sprite uses original raster artwork and the existing 0–100 position classes',()=>{
 assert.match(reefFishArt,/^<span class="reef-fish-art" aria-hidden="true"><\/span>$/);
 assert.doesNotMatch(reefFishArt,/<script|href=|onload=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
 assert.equal(reefSwimClass(38,1),'swim38 reef-swimmer reef-right');
 assert.equal(reefSwimClass(62,-1),'swim62 reef-swimmer reef-left');
 assert.equal(reefSwimClass(-10,1),'swim0 reef-swimmer reef-right');
 assert.equal(reefSwimClass(100.5,-1),'swim100 reef-swimmer reef-left');
 assert.equal(reefSwimClass(NaN,1),'swim0 reef-swimmer reef-right');
});
test('interior presentation keeps the existing mine count, cast zone and local replay flow',async()=>{
 const base=new URL('../account-staging/arcade/',import.meta.url);
 const [logic,club,motion,engine]=await Promise.all(['logic.mjs','club.mjs','motion.mjs','engine.mjs'].map(f=>readFile(new URL(f,base),'utf8')));
 assert.match(logic,/open\.size === 54/);assert.match(logic,/range\(64\)/);
 assert.match(club,/const caught=x>=38&&x<=62/);assert.match(club,/if\(round===10\)done\(\)/);
 assert.match(motion,/game\.step\(\)/);assert.match(motion,/game\.draw\(\)/);
 assert.match(engine,/Play again/);
});
