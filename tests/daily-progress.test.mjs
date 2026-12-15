import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyCard,dailyStatus,resetText} from '../account-staging/daily.mjs';
import {render} from '../account-staging/panel.mjs';
import {routes} from '../account-staging/routes.mjs';

function sample(){
 return {player:{practice:5000,compound:2000,earned:0,coins:46000},settings:{bps:300,required:1,task:'round'},today:{bps:300,required:1,task:'round',rounds:0},days:[],games:[],store:[],tickets:[]};
}
test('an unfinished day never offers a claim and never counts access credits',()=>{
 const d=sample(),v=dailyStatus(d);
 assert.equal(v.stored,2000);assert.equal(v.state,'open');assert.equal(v.rate,3);
 assert.doesNotMatch(dailyCard(d,'Compound'),/claim|46000|46,000|3% cashback/i);
 d.today=null;assert.equal(dailyStatus(d).count,0);
});
test('complete, credit, and pause states use server data',()=>{
 const d=sample();d.today.rounds=3;
 assert.equal(dailyStatus(d).count,1);
 assert.match(dailyCard(d,'Compound'),/data-act="claim"/);
 d.today.paid_at='2026-01-03';d.today.reward=60;
 assert.match(dailyCard(d,'Compound'),/Credited today \+0.6/);
 assert.doesNotMatch(dailyCard(d,'Compound'),/data-act="claim"/);
 d.today.paid_at=null;d.settings.paused=true;
 assert.doesNotMatch(render(d,'Compound'),/data-act="(?:allocate|claim)"/);
 d.settings.paused=false;d.player.excluded_until='2099-01-01';
 assert.equal(dailyStatus(d).state,'paused');
});
test('no points, no claim. Skill and sign-in tasks have separate progress',()=>{
 const d=sample();d.today.rounds=1;d.player.compound=0;
 assert.equal(dailyStatus(d).state,'empty');
 assert.doesNotMatch(dailyCard(d,'Compound'),/data-act="claim"/);
 d.today.task='skill';assert.match(dailyCard(d,'Compound'),/data-game="sum"/);
 d.today.task='login';assert.equal(dailyStatus(d).count,1);
});
test('server-time rollover and malformed configuration never offer stale actions',()=>{
 const d=sample(),reset='2026-01-02T00:00:00Z',now=Date.parse(reset);
 d.today.rounds=1;d.reset=reset;
 assert.equal(resetText(reset,now-500),'00:00:01');assert.equal(resetText(reset,now-86400000),'24:00:00');
 assert.equal(dailyStatus(d,now-1).state,'ready');assert.equal(dailyStatus(d,now).state,'refresh');
 assert.doesNotMatch(dailyCard(d,'Compound','hi',now),/data-act="claim"/);
 d.today.rounds='bad';assert.equal(dailyStatus(d),null);
 d.today.rounds=1;d.today.bps=-1;assert.equal(dailyStatus(d),null);
 d.today.bps=300;d.today.task='<script>';assert.equal(dailyStatus(d),null);
});
test('profile has a bilingual shortcut, no wallet or staff copy',()=>{
 const d=sample();const settings=render(d,'Settings');
 assert.ok(settings.indexOf('daily-card')>=0&&settings.indexOf('daily-card')<settings.indexOf('Devices'));
 assert.match(dailyCard(d,'Settings','hi'),/आज का टास्क/);
 assert.doesNotMatch(render(d,'Wallet'),/daily-card/);
 assert.equal(routes(false).has('/daily.mjs'),true);
 assert.equal(routes(true).has('/daily.mjs'),false);
 assert.doesNotMatch(render({...d,needsAcceptance:true},'Home'),/daily-card/);
});
import {keypadValue,play} from '../account-staging/practice.mjs';
test('Sum Sprint keypad edits a bounded draft and never submits on number taps',()=>{
 assert.equal(keypadValue('0','2'),'2');
 assert.equal(keypadValue('123','4'),'123');
 assert.equal(keypadValue('20','erase'),'2');
 assert.equal(keypadValue('99','clear'),'');
 const h=play({games:[],puzzle:{a:82,b:15,challenge:'a"<b>'}},'sum','easy',undefined,0,'hi');
 assert.equal(h.match(/type="button" class="secondary" data-sprint=/g).length,12);
 assert.match(h,/जवाब जाँचें/);
 assert.match(h,/name="pick"/);
 assert.doesNotMatch(h,/a"<b>/);
});
test('Hindi Compound describes eligibility, permanent moves, history and pauses',()=>{
 const d=sample(),view=()=>render(d,'Compound',null,0,null,null,'easy',null,0,null,'hi');
 assert.match(view(),/वापस नहीं ले सकेंगे/);
 assert.match(view(),/इन्हें पैसे में नहीं बदल सकते/);
 assert.match(view(),/खरीदे गए कॉइन/);
 d.days=[{day:'2026-12-14',reward:60,basis:2000,bps:300,paid_at:'2026-12-14'}];
 assert.match(view(),/20 पॉइंट का 3%/);
 d.settings.paused=true;
 assert.doesNotMatch(view(),/अगले रिवॉर्ड का अनुमान|data-act="allocate"/);
});
