import test from 'node:test';
import assert from 'node:assert/strict';
import {projection,activity,nextCredit} from '../account-staging/progression.mjs';
import {routes} from '../account-staging/routes.mjs';
import {render} from '../account-staging/panel.mjs';

test('3% rounds daily, misses earn zero, doubles on the 24th active day, respects the cap',()=>{
 assert.deepEqual(projection(1000000,300,3,0).series,[1000000,1030000,1060900,1092727]);
 assert.equal(projection(1000000,300,24,0).twice,24);
 assert.equal(projection(1000000,300,24,1).twice,null);
 assert.equal(projection(1000000,300,90,90).total,1000000);
 assert.equal(projection(1000000,300,30,7).total,projection(1000000,300,23,0).total);
 assert.equal(nextCredit(1e12-1,300),1);
 assert.equal(projection(1e12,300,90,0).total,1e12);
 assert.equal(projection(0,300,90,0).twice,null);
 for(const pair of [[-1,0],[91,0],[4,5],[2,1.2]])assert.throws(()=>projection(500,300,...pair),RangeError);
});
test('a sign-in alone does not increase the streak and the UTC calendar shows missing dates',()=>{
 const d={reset:'2027-01-02T00:00:00Z',today:{day:'2027-01-01',rounds:0},days:[
  {day:'2026-12-31',rounds:2},{day:'2026-12-30',rounds:1},{day:'2026-12-28',rounds:1}]};
 const {streak,days}=activity(d);
 assert.equal(streak,2);assert.equal(days.length,14);
 assert.deepEqual(days.at(-4),{date:'2026-12-29',active:false,reward:0});
 d.today.rounds=1;assert.equal(activity(d).streak,3);
 d.days.shift();assert.equal(activity(d).streak,1);
});
test('forecast has no staff route, purchased balance, simulated credit or unsafe history markup',()=>{
 assert.equal(routes(true).has('/progression.mjs'),false);
 const d={settings:{task:'round',required:1,bps:300},player:{compound:10000,practice:0,earned:0,coins:333333},requests:[{status:'<img>',events:[{note:'<script>'}]}]};
 const view=()=>render(d,'Compound');
 assert.match(view(),/plan-days/);assert.match(view(),/&lt;script&gt;/);
 assert.doesNotMatch(view(),/<script>|333333|3,33,333|data-act="claim"/);
 d.settings.maintenance=true;assert.doesNotMatch(view(),/plan-days/);
});
