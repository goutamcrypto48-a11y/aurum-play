import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {createAccountStagingServer} from '../account-staging/server.mjs';
import {premieres} from '../account-staging/catalog.mjs';

test('free bonus boards on touch, keyboard, rotation, score, history and replay',async t=>{
 const server=createAccountStagingServer({publishableKey:'sb_publishable_mock_01234567890123456789'});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>server.close());
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 t.after(()=>browser.close());
 const p=await browser.newPage({hasTouch:true,viewport:{width:390,height:844}});
 const errors=[],origin='http://127.0.0.1:'+server.address().port;
 p.setDefaultTimeout(5200);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))});
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const tap=name=>p.getByRole('button',{name,exact:true}).first().tap();
 await p.goto(origin);
 await p.locator('.premieres a').first().waitFor();
 assert.equal(await p.locator('.premieres a').count(),4);
 await p.fill('#guest-search','chicken road');
 assert.equal(await p.locator('#guest-grid .guest-card').getAttribute('href'),'/arcade/#game=chicken-crossing');
 await p.locator('.premieres a').first().tap();
 await p.locator('.airspace').waitFor();
 for(const {id} of premieres)await t.test(id,async()=>{
  await p.goto(origin+'/arcade/#game='+id);
  await p.locator('.stage-'+id+' .showcase').waitFor();
  await p.locator('#mini-cover').evaluate(e=>e.decode());
  for(const [width,height] of [[320,568],[568,320],[360,640],[844,390],[1366,720],[390,844]]){
   await p.setViewportSize({width,height});
   const box=await p.locator('#controls').boundingBox();
   assert.ok(box.y+box.height<=height+1,JSON.stringify({width,height,box}));
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  if(id==='jet-rush'){
   await tap('1.5×');await tap('Take off');await p.keyboard.press('p');
   await p.locator('.showcase.frozen').waitFor();
   const label=p.locator('.air-readout strong'),held=await label.innerText();
   await p.waitForTimeout(200);assert.equal(await label.innerText(),held);
   await tap('Resume');await p.locator('.passed').waitFor();
   assert.equal(await p.locator('#stats b').nth(1).innerText(),'150');
   await tap('Next round');await tap('Take off');await tap('Land');
   await tap('Next round');await p.keyboard.press('Space');await p.keyboard.press('Space');
  }else if(id==='chicken-crossing'){
   for(let turn=1;turn<=3;turn++){
    if(turn>1)await tap('Next round');
    if(turn===3)await tap('Cruise');
    await tap('Start run');
    await p.waitForFunction(()=>{const c=document.querySelector('.lane:nth-child(2) .piece');return parseFloat(c.style.top)>15&&parseFloat(c.style.top)<39&&document.querySelector(".cross-signal").textContent==="GO"});
    await tap('Hop');
    await p.getByRole('button',{name:'Save score'}).waitFor();
    await tap('Save score');
   }
   assert.equal(await p.locator('#stats b').nth(1).innerText(),'35');
  }else if(id==='royal-three'){
   for(let turn=1;turn<=5;turn++){
    if(turn>1)await tap('Next round');
    assert.equal(await p.locator('.royal-card.back').count(),3);
    await p.locator('button.royal-card').first().tap();await tap('Swap');
    assert.equal(await p.getByRole('button',{name:'Swap'}).isDisabled(),true);
    await tap('Reveal');assert.equal(await p.locator('.royal-card.back').count(),0);
   }
  }else{
   for(let turn=1;turn<=6;turn++){
    if(turn>1)await tap('Next round');
    await tap('Start lift');
    if(turn===1){await tap('How to play');await p.keyboard.press('Escape');await tap('Resume')}
    await tap('Stop');
   }
  }
  await p.locator('#stage .result').waitFor();
  await tap('Game history');assert.equal(await p.locator('#session-log>div').count(),1);
  await tap('Play again');await p.locator('.showcase[data-phase=ready]').waitFor();
  assert.equal(await p.locator('.passed,.missed,.result').count(),0);
  if(id!=='royal-three'){
   await p.locator('#controls .primary').tap();await p.locator('#restart').tap();
   await p.locator('.showcase[data-phase=ready]').waitFor();
  }
 });
 assert.deepEqual(errors,[]);
});

// Only replace the frame clock. The real board, traffic signals, controls and
// outcome handler are used for every edge case, including the last jump.
test('storm, lost run, perfect crossing, perfect stop and stale clocks',async t=>{
 const server=createAccountStagingServer();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>server.close());
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 t.after(()=>browser.close());
 const p=await browser.newPage({reducedMotion:'reduce',viewport:{width:360,height:780}});
 const errors=[];
 p.setDefaultTimeout(4000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
  let now=1000,serial=0;const frames=new Map();
  Object.defineProperty(performance,'now',{value:()=>now});
  window.requestAnimationFrame=fn=>{frames.set(++serial,fn);return serial};
  window.cancelAnimationFrame=id=>frames.delete(id);
  window.advance=count=>{for(let n=0;n<count;n++){
   now+=1000/60;
   const tasks=[...frames.values()];frames.clear();for(const fn of tasks)fn(now);
  }};
 });
 const open=async id=>{
  await p.goto('http://127.0.0.1:'+server.address().port+'/arcade/#game='+id);
  await p.locator('.stage-'+id+' .showcase').waitFor({state:'attached'});
 };
 await open('jet-rush');
 const storm=await p.evaluate(()=>{
  const play=()=>document.querySelector('#controls .primary').click();
  play();window.advance(840);
  const phase=document.querySelector('.showcase').dataset.phase;
  play();play();window.advance(20);document.querySelector('#restart').click();window.advance(850);
  return phase;
 });
 assert.equal(storm,'miss');
 await p.locator('.showcase[data-phase=ready]').waitFor({state:'attached'});
 assert.equal(await p.locator('.air-readout strong').textContent(),'1.00×');
 await open('chicken-crossing');
 const road=await p.evaluate(()=>{
   const play=()=>document.querySelector('#controls .primary').click();
   const wait=label=>{
    for(let i=0;i<220;i++){
     if(document.querySelector('.cross-signal').textContent===label)return;
     window.advance(1);
    }
    throw Error('No '+label+' signal');
   };
   play();wait('WAIT');play();window.advance(17);
   const lost=document.querySelector('.showcase').dataset.phase;
   play();play();
   for(let i=0;i<8;i++){wait('GO');play();window.advance(17)}
   return [lost,document.querySelectorAll('.safe').length,document.querySelector('#stats b:nth-of-type(1)').textContent,document.querySelector('.cross-signal').textContent];
 });
 assert.deepEqual(road,['miss',8,'2/3','FINISH']);
 assert.equal(await p.locator('#stats b').nth(1).textContent(),'460');
 await open('lift-off');
 await p.evaluate(()=>{
  const stop=document.querySelector('#controls .primary');stop.click();
  window.advance(52);stop.click();
 });
 assert.equal(await p.locator('.showcase').getAttribute('data-phase'),'clear');
 assert.ok(Number(await p.locator('#stats b').nth(1).textContent())>=95);
 assert.deepEqual(errors,[]);
});
