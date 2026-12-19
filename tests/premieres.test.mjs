import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {routes} from '../account-staging/routes.mjs';
import {premieres,searchPremieres} from '../account-staging/catalog.mjs';
import {handRank,compareHands,flightFactor,trafficY,liftHeight} from '../account-staging/arcade/premieres.mjs';

test('all four local bonuses have unique covers and stay out of staff routes',async()=>{
 const player=routes(false),staff=routes(true);
 for(const path of [...premieres.map(g=>'/art/'+g.cover+'.webp'),'/art/play-pieces.webp','/arcade/premieres.mjs','/arcade/premieres.css']){
   assert.ok(!staff.has(path));
   const file=await readFile(player.get(path)[0]);
   if(path.endsWith('webp'))assert.equal(file.toString('ascii',8,12),'WEBP');
 }
 for(const [i,name] of ['aviator','chicken road','teen patti','elevator'].entries())
   assert.deepEqual(searchPremieres(name,'All'),[premieres[i]]);
});
test('three-card ranks cover every distinct hand and ace-low runs',()=>{
 const histogram=Array(6).fill(0);
 for(let a=0;a<50;a++)for(let b=a+1;b<51;b++)for(let c=b+1;c<52;c++)histogram[handRank([a,b,c])[0]]++;
 assert.deepEqual(histogram,[16440,3744,1096,720,48,52]);
 assert.deepEqual(handRank([12,0,1]),[4,3]);
 assert.equal(compareHands([0,1,2],[12,13,27]),1);
 assert.equal(compareHands([0,1,2],[13,14,15]),0);
 assert.equal(compareHands([0,13,3],[26,39,4]),-1);
 assert.equal(compareHands([1,14,27],[10,11,12]),1);
 assert.throws(()=>handRank([0,0,3]));
});
test('flight targets and moving hazards use elapsed time',()=>{
 assert.equal(flightFactor(0),1);
 assert.ok(flightFactor(2200)>1.5);
 assert.equal(trafficY(1000,2000,0,true),50);
 assert.equal(trafficY(1250,2000,0,true)+trafficY(1250,2000,0,false),100);
 assert.equal(liftHeight(0,1),13);
 for(let i=1;i<=6;i++)assert.ok(liftHeight(Math.PI/(.0021+i*.00018),i)>=86.99);
});
