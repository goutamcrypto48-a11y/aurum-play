import test from 'node:test';
import assert from 'node:assert/strict';
import { createOutcome, digitColors, evaluateSelection, validateStake, reserveRound, settleRound, cancelRound, recoverInterruptedRounds, selectionLabel, formatTime } from '../dist/game-rules.js';

const state = () => ({ balance:1000, history:[], profile:{name:'Tester'}, preferences:{sound:false} });
const round = (overrides={}) => ({id:'round-a',game:'wingo',title:'Win Go',stake:10,at:'2026-12-10T12:00:00.000Z',selection:{kind:'number',value:5},...overrides});

test('Win Go has explicit overlapping violet digits and complete parity ranges',()=>{
  assert.deepEqual(digitColors(0),['red','violet']);
  assert.deepEqual(digitColors(5),['green','violet']);
  for(let number=0;number<10;number++){
    const outcome=createOutcome('wingo',()=>number/10+.001);
    assert.equal(outcome.number,number);
    assert.equal(evaluateSelection('wingo',{kind:'number',value:number},outcome).won,true);
    assert.equal(evaluateSelection('wingo',{kind:'size',value:number>=5?'big':'small'},outcome).won,true);
    assert.equal(evaluateSelection('wingo',{kind:'color',value:number%2?'green':'red'},outcome).won,true);
  }
});

test('K3 produces three dice in range, exact sum and boundary-sensitive categories',()=>{
  for(const random of [0,.12,.5,.999999]){
    const result=createOutcome('k3',()=>random);
    assert.equal(result.dice.length,3);
    assert(result.dice.every(face=>face>=1&&face<=6));
    assert.equal(result.sum,result.dice.reduce((n,d)=>n+d,0));
    assert.equal(evaluateSelection('k3',{kind:'sum',value:result.sum},result).won,true);
  }
  assert.equal(evaluateSelection('k3',{kind:'size',value:'small'},{sum:10}).won,true);
  assert.equal(evaluateSelection('k3',{kind:'size',value:'big'},{sum:11}).won,true);
  assert.equal(evaluateSelection('k3',{kind:'parity',value:'even'},{sum:18}).won,true);
  assert.equal(evaluateSelection('k3',{kind:'sum',value:19},{sum:19}).multiplier,0);
});

test('5D selections bind to the chosen position, with a separate total threshold',()=>{
  const outcome={digits:[1,3,5,7,9],sum:25};
  assert.equal(evaluateSelection('fived',{kind:'number',value:7,position:3},outcome).won,true);
  assert.equal(evaluateSelection('fived',{kind:'number',value:7,position:0},outcome).won,false);
  assert.equal(evaluateSelection('fived',{kind:'size',value:'big',position:'sum'},outcome).won,true);
  assert.equal(evaluateSelection('fived',{kind:'size',value:'small',position:'sum'},{digits:[4,4,4,5,5],sum:22}).won,true);
  assert.equal(evaluateSelection('fived',{kind:'number',value:25,position:'sum'},outcome).multiplier,0);
  assert.equal(evaluateSelection('fived',{kind:'number',value:1,position:6},outcome).multiplier,0);
});

test('TRX demo labels its hash local and binds the final digit to the result',()=>{
  const result=createOutcome('trx',()=>.73);
  assert.match(result.hash,/^local:[0-9a-f]{31}[0-9]$/);
  assert.equal(Number(result.hash.at(-1)),result.number);
  assert.equal(result.number,7);
});

test('MotoRace produces a permutation, winner and correct rider evaluation',()=>{
  for(const random of [0,.2,.5,.9999]){
    const result=createOutcome('motorace',()=>random);
    assert.deepEqual([...result.ranking].sort(),[1,2,3,4,5]);
    assert.equal(result.winner,result.ranking[0]);
    assert.deepEqual(evaluateSelection('motorace',{kind:'rider',value:result.winner},result),{won:true,multiplier:4});
  }
});

test('Stake validation rejects blanks, invalid numbers, bad precision and overspending',()=>{
  for(const value of ['', ' ', undefined, null, NaN, Infinity, -1, 0, .25, 1.234, 'hello', 10001])assert.equal(validateStake(value,20000).ok,false,`${value} should reject`);
  assert.equal(validateStake(101,100).ok,false);
  assert.equal(validateStake(10,NaN).ok,false);
  assert.deepEqual(validateStake('10.25',100),{ok:true,stake:10.25});
  assert.deepEqual(validateStake(10000,10000),{ok:true,stake:10000});
});

test('Reservation is immutable, debits once and cannot make balance negative',()=>{
  const original=state();
  const reserved=reserveRound(original,round());
  assert.equal(original.balance,1000);
  assert.equal(original.history.length,0);
  assert.equal(reserved.balance,990);
  assert.equal(reserved.history[0].status,'pending');
  assert.equal(reserveRound(reserved,round()),reserved);
  assert.throws(()=>reserveRound(state(),round({stake:1001})),/too low/);
});

test('Winning settlement credits total return once; repeated or cancelled settlement is inert',()=>{
  const reserved=reserveRound(state(),round());
  const settled=settleRound(reserved,'round-a',createOutcome('wingo',()=>.5));
  assert.equal(settled.balance,1080);
  assert.equal(settled.history[0].status,'won');
  assert.equal(settled.history[0].reward,90);
  assert.equal(settleRound(settled,'round-a',createOutcome('wingo',()=>.5)),settled);
  assert.equal(cancelRound(settled,'round-a'),settled);
  assert.equal(settleRound(settled,'missing',createOutcome('wingo',()=>0)),settled);
});

test('Losing settlement preserves original debit without a second charge',()=>{
  const reserved=reserveRound(state(),round());
  const settled=settleRound(reserved,'round-a',createOutcome('wingo',()=>.1));
  assert.equal(settled.balance,990);
  assert.equal(settled.history[0].status,'lost');
  assert.equal(settled.history[0].reward,0);
});

test('Cancellation refunds the exact reserved amount once and cannot settle afterwards',()=>{
  const reserved=reserveRound(state(),round({stake:12.34}));
  const cancelled=cancelRound(reserved,'round-a');
  assert.equal(cancelled.balance,1000);
  assert.equal(cancelled.history[0].status,'cancelled');
  assert.equal(cancelled.history[0].reward,12.34);
  assert.equal(cancelRound(cancelled,'round-a'),cancelled);
  assert.equal(settleRound(cancelled,'round-a',createOutcome('wingo',()=>.5)),cancelled);
});

test('Display helpers avoid negative countdowns and preserve position semantics',()=>{
  assert.equal(formatTime(-1),'00:00');
  assert.equal(formatTime(61),'01:01');
  assert.equal(formatTime(.1),'00:01');
  assert.equal(selectionLabel({kind:'number',value:3,position:1}),'B · 3');
  assert.equal(selectionLabel({kind:'size',value:'big',position:'sum'}),'Sum · Big');
});

test('Fresh startup recovers interrupted debits once without changing completed rounds',()=>{
  const first=reserveRound(state(),round({stake:12.34}));
  const pending=reserveRound(first,round({id:'round-b',game:'k3',stake:30,selection:{kind:'size',value:'big'}}));
  const finished=settleRound(pending,'round-b',createOutcome('k3',()=>.999));
  const recovered=recoverInterruptedRounds(finished);
  assert.equal(recovered.balance,1024);
  assert.equal(recovered.history.find(entry=>entry.id==='round-a').status,'cancelled');
  assert.equal(recovered.history.find(entry=>entry.id==='round-a').reward,12.34);
  assert.equal(recovered.history.find(entry=>entry.id==='round-b').status,'won');
  assert.equal(recoverInterruptedRounds(recovered),recovered);
});

test('Startup recovery cannot refund duplicate IDs twice or invalid persisted amounts',()=>{
  const corrupted={...state(),balance:980,history:[{...round(),status:'pending',stake:20},{...round(),status:'pending',stake:20},{...round({id:'bad'}),status:'pending',stake:'99999'}]};
  const recovered=recoverInterruptedRounds(corrupted);
  assert.equal(recovered.balance,1000);
  assert(recovered.history.every(entry=>entry.status==='cancelled'));
  assert.equal(recovered.history[2].reward,0);
});

test('A live round reservation in another tab survives recovery until its deadline',()=>{
  const start=1765368000000;
  const reserved=reserveRound(state(),round({start,seconds:60}));
  assert.equal(reserved.history[0].recoveryAfter,start+75000);
  assert.equal(recoverInterruptedRounds(reserved,start+59000),reserved);
  assert.equal(recoverInterruptedRounds(reserved,start+74999),reserved);
  assert.equal(reserved.balance,990);
  assert.equal(reserved.history[0].status,'pending');
  const recovered=recoverInterruptedRounds(reserved,start+75000);
  assert.equal(recovered.balance,1000);
  assert.equal(recovered.history[0].status,'cancelled');
  assert.equal(recoverInterruptedRounds(recovered,start+85000),recovered);
});

test('Recovery only cancels expired reservations while leaving concurrent future rounds intact',()=>{
  const start=1765368000000;
  const short=reserveRound(state(),round({start,seconds:6}));
  const both=reserveRound(short,round({id:'long',start,seconds:600,stake:20}));
  const recovered=recoverInterruptedRounds(both,start+22000);
  assert.equal(recovered.balance,980);
  assert.equal(recovered.history.find(entry=>entry.id==='round-a').status,'cancelled');
  assert.equal(recovered.history.find(entry=>entry.id==='long').status,'pending');
  assert.equal(recoverInterruptedRounds(recovered,start+30000),recovered);
});
