// Real RAF and Web Audio on loopback, without any paid service or credentials.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../account-staging/catalog.mjs';
import {chromium} from '@playwright/test';
import {createAccountStagingServer} from '../account-staging/server.mjs';

test('arcade overlays, first-party effects, input and clean replay across orientations',async t=>{
 const server=createAccountStagingServer();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 t.after(()=>browser.close());
 const p=await browser.newPage({hasTouch:true,reducedMotion:'no-preference'});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 p.on('request',r=>{if(new URL(r.url()).origin!==origin)errors.push(r.url())});
 p.setDefaultTimeout(5500);
 await p.goto(origin+'/arcade/#game=snake');
 const stage=p.locator('#stage'),state=key=>p.locator('#stage[data-transport="'+key+'"]').waitFor();
 await state('ready');
 assert.equal(await p.evaluate(async()=>{
   const faces=await document.fonts.load('16px Outfit');
   return faces.length>0&&!!window.aurumKit?.gsap?.version&&!!window.aurumFX&&!!document.querySelector('#sound svg');
 }),true);
 for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1366,640]]){
   await p.setViewportSize({width,height});
   const box=await p.locator('#controls').boundingBox();
   assert.ok(box.y+box.height<=height,'controls below viewport at '+width);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
 }
 await p.setViewportSize({width:320,height:568});
 await p.locator('#round-more').tap();
 await p.locator('#recent').tap();
 await p.locator('#session-log').waitFor();
 await p.keyboard.press('Escape');
 await p.locator('#round-tools').waitFor({state:'hidden'});
 await p.setViewportSize({width:390,height:844});
 await p.locator('#sound').tap();
 await p.waitForFunction(()=>window.aurumKit.Howler.ctx?.state==='running');
 await p.locator('#game-title').focus();
 await p.keyboard.press('Enter');await state('playing');
 await p.keyboard.press('p');await state('paused');
 assert.match(await stage.innerText(),/PAUSED/);
 await p.getByRole('button',{name:'Resume',exact:true}).tap();
 await state('playing');
 await p.locator('canvas.particle-layer').waitFor();
 await state('finished');
 await p.waitForFunction(()=>!!document.querySelector('.result')?.dataset.best);
 assert.match(await stage.locator('.result').getAttribute('data-best'),/^New best · [1-9]/);
 if(process.env.QA_CAPTURE)await p.screenshot({path:'/tmp/aurum-best.png'});
 await p.getByRole('button',{name:'Play again',exact:true}).tap();await state('ready');
 assert.equal(await p.locator('.particle-layer,.result').count(),0);
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.locator('#controls [data-transport]').tap();await state('finished');
 assert.equal(await p.locator('.particle-layer').count(),0);
 await p.goto(origin+'/arcade/#game=memory');
 await p.locator('.memory-card').first().tap();
 assert.equal(await stage.getAttribute('data-transport'),null);
 await p.goto(origin+'/arcade/#game=bowling');
 await state('ready');await p.locator('#controls [data-transport]').tap();
 await p.keyboard.press('w');await p.keyboard.press('Space');
 await state('playing');
 await p.waitForFunction(()=>/^[0-9X–]/u.test(document.querySelector('.bowling-sheet b')?.textContent||''));
 await p.locator('#restart').tap();
 await state('ready');
 assert.equal(await p.locator('.bowling-sheet').count(),1);
 assert.deepEqual(errors,[]);
});

test('all 65 free game start screens fit without document scrolling',async t=>{
 const server=createAccountStagingServer();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>server.close());
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 t.after(()=>browser.close());
 const p=await browser.newPage({hasTouch:true});
 p.setDefaultTimeout(5000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:'+server.address().port+'/arcade/#game=snake');
 await p.evaluate(()=>document.fonts.ready);
 const free=catalog.slice(7);
 assert.equal(free.length,65);
 for(const [width,height] of [[320,568],[360,640],[375,667],[390,844],[568,320],[720,540],[844,390],[768,850],[1024,768],[1366,640]]){
   await p.setViewportSize({width,height});
   for(const {id} of free){
     await p.evaluate(id=>location.hash='game='+id,id);
     await p.locator('.stage-'+id+' > *').first().waitFor({state:'attached'});
     const overflow=await p.evaluate(()=>{
       const doc=document.documentElement;
       const bottom=Math.max(...['#controls','#message','#stage'].map(q=>document.querySelector(q).getBoundingClientRect().bottom));
       return Math.max(doc.scrollWidth-innerWidth,doc.scrollHeight-innerHeight,Math.ceil(bottom)-innerHeight);
     });
     if(overflow>0)errors.push({width,height,id,overflow});
   }
 }
 assert.deepEqual(errors,[]);
});
