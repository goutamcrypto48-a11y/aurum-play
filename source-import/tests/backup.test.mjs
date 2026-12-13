import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialState,createLocalBackup,parseLocalBackup,sanitizeState,BACKUP_FORMAT} from '../dist/store.js';

test('local backup roundtrip retains practice progress but never a signed-in preview session',()=>{
 const old={...createInitialState(),balance:8276.5,profile:{name:'Demo Tester',id:'AP100001',avatar:'orbit'},previewSession:{active:true,startedAt:'2026-12-10T00:00:00Z'},favorites:['k3'],history:[{id:'a1',game:'k3',status:'won',title:'K3',stake:10,reward:18}],rooms:[]};
 const backup=createLocalBackup(old,'2026-12-11T00:00:00Z');
 assert.equal(backup.format,BACKUP_FORMAT);
 assert.equal('previewSession' in backup.state,false);
 const restored=parseLocalBackup(JSON.stringify(backup));
 assert.equal(restored.balance,8276.5);
 assert.deepEqual(restored.favorites,['k3']);
 assert.equal(restored.history[0].status,'won');
 assert.equal(restored.previewSession.active,false);
 assert.equal(restored.profile.name,'Demo Tester');
});

test('backup import rejects arbitrary JSON, future versions, malformed and oversized files',()=>{
 assert.throws(()=>parseLocalBackup('{}'),/compatible/);
 assert.throws(()=>parseLocalBackup('{invalid'),/not a valid JSON/);
 const valid=createLocalBackup(createInitialState());
 assert.throws(()=>parseLocalBackup(JSON.stringify({...valid,schemaVersion:99})),/compatible/);
 assert.throws(()=>parseLocalBackup(JSON.stringify({...valid,state:{...valid.state,balance:-1}})),/balance/);
 assert.throws(()=>parseLocalBackup(' '.repeat(2_000_001)),/smaller than 2 MB/);
 assert.throws(()=>parseLocalBackup(JSON.stringify({...valid,state:{...valid.state,history:[{id:'x',game:'k3',status:'pending'}]}})),/unfinished round/);
});

test('backup export refuses live rounds; sanitization drops unrecognized top-level fields',()=>{
 const old={...createInitialState(),history:[{id:'a',game:'k3',status:'pending'}]};
 assert.throws(()=>createLocalBackup(old),/Finish or cancel/);
 const cleaned=sanitizeState({...createInitialState(),remoteWalletKey:'not transferable'});
 assert.equal('remoteWalletKey' in cleaned,false);
});
