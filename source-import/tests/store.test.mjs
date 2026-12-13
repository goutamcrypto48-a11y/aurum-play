import test from 'node:test';
import assert from 'node:assert/strict';
import {sanitizeState,createInitialState} from '../dist/store.js';
test('corrupt or incompatible saved state recovers to valid local demo',()=>{
 for(const raw of [null,[],{},'broken',{version:99,balance:1e20}])assert.deepEqual(sanitizeState(raw),createInitialState());
});
test('nonfinite and negative stored credit balances cannot enter game state',()=>{
 for(const balance of [-1,NaN,Infinity,'100'])assert.equal(sanitizeState({...createInitialState(),balance}).balance,10000);
 assert.equal(sanitizeState({...createInitialState(),balance:123.456}).balance,123.46);
});
test('saved identity cannot replace app identity and settings remain bounded',()=>{
 const s=sanitizeState({...createInitialState(),profile:{name:'A'.repeat(100),id:'foreign'},preferences:{language:'unsupported',sound:'yes'},favorites:[null,{},'wingo'],history:[null,'bad',{id:'test',game:'k3'}]});
 assert.equal(s.profile.name.length,32);assert.equal(s.profile.id,'AP100001');assert.equal(s.preferences.language,'en');assert.equal(s.preferences.sound,false);assert.deepEqual(s.favorites,['wingo']);assert.equal(s.history.length,1);
});
test('reward fields tolerate malformed saved shapes and attendance continues past a week',()=>{
 const s=sanitizeState({...createInitialState(),attendance:{days:9,lastClaim:'2026-12-10'},bonusLedger:{bad:true},rewardTasks:null,rewardWheel:[],practiceRebate:'bad'});
 assert.equal(s.attendance.days,9);assert.deepEqual(s.bonusLedger,[]);assert.deepEqual(s.rewardTasks,[]);assert.equal(s.rewardWheel.total,0);assert.equal(s.practiceRebate.claimed,0);
});
test('V1 progress upgrades to a guest preview without losing balance or completed history',()=>{
 const old={version:1,balance:4321.25,profile:{name:'Existing Player',avatar:'spark'},favorites:['k3'],history:[{id:'old-round',game:'k3',status:'won',reward:18}],preferences:{language:'hi',sound:true}};
 const upgraded=sanitizeState(old);
 assert.equal(upgraded.balance,4321.25);assert.equal(upgraded.profile.name,'Existing Player');assert.equal(upgraded.history[0].id,'old-round');assert.deepEqual(upgraded.favorites,['k3']);assert.equal(upgraded.previewSession.active,false);assert.deepEqual(upgraded.rooms,[]);
});
test('oversized saved room lists retain active rooms and reject malformed room records',()=>{
 const date='2026-12-10T12:00:00.000Z';
 const closed=Array.from({length:20},(_,i)=>({id:'closed-'+i,code:'AAAAB'+String.fromCharCode(65+i),name:'Old room',gameId:'wingo',status:'closed',createdAt:date,updatedAt:date}));
 const active={id:'active-1',code:'ZZZZZZ',name:'My active room',gameId:'k3',status:'active',createdAt:date,updatedAt:date};
 const state=sanitizeState({...createInitialState(),rooms:[...closed,active,{...active,id:'invalid',code:'000000'},{...active,id:'invalid-date',code:'XXXXXX',createdAt:'bad'}]});
 assert.equal(state.rooms.length,20);assert.equal(state.rooms[0].id,active.id);assert.equal(state.rooms.filter(r=>r.status==='active').length,1);assert(!state.rooms.some(r=>r.id.startsWith('invalid')));
});
