// Loopback only. Use real browser layout, interactions, image decoding and Web Audio.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {catalog} from '../account-staging/catalog.mjs';
import {createAccountStagingServer} from '../account-staging/server.mjs';

test('all 65 free boards fit phone, tablet and desktop, with sound and motion controls',async t=>{
 const server=createAccountStagingServer();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port+'/arcade/';
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 t.after(()=>browser.close());
 const p=await browser.newPage({reducedMotion:'reduce',hasTouch:true,viewport:{width:320,height:800}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname)});
 await p.route('**/*',r=>r.request().url().startsWith(new URL(base).origin+'/')?r.continue():r.abort());
 p.setDefaultTimeout(4500);
 await p.addInitScript(()=>{
   const start=OscillatorNode.prototype.start;
   window.notes=[];
   OscillatorNode.prototype.start=function(...args){window.notes.push(this.type);return start.apply(this,args)};
 });
 const response=await p.goto(base+'#game=memory');
 assert.match(response.headers()['content-security-policy'],/connect-src 'none'/);
 const sound=p.locator('#sound');
 await p.locator('.memory-card').first().click();
 assert.equal(await p.evaluate(()=>window.notes.length),0);
 assert.equal(await p.evaluate(()=>document.querySelector('#stage').getAnimations({subtree:true}).length),0);
 await sound.click();await p.waitForFunction(()=>window.notes.length>=2);
 assert.equal(await sound.getAttribute('aria-pressed'),'true');
 await sound.click();
 const voices=await p.evaluate(()=>window.notes.length);
 await p.locator('#restart').click();
 await p.locator('.memory-card').first().click();
 assert.equal(await p.evaluate(()=>window.notes.length),voices);
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.goto(base+'#game=snake');
 const press=name=>p.getByRole('button',{name,exact:true}).first().click();
 await press('Normal');await press('Start');await press('How to play');
 await p.getByRole('button',{name:'Resume',exact:true}).waitFor();
 await p.keyboard.press('Escape');await press('Resume');await press('Pause');
 assert.match(await p.locator('#stage canvas').getAttribute('aria-label'),/paused/);
 await p.locator('#restart').click();await p.getByRole('button',{name:'Start',exact:true}).waitFor();
 const fails=[];
 for(const width of [320,390,768,1366]){
   await p.setViewportSize({width,height:850});
   let count=0;
   for(const {id} of catalog.slice(7)){
     await p.goto(base+'#game='+id);
     await p.locator('#stage.stage-'+id+' > *').first().waitFor({state:'attached'});
     if(id==='memory'){
       const cards=p.locator('.memory-card');
       assert.equal(await cards.count(),12);
       const checkFaces=async side=>{
         const sizes=await cards.evaluateAll((buttons,side)=>buttons.map(button=>{
           const face=button.querySelector(side);
           const art=face.querySelector('.memory-art');
           return {width:button.offsetWidth,height:button.offsetHeight,faceWidth:face.offsetWidth,faceHeight:face.offsetHeight,
             symbol:art?Math.min(art.clientWidth,art.clientHeight):0};
         }),side);
         for(const item of sizes){
           assert.ok(item.width>=40&&item.height>=48&&item.faceWidth>=item.width-2&&item.faceHeight>=item.height-2,
             'Collapsed '+side+' at '+width+' '+JSON.stringify(item));
         }
         if(side==='.card-back')assert.ok(sizes.every(item=>item.symbol>=20),'Small back icon at '+width);
         else assert.ok(sizes[0].symbol>=20,'Missing revealed icon at '+width);
         console.log('memory',width,side,JSON.stringify(sizes[0]));
       };
       await checkFaces('.card-back');
       await cards.first().click();
       await p.locator('.memory-card.revealed .card-face .memory-art').first().waitFor({state:'attached'});
       await checkFaces('.card-face');
       await p.locator('#restart').click();
       assert.equal(await p.locator('.memory-card.revealed').count(),0);
     }
     const result=await p.evaluate(async()=>{
       await document.querySelector('#detail-cover').decode();
       const rect=document.querySelector('#stage').getBoundingClientRect();
       const widths=[document.documentElement.scrollWidth,innerWidth,rect.left,rect.right];
       const ok=rect.width>100&&rect.height>20&&rect.left>=-1&&rect.right<=innerWidth+1&&widths[0]<=innerWidth;
       return {ok,widths};
     });
     if(!result.ok)fails.push([width,id,result.widths]);
     count++;
   }
   console.log('checked boards',width,count,'layout issues',JSON.stringify(fails.filter(row=>row[0]===width)));
   assert.equal(count,65);
 }
 assert.deepEqual(fails,[]);assert.deepEqual(errors,[]);
});
