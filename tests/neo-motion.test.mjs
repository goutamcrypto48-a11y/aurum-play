import test from 'node:test';
import assert from 'node:assert/strict';
import {motionFor,neoArtPath,neoGames,captureMotion,playMotion} from '../account-staging/arcade/neo-motion.mjs';
test('neo artwork remains same-origin and covers the eight local skill games',()=>{
 assert.equal(neoGames.length,8);
 assert.equal(neoArtPath({id:'memory',cover:'memory-match'}),'/art/neo-skill.svg#memory');
 assert.equal(neoArtPath({id:'wingo',cover:'win-go'}),'/art/win-go.webp');
});
test('only changed pieces animate; moved tile returns to rest',()=>{
 assert.equal(motionFor('memory',{signature:'same'},{signature:'same'}),null);
 assert.equal(motionFor('slide',{x:20,y:30},{x:20,y:30}),null);
 const effect=motionFor('slide',{x:20,y:30},{x:50,y:90});
 assert.equal(effect.frames[0].transform,'translate(-30px,-60px)');
 assert.equal(effect.frames.at(-1).transform,'none');
 assert.equal(effect.duration,160);
});
test('disc drop, memory reveal and new merge value use bounded presentation-only effects',()=>{
 assert.ok(motionFor('connect',{signature:'p0',occupied:false},{signature:'p1',occupied:true,y:90}));
 assert.equal(motionFor('connect',{signature:'p1',occupied:true},{signature:'p1',occupied:true,y:90}),null);
 assert.ok(motionFor('memory',{signature:'closed',revealed:false},{signature:'open',revealed:true}));
 assert.ok(motionFor('merge',{signature:'2'},{signature:'4',occupied:true}));
 assert.equal(motionFor('reaction',{signature:'waiting'},{signature:'ready'}),null);
 assert.equal(motionFor('target',{signature:'off'},{signature:'on'}),null);
 assert.equal(motionFor('memory',undefined,{revealed:true}),null);
});
