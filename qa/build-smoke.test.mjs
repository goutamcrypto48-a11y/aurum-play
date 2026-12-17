// Serve the exact hashed output through Playwright's isolated route handler.
// Auth is intentionally offline here. See browser.test.mjs for authenticated flows.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {chromium} from '@playwright/test';

test('production output resolves versioned imports and images for both scopes',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 t.after(()=>browser.close());
 for(const scope of ['player','staff']){
  execFileSync(process.execPath,['scripts/build-hub.mjs',...scope==='staff'?['--staff']:[]],{
    env:{...process.env,AURUM_STAFF_ACCESS:'mfa-required',AURUM_STAGING_PUBLISHABLE_KEY:'sb_publishable_mock_01234567890123456789'}
  });
  const origin='https://'+scope+'.test',errors=[];
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   const path=url.pathname+(url.pathname.endsWith('/')?'index.html':'');
   const contentType={html:'text/html',css:'text/css',mjs:'text/javascript',svg:'image/svg+xml',webp:'image/webp',png:'image/png',json:'application/json',webmanifest:'application/manifest+json'}[path.split('.').pop()];
   try{
    const body=await readFile('output/'+scope+path);
    return route.fulfill({body,contentType});
   }catch{errors.push(path);return route.fulfill({status:404})}
  });
  await page.goto(origin);
  await page.waitForFunction(()=>document.querySelector('#configuration-note')?.hidden);
  if(scope==='player'){
   assert.equal(await page.locator('.guest-card').count(),72);
   await page.goto(origin+'/arcade/#game=dice-duel');
   await page.locator('.die-face').first().waitFor();
   await page.locator('#detail-cover').evaluate(img=>img.decode());
   await page.goto(origin+'/arcade/#game=chess');
   await page.locator('.matrix button').first().waitFor();
   assert.equal(await page.locator('.matrix button').count(),64);
   await page.goto(origin+'/arcade/#game=pong');
   await page.getByRole('button',{name:'Start',exact:true}).tap();
   const fps=await page.evaluate(async()=>{
    const canvas=document.querySelector('#stage canvas'),start=performance.now();
    const ctx=canvas.getContext('2d'),draw=ctx.drawImage;
    let frames=0;
    ctx.drawImage=function(...args){if(args[0] instanceof HTMLCanvasElement)frames++;return draw.apply(this,args)};
    await new Promise(r=>setTimeout(r,2000));
    ctx.drawImage=draw;
    return +(frames*1000/(performance.now()-start)).toFixed(1);
   });
   console.log('Pong, emulated phone, canvas paints per second',fps);
   assert.ok(fps>0);
   await page.goto(origin+'/guide/');
   await page.locator('#points').waitFor();
  }else{
   await page.locator('body[data-staff=true] #login').waitFor();
   assert.equal(await page.locator('#guest-lobby').count(),0);
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
});
