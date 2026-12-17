// Isolated component regression. All routes are local fixtures. No account or backend.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

test('daily panels and Sum Sprint work in English and Hindi across four widths',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
 try{
  const page=await browser.newPage();
  page.setDefaultTimeout(3500);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const html=`<!doctype html><html><head><meta charset="utf-8">
   <meta name="viewport" content="width=device-width,initial-scale=1">
   <link rel="stylesheet" href="/account.css"><link rel="stylesheet" href="/gold.css">
   </head><body class="neo-root"><main><div id="workspace"><div id="content"></div></div></main>
   <script type="module">
   import {render} from './panel.mjs';
   import {wireSprint,wireAllocation,resetText} from './practice.mjs';
   const d={player:{practice:245600,compound:100000,earned:6000,coins:0},settings:{bps:300,task:'round',required:1},today:{bps:300,required:1,rounds:0,task:'round'},days:[],games:[],reset:'2030-01-01T00:00:00Z',puzzle:{a:184,b:116,challenge:'fixture'},tickets:[]};
   const root=document.querySelector('#content');
   window.mount=({tab,lang,complete=false})=>{
    d.today.rounds=complete?1:0;
    root.innerHTML=render(d,tab,tab==='Games'?'sum':null,0,null,null,'easy',null,0,null,lang,Date.parse(d.reset)-32589000);
    const timer=document.querySelector('#countdown');
    if(timer)timer.textContent=resetText(d.reset,Date.parse(d.reset)-32589000,lang);
    wireSprint(root);wireAllocation(root,d);
    for(const b of root.querySelectorAll('[data-tab]'))b.onclick=()=>mount({tab:b.dataset.tab,lang,complete});
   };
   </script></body></html>`;
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url()),file=url.pathname.slice(1);
   if(url.origin!=='https://unit.test')return route.abort();
   if(!file)return route.fulfill({contentType:'text/html',body:html});
   if(!/^[a-z-]+\.(css|mjs)$/.test(file))return route.fulfill({status:204});
   await route.fulfill({contentType:file.endsWith('.css')?'text/css':'text/javascript',body:await readFile(new URL('../account-staging/'+file,import.meta.url))});
  });
  await page.goto('https://unit.test/');
  for(const width of [320,390,768,1366]){
   await page.setViewportSize({width,height:850});
   for(const lang of ['en','hi']){
    const scan=async name=>{
     assert.equal(await page.locator('.daily-card').count(),1);
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow at '+width+' '+lang);
    };
    await page.evaluate(args=>window.mount(args),{tab:'Settings',lang});
    await scan('Settings');
    await page.locator('.daily-action button').click();
    await scan('Compound');
    const slider=page.locator('#plan-missed');
    await slider.press('End');
    assert.match(await page.locator('#plan-result').innerText(),/0 \/ 30/);
    assert.equal(await page.locator('.projection-data strong').last().innerText(),'+0');
    await page.locator('#plan-days').press('Home');
    assert.equal(await slider.inputValue(),'1');
    await slider.press('Home');
    assert.equal(await page.locator('.projection-data strong').last().innerText(),'+30');
    await scan('Forecast');
    await page.locator('[data-fraction="50"]').click();
    assert.match(await page.locator('#allocation-estimate').innerText(),/1,228/);
    if(lang==='hi')assert.match(await page.locator('#allocation-estimate').innerText(),/वापस नहीं ले सकेंगे/);
    await page.evaluate(args=>window.mount(args),{tab:'Compound',lang,complete:true});
    assert.equal(await page.locator('[data-act="claim"]').count(),1);
    await page.evaluate(args=>window.mount(args),{tab:'Games',lang});
    await scan('Sum Sprint');
    for(const key of ['3','0','4','erase','0'])await page.locator('[data-sprint="'+key+'"]').click();
    assert.equal(await page.locator('#sum-entry').inputValue(),'300');
    await page.locator('[data-sprint=clear]').click();
    assert.equal(await page.locator('#sum-entry').inputValue(),'');
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
