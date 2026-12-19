import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {createAccountStagingServer} from '../account-staging/server.mjs';
import {catalog} from '../account-staging/catalog.mjs';
import {isMeld,handValue} from '../account-staging/arcade/club.mjs';

test('card play handles low aces, multiple soft aces and distinct melds',()=>{
 assert.equal(handValue([0,13,8]),21);
 assert.equal(handValue([0,8,9]),20);
 assert.equal(handValue([0,12]),21);
 assert.equal(isMeld([0,1,2]),true);
 assert.equal(isMeld([4,17,30]),true);
 assert.equal(isMeld([12,0,1]),false);
 assert.equal(isMeld([2,2,2]),false);
 assert.equal(isMeld([1,2,16]),false);
});
test('club games complete, record one result and restart on a phone',async t=>{
 const server=createAccountStagingServer({publishableKey:'sb_publishable_mock_01234567890123456789'});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>server.close());
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
 t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:360,height:780},hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5500);
 const base='http://127.0.0.1:'+server.address().port+'/arcade/';
 const click=name=>p.getByRole('button',{name,exact:true}).first().tap();
 await p.goto(base+'#spotlight');
 await p.locator('#cards .game-card').first().waitFor();
 assert.equal(await p.locator('#cards button.game-card').count(),14);
 assert.equal(await p.locator('#cards a.game-card').count(),6);
 assert.equal(await p.locator('#extras button').count(),4);
 for(const [id,action,count] of [['javelin','Throw',5],['hand-duel','Rock',9],['crown-flip','Star',10]]){
  await t.test(id,async()=>{
   await p.locator('#extras [data-open="'+id+'"]').tap();
   await p.locator('.club-field.'+id).waitFor();
   if(process.env.QA_CAPTURE)await p.screenshot({path:'/tmp/'+id+'-club.png'});
   if(id==='javelin'){
    await p.getByLabel('Angle',{exact:true}).fill('45');
    await p.getByLabel('Speed',{exact:true}).fill('25');
   }
   for(let i=0;i<count;i++)await click(action);
   await p.locator('#stage .result').waitFor();
   if(id==='javelin')assert.equal(await p.locator('.turns b').first().textContent(),'64m');
   assert.equal(await p.locator('.turns b').count(),5);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await click('Play again');
   await p.locator('.turns b[aria-hidden=true]').first().waitFor();
   await p.locator('#back').tap();
   await p.locator('#extras').waitFor();
   assert.deepEqual(errors,[]);
  });
 }
 await p.locator('#filters [data-filter=All]').tap();
 assert.equal(await p.locator('#cards .game-card').count(),72);
 for(const {id,number:n} of catalog.slice(60))await t.test(id,async()=>{
  await p.goto(base+'#game='+id);
  await p.locator('.game-'+n).waitFor();
  if(n===65||n===67){
   const sprite=await p.locator(n===65?'.door':'.prism').first().evaluate((node,part)=>{
    const css=getComputedStyle(node,part);
    return [css.backgroundImage,parseFloat(css.height)];
   },n===65?'::before':'::after');
   assert.match(sprite[0],/arcade-icons.webp/);
   assert.ok(sprite[1]>25);
  }
  if(process.env.QA_CAPTURE){
   await p.locator('#stage').evaluate(stage=>Promise.all(stage.getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{}))));
   await p.screenshot({path:'/tmp/'+id+'-club.png'});
  }
  if(n===61){
   await click('Auto');
   assert.equal(await p.locator('.altitude').innerText(),'100 m');
   assert.equal(await p.getByRole('button',{name:'Climb',exact:true}).isDisabled(),true);
   await click('Land');
   assert.equal(await p.locator('.turns b').first().innerText(),'100m');
   await click('Next round');
   await click('Auto');
   await p.waitForFunction(()=>document.querySelector('.ascent').dataset.step==='2');
   await p.locator('#restart').tap();
   assert.equal(await p.locator('.altitude').innerText(),'0 m');
  }
  const result=p.locator('#stage .result'), tiles=p.locator('.club-field button');
  for(let j=0;j<35&&!await result.count();j++){
   if(await p.getByRole('button',{name:'Next round',exact:true}).count()){await click('Next round');continue}
   switch(n){
    case 61:await click('Climb');await click('Land');break;
    case 62:await p.locator('.club-field button:enabled').first().tap();break;
    case 63:await click('Centre');await p.waitForFunction(turn=>document.querySelector('.result')||document.querySelector('#stats b').innerText.startsWith(turn+' /'),j+2);break;
    case 64:await click('Higher');break;
    case 65:await p.locator('.club-field button:enabled').first().tap();break;
    case 66:for(let i=0;i<5;i++)await tiles.nth(i).tap();await click('Draw stars');break;
    case 67:await click('Mint');await p.waitForFunction(turn=>document.querySelector('.result')||document.querySelector('#stats b').innerText.startsWith(turn+' /'),j+2);break;
    case 68:await click('Low');break;
    case 69:await click('Cast');break;
    case 70:await click('Spin');break;
    case 71:{
     const cards=(await tiles.allTextContents()).map(c=>'♠♥♦♣'.indexOf(c.at(-1))*13+['A','2','3','4','5','6','7','8','9','10','J','Q','K'].indexOf(c.slice(0,-1)));
     let match;
     for(let a=0;a<4;a++)for(let b=a+1;b<5;b++)for(let c=b+1;c<6;c++)if(isMeld([cards[a],cards[b],cards[c]]))match=[a,b,c];
     assert.ok(match);for(const i of match)await tiles.nth(i).tap();await click('Check meld');break;
    }
    case 72:await click('Stand');break;
   }
  }
  await result.waitFor();
  const text=await result.textContent();
  await click('Game history');assert.equal(await p.locator('#session-log>div').count(),1);
  assert.ok((await p.locator('#session-log').innerText()).includes(text));
  await click('Play again');await result.waitFor({state:'detached'});
  await click('Switch game');assert.equal(await p.locator('#game-list button').count(),6);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.locator('#game-list button').first().tap();
  await p.waitForFunction(id=>location.hash!=='#game='+id,id);
  assert.deepEqual(errors,[]);
 });
});
