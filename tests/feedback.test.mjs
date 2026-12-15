import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCues,cueNotes} from '../account-staging/feedback.mjs';
import {routes} from '../account-staging/routes.mjs';
import {catalog} from '../account-staging/catalog.mjs';

test('all catalog categories have bounded game cues and distinct transport notes',()=>{
  for(const {cat} of catalog){
    for(const type of ['tap','tile','start','pause','match','finish','retry','round']){
      const notes=cueNotes(type,cat);
      assert.ok(notes.length>=1&&notes.length<=3);
      for(const [hz,t,d] of notes)assert.ok(hz>=200&&hz<=1200&&t>=0&&d>0&&d+t<.4);
    }
    assert.notDeepEqual(cueNotes('pause',cat),cueNotes('start',cat));
  }
  assert.equal(routes(false).get('/feedback.mjs')[1],'text/javascript');
  assert.equal(routes(true).has('/feedback.mjs'),false);
});
test('audio stays lazy, limits repeated taps and stops outstanding voices on mute',()=>{
 let creations=0,started=0,stopped=0;
 const param={setValueAtTime(){},exponentialRampToValueAtTime(){}};
 const audio={currentTime:1,state:'running',
   createOscillator:()=>({frequency:param,connect(){},start(){started++},stop(end){if(end==null)stopped++}}),
   createGain:()=>({gain:param,connect(){}})};
 const cues=makeCues(()=>{creations++;return audio});
 assert.equal(creations,0);
 cues.play('tap');cues.play('tap');assert.equal(started,1);
 cues.play('finish');assert.equal(started,4);assert.equal(stopped,1);
 cues.silence();cues.silence();assert.equal(stopped,4);assert.equal(creations,1);
 assert.doesNotThrow(()=>makeCues(()=>{throw Error('blocked')}).play('match'));
});
