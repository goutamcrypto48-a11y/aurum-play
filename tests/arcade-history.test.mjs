import test from 'node:test';
import assert from 'node:assert/strict';
import {readRoundHistory,appendRoundHistory,memoryStart,memoryPick,memoryResolve,slideStart,slideMove,slideSolved,mergeLine,mergeMove,mergeOver,connectDrop,connectWinner} from '../account-staging/arcade/rules.mjs';

test('round summaries survive a serialized reload and are limited to ten per title',()=>{
 const history=new Map();
 for(let n=0;n<15;n++)appendRoundHistory(history,'memory','Round '+n,'10:00');
 appendRoundHistory(history,'chess','Checkmate','10:01');
 const reloaded=readRoundHistory(JSON.stringify([...history]),['memory','chess']);
 assert.equal(reloaded.get('memory').length,10);
 assert.equal(reloaded.get('memory')[0].text,'Round 14');
 assert.equal(reloaded.get('memory').at(-1).text,'Round 5');
 assert.deepEqual(reloaded.get('chess'),[{text:'Checkmate',at:'10:01'}]);
});
test('invalid saved data cannot create fake title records or oversized summaries',()=>{
 for(const invalid of [undefined,null,'{','null','{}','[]','x'.repeat(500001)])assert.equal(readRoundHistory(invalid,['memory']).size,0);
 const stored=[['fake-game',[{text:'x',at:'now'}]],['memory',[null,{}, {text:' ',at:'now'},{text:'x'.repeat(500),at:'y'.repeat(100)}]]];
 const actual=readRoundHistory(JSON.stringify(stored),['memory','chess']);
 assert.equal(actual.has('fake-game'),false);
 assert.equal(actual.get('memory').length,1);
 assert.equal(actual.get('memory')[0].text.length,240);
 assert.equal(actual.get('memory')[0].at.length,40);
});
test('a complete memory round counts each pair once and ignores invalid or repeated taps',()=>{
 let s=memoryStart(()=>.5);
 for(const word of new Set(s.deck)){
  const [a,b]=s.deck.flatMap((value,i)=>value===word?[i]:[]);
  s=memoryPick(s,a);assert.equal(memoryPick(s,a),s);
  s=memoryPick(s,b);assert.equal(memoryPick(s,-1),s);
  s=memoryResolve(s);assert.equal(memoryPick(s,a),s);
 }
 assert.equal(s.matched.length,12);assert.equal(new Set(s.matched).size,12);assert.equal(s.moves,6);
});
test('tile shift starts solvable and blocks diagonal and invalid moves',()=>{
 const b=slideStart(()=>.6,1);
 assert.equal(slideSolved(b),false);
 const empty=b.indexOf(0);
 assert.equal(slideMove(b,-1),b);
 const opposite=empty===0?8:0;
 assert.equal(slideMove(b,opposite),b);
 const adjacent=8;
 assert.equal(slideSolved(slideMove(b,adjacent)),true);
});
test('2048 never merges the same result twice in one move and detects a full terminal board',()=>{
 assert.deepEqual(mergeLine([2,2,4,0]),{line:[4,4,0,0],score:4});
 const board=[2,2,4,4,...Array(12).fill(0)];
 const moved=mergeMove(board,'left');
 assert.deepEqual(moved.board.slice(0,4),[4,8,0,0]);assert.equal(moved.score,12);
 assert.equal(mergeOver([2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2]),true);
});
test('four in a row recognizes a real win and locks a completed match',()=>{
 let b=Array(42).fill(0),p=1;
 for(const c of [0,1,0,1,0,1,0]){b=connectDrop(b,c,p);p=3-p;}
 assert.equal(connectWinner(b),1);assert.equal(connectDrop(b,2,2),b);
});
