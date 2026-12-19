// Disposable loopback builds only. Mock Auth + PostgREST transport, real migrated PostgreSQL RPCs.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {setup,identities} from './db.mjs';
import {createAccountStagingServer} from '../account-staging/server.mjs';
import {STAGING_ORIGIN} from '../account-staging/profile-api.mjs';
let pg,browser,player,staff;
const servers=[],errors=[],sockets=new Map();
function wake(name){
 const id=identities[name].id,connection=sockets.get(id);
 if(!connection)throw new Error('Missing subscription');
 const {ws,topic}=connection;
 ws.send(JSON.stringify({topic,event:'postgres_changes',payload:{data:{record:{owner_id:id,revision:2}}}}));
}
async function serve(isStaff){
 const server=createAccountStagingServer({publishableKey:'sb_publishable_mock_01234567890123456789',staff:isStaff});
 servers.push(server);await new Promise(r=>server.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+server.address().port;
}
before(async()=>{
 pg=await setup();
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
 player=await serve(false);staff=await serve(true);
});
after(async()=>{await browser?.close();servers.forEach(s=>s.close());await pg?.db.close();});
async function click(p,t){
 const hidden=p.locator('#more-sections[hidden] button').filter({hasText:new RegExp('^'+t.replace(/[.*+?^$()|[\]\\]/g,'\\$&')+'$')});
 if(await hidden.count())await p.locator('[aria-controls=more-sections]').click();
 await p.getByRole('button',{name:t,exact:true}).first().click();
}
const visible=(p,t)=>p.getByText(t,{exact:false}).filter({visible:true}).first().waitFor({state:'visible'});
const field=(p,name,value)=>p.locator(':is(input, textarea)[name="'+name+'"]:visible').first().fill(String(value));
async function viewport(p){
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
}
async function open(name,width,isStaff=false,firstFactor=false,fixture=pg){
 const p=await browser.newPage({viewport:{width,height:850}});p.setDefaultTimeout(3500);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,120));});
 const {id}=identities[name],factor=crypto.randomUUID();
 await p.routeWebSocket(/.*/,ws=>{
   assert.equal(ws.url().includes('fixture'),false);
   ws.onMessage(raw=>{
    const {event,topic,payload,ref}=JSON.parse(raw);
    if(event==='phx_join'){
      assert.equal(payload.access_token,'fixture');
      assert.equal(payload.config.postgres_changes[0].filter,'owner_id=eq.'+id);
      sockets.set(id,{ws,topic});
      ws.send(JSON.stringify({topic,event:'system',payload:{extension:'postgres_changes',status:'ok'}}));
    }else ws.send(JSON.stringify({topic,event:'phx_reply',ref,payload:{status:'ok'}}));
   });
 });
 await p.route(STAGING_ORIGIN+'/**',async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   const body=req.postDataJSON()||{};
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'Access-Control-Allow-Origin':isStaff?staff:player}});
   try{
     if(firstFactor && path==='/auth/v1/factors')return reply({id:factor,totp:{secret:'SYNTHETIC-ONLY'}});
     if(path==='/auth/v1/token'||path.endsWith('/verify'))return reply({access_token:'fixture',expires_in:3600});
     if(path.endsWith('/challenge'))return reply({id:crypto.randomUUID()});
     if(path==='/auth/v1/user')return reply({id,email_confirmed_at:new Date().toISOString(),is_anonymous:false,factors:isStaff&&!firstFactor&&name!=='eve'?[{id:factor,status:'verified',factor_type:'totp'}]:[]});
     if(path.startsWith('/auth/v1/'))return reply({});
     if(path==='/rest/v1/practice_profiles'){
       if(req.method()==='GET')return reply(await fixture.as(name,'select * from public.practice_profiles'));
       const values=[body.user_id||id,body.display_name,body.locale,body.reduced_motion,body.sound_enabled];
       return reply(await fixture.as(name,req.method()==='POST'?
        'insert into public.practice_profiles(user_id,display_name,locale,reduced_motion,sound_enabled) values($1,$2,$3,$4,$5) returning *':
        'update public.practice_profiles set display_name=$2,locale=$3,reduced_motion=$4,sound_enabled=$5 where user_id=$1 returning *',values));
     }
     if(path.endsWith('/practice_club'))return reply((await fixture.as(name,'select public.practice_club($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/practice_cup'))return reply((await fixture.as(name,'select public.practice_cup($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/staff_store_report'))return reply((await fixture.as(name,'select public.staff_store_report($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/staff_review'))return reply((await fixture.as(name,'select public.staff_review($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/staff_access'))return reply((await fixture.as(name,'select public.staff_access($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/practice_upi'))return reply((await fixture.as(name,'select public.practice_upi($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/practice_utr_inquiry'))return reply((await fixture.as(name,'select public.practice_utr_inquiry($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/review_coin_purchase'))return reply((await fixture.as(name,'select public.review_coin_purchase($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/practice_payments'))return reply((await fixture.as(name,'select public.practice_payments($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/practice_store'))return reply((await fixture.as(name,'select public.practice_store($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/practice_room_action'))return reply(await fixture.room(name,body.p_action,body.p_room_id,body.p_invite,body.p_cell,body.p_revision));
     if(path.endsWith('/practice_staff_eligible'))return reply((await fixture.as(name,'select public.practice_staff_eligible() ok'))[0].ok);
     if(path.endsWith('/practice_center'))return reply((await fixture.as(name,'select public.practice_center($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/practice_challenge'))return reply((await fixture.as(name,'select public.practice_challenge($1,$2,$3) r',[body.act,body.k,JSON.stringify(body.p)]))[0].r);
     if(path.endsWith('/practice_activity'))return reply((await fixture.as(name,'select public.practice_activity() a'))[0].a);
     if(path.endsWith('_hub'))return reply(await fixture.hub(name,body.act,body.p,body.k,isStaff));
     throw new Error('Unrecognized fixture endpoint');
   }catch(e){console.error(e.message);errors.push(e.message);return reply({},400);}
 });
 await p.goto(isStaff?staff:player);if(!isStaff)await p.locator('[data-guest-auth=login]').click();await p.locator('#login').waitFor();await viewport(p);
 return p;
}
async function login(p,isStaff=false){
 await field(p,'email','test@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();
 if(isStaff){await field(p,'code','123456');await click(p,'Verify');await visible(p,'Export metrics');return;}
 await p.locator('form[data-act=accept] input[type=checkbox]').check();await click(p,'Continue');
 await p.locator('#welcome-skip').click();await visible(p,'Solo record');await viewport(p);
}
test('registration, confirmation and recovery forms',async t=>{
 const p=await open('eve',375);
 t.after(()=>p.close());
 const routes=[];
 p.on('request',r=>{if(r.url().startsWith(STAGING_ORIGIN))routes.push(new URL(r.url()).pathname)});
 await p.locator('[data-guest-auth=signup]').click();
 await field(p,'display_name','QA Player');
 await field(p,'email','test@example.invalid');
 await field(p,'password','signup fixture only');
 await click(p,'Get verification code');
 assert.equal(routes.includes('/auth/v1/signup'),false);
 await p.locator('#signup input[type=checkbox]').check();
 await click(p,'Get verification code');
 await field(p,'code','123456');await click(p,'Confirm code');
 await visible(p,'Account verified');
 assert.ok(routes.includes('/auth/v1/signup')&&routes.includes('/auth/v1/verify'));
 await p.locator('#exit').click();
 await p.locator('[data-guest-auth=login]').click();
 await click(p,'Forgot password?');await field(p,'email','test@example.invalid');
 await click(p,'Get reset code');await field(p,'code','123456');await click(p,'Confirm code');
 await field(p,'password','new fixture only');await field(p,'again','wrong fixture');
 await click(p,'Update password');await visible(p,'do not match');
 await field(p,'password','new fixture only');await field(p,'again','new fixture only');
 await click(p,'Update password');await visible(p,'Password updated');
 assert.deepEqual(errors,[]);
});
test('mobile customer all games, desktop staff review and two signed-in browsers',async()=>{
 const a=await open('alice',360),b=await open('bob',768),s=await open('super',1366,true);
 await login(a);await login(b);await login(s,true);
 if(process.env.QA_CAPTURE)for(const [page,label] of [[a,'phone'],[b,'tablet'],[s,'staff']])await page.screenshot({path:'/tmp/aurum-'+label+'.png'});
 const pictures=await a.locator('.gallery img').evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{
   img.loading='eager';await img.decode();return [img.naturalWidth,img.naturalHeight,getComputedStyle(img).objectFit];
 })));
 assert.deepEqual(pictures,Array.from({length:7},()=>[416,416,'contain']));
 await click(a,'More');await viewport(a);await a.keyboard.press('Escape');
 assert.equal(await a.locator('#more-sections').isVisible(),false);
 await a.locator('[data-game=k3]').click();
 await visible(a,'Choose a total from 3 to 18');
 await a.locator('.pick-grid input[value="11"]').check();
 assert.equal(await a.locator('.pick-grid input:checked').inputValue(),'11');
 if(process.env.QA_CAPTURE)await a.screenshot({path:'/tmp/k3-mobile.png'});
 await click(a,'Wallet');assert.equal(await a.locator('[data-act=topup],[data-act=convert]').count(),0);
 await click(a,'Compound');await pg.seedLegacyRequest('alice',20000);await click(a,'Refresh');await visible(a,'Practice points reserved');
 await click(s,'Requests');await click(s,'Refresh');await visible(s,'under review');
 for(const label of ['under review','approved','completed']){
   await s.locator('[data-status='+label.replace(' ','_')+']').waitFor();await field(s,'reason','Sandbox QA review');await click(s,label);
   await s.locator('[data-status='+label.replace(' ','_')+']').waitFor({state:'detached'});
 }
 await click(a,'Refresh');await visible(a,'completed');
 await click(a,'25%');await visible(a,'Game points 7,350 · Compound 2,450');
 await field(a,'amount','1000');await visible(a,'Game points 8,800 · Compound 1,000');
 if(process.env.QA_CAPTURE)await a.screenshot({path:'/tmp/compound-mobile.png',fullPage:true});
 await click(a,'Allocate');await visible(a,'Next eligible reward estimate · 30');
 await click(a,'Games');
 await a.locator('#content [data-round="wingo"]').click();
 await a.locator('#content .round-options [aria-label="Win Go · 30s"]').click();
 assert.equal(await a.locator('.arena select[name=seconds]').inputValue(),'30');
 assert.equal(await a.locator('#pace-readout').textContent(),'00:30');
 await click(a,'All games');
 for(const id of ['wingo','k3','fived','motorace','trx']){
  await a.locator('[data-game='+id+']').click();if(id==='k3')await a.locator('.pick-grid input[value="12"]').check();
  assert.equal(await a.locator('.arena-image img').evaluate(async e=>{await e.decode();return e.naturalWidth}),640);
  await click(a,'Play round');await visible(a,'Your pick');
  if(id==='k3'){await visible(a,'Your pick · 12');assert.equal(await a.locator('.die').count(),3);}await viewport(a);
 }
 if(process.env.QA_CAPTURE){
   await a.locator('.orb').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
   await a.screenshot({path:'/tmp/trx-result.png'});
 }
 await a.locator('[data-pace="60"]').click();
 await a.locator('[data-quick][data-tone="Green"]').click();
 assert.equal(await a.locator('.arena input[name=variant]').inputValue(),'color');
 assert.equal(await a.locator('.arena input[name=pick]:checked').inputValue(),'1');
 assert.equal(await a.locator('.arena select[name=seconds]').inputValue(),'60');
 await a.locator('[data-quick][data-tone="Big"]').click();
 assert.equal(await a.locator('.arena input[name=variant]').inputValue(),'size');
 assert.equal(await a.locator('.arena input[name=pick]:checked').inputValue(),'1');
 await a.locator('[data-quick="5"]').click();
 assert.equal(await a.locator('.arena input[name=variant]').inputValue(),'exact');
 assert.equal(await a.locator('.arena input[name=pick]:checked').inputValue(),'5');
 await click(a,'Random pick');
 assert.equal(await a.locator('.arena input[name=pick]:checked').count(),1);
 assert.equal(await a.locator('.latest-picks b').count(),1);
 await a.locator('[data-pace="0"]').click();
 await click(a,'Colour');await a.locator('.pick-grid input[value="2"]').check();
 await click(a,'Play round');await visible(a,'Your pick · Violet');await click(a,'My chart');await visible(a,'correct out of');await click(a,'My picks');await visible(a,'Correct answers by pick');await click(a,'Game history');await visible(a,'Violet');
 await a.locator('[data-game=fived]').click();await click(a,'Σ');await click(a,'Odd / Even');
 await click(a,'Play round');await visible(a,'Your pick · Total · Even');
 await a.locator('[data-game=sum]').click();
 await click(a,'New puzzle');await a.locator('input[name=pick]').waitFor();
 const q=(await pg.hub('alice')).puzzle;await field(a,'pick',q.a+q.b);await click(a,'Check answer');await visible(a,'Correct');
 await click(a,'Compound');await visible(a,'Credited today +30');
 await click(a,'Friends');await click(b,'Friends');
 const code=(await pg.hub('bob')).player.code;
 await field(a,'code',code);await click(a,'Send request');await visible(a,'Player · sent');
 await click(b,'Refresh');await click(b,'Accept');await visible(b,'Invite to game');
 await click(a,'Refresh');await click(a,'Invite to game');await visible(a,'waiting · You are X');
 await click(b,'Refresh');await click(b,'Join invited room');await visible(b,'Friend’s turn');
 await a.locator('[data-room=get]').first().click();await visible(a,'Your turn');
 for(const [i,cell] of [1,4,2,5,3].entries()){
  const current=i%2?b:a,other=i%2?a:b;
  await current.getByRole('button',{name:'Cell '+cell+', empty'}).click();
  await visible(current,i===4?'You won':'Friend’s turn');wake(i%2?'alice':'bob');
  await visible(other,i===4?'Your friend won':'Your turn');
 }
 await viewport(b);await viewport(s);await viewport(a);
 await click(a,'Activity');await visible(a,'Match history');await visible(a,'3 points');
 await click(a,'Request rematch');await visible(a,'waiting · You are X');
 await click(b,'Settings');await visible(b,'Current session');
 await field(b,'display_name','Sky Blue');await b.locator('#profile input[name=reduced_motion]').check();
 await click(b,'Save preferences');await visible(b,'Preferences saved.');
 assert.equal((await pg.as('bob','select display_name from public.practice_profiles'))[0].display_name,'Sky Blue');
 assert.equal((await pg.as('alice','select * from public.practice_profiles')).length,0);
 await field(b,'display_name','Blue Jay');await click(b,'Save preferences');await visible(b,'Preferences saved.');
 assert.equal((await pg.as('bob','select display_name from public.practice_profiles'))[0].display_name,'Blue Jay');
 await click(b,'Switch light / dark');assert.equal(await b.locator('body.light').count(),1);await viewport(b);
 await click(b,'Games');await b.locator('[data-game=wingo]').click();
 await click(b,'30s');await click(b,'Colour');await click(b,'Number');assert.equal(await b.locator('[name=seconds]').inputValue(),'30');await click(b,'Lock timed pick');
 await visible(b,'remaining');assert.equal(await b.locator('[data-act=timer_end] button').isDisabled(),true);
 await click(b,'Home');await click(b,'Games');await visible(b,'Cancel timed round');
 await pg.db.query("update aurum.timed_rounds set ready_at=clock_timestamp()-interval '2 seconds' where owner_id=$1",[identities.bob.id]);
 await click(b,'Compound');await click(b,'Refresh');await visible(b,'Updated.');await click(b,'Games');
 await click(b,'Reveal result');await visible(b,'Your pick · 0');await viewport(b);
 await click(a,'Challenges');await a.locator('[data-act=create] select[name=code]').selectOption(code);
 await click(a,'Create challenge');await visible(a,'Share privately');
 await click(b,'Challenges');await click(b,'Accept challenge');await field(b,'pick',5);await click(b,'Lock answer');await visible(b,'Answer locked');
 wake('alice');await visible(a,'remaining');await field(a,'pick',5);await click(a,'Lock answer');await visible(a,'Draw ·');await viewport(a);
 assert.equal(await s.locator('#tabs').getByText('Demo',{exact:true}).count(),0);
 await click(a,'Sign out');await a.locator('#guest-lobby').waitFor();
 assert.equal(await a.locator('#workspace').isVisible(),false);
 assert.equal(await a.locator('#content').textContent(),'');
 await a.locator('[data-guest-auth=login]').click();await a.locator('#login').waitFor();
 assert.deepEqual(errors,[]);
});
test('authorized grant, rejection notification, hold release and safe support rendering',async()=>{
 const e=await open('eve',390),s=await open('super',1280,true);
 await login(e);await login(s,true);
 const code=(await pg.hub('eve')).player.code;
 await click(s,'Settlements');await visible(s,'No settled purchases or reversals.');await click(s,'Latest entries');await visible(s,'Gateway reconciliation is offline.');
 await click(s,'Customers');await field(s,'search',code);await click(s,'Search');await visible(s,'Updated.');
 await click(s,'Game history');await visible(s,'Completed solo rounds');
 await visible(s,'Saved puzzle levels');await click(s,'Back to players');
 await s.locator('form[data-act=grant]').first().waitFor({state:'attached'});
 const grant=s.locator('form[data-act=grant]').filter({has:s.locator('input[value="'+code+'"]')});
 await grant.locator('..').locator('summary').click();
 await grant.locator('input[name=reason]').fill('First practice bonus');
 await grant.locator('input[name=amount]').fill('750');
 await grant.locator('button[value=grant]').click();await visible(s,'Saved.');
 assert.equal((await pg.hub('eve')).player.promo,75000);
 await s.locator('form[data-act=grant]').first().waitFor({state:'attached'});
 await click(s,'Control');await visible(s,'Seven-day solo report');
 await s.locator('[data-act=notify] input').fill(code);
 await s.locator('[data-act=notify] textarea').fill('Practice <b>hello</b>');
 await click(e,'Inbox');await visible(e,'up to date');
 await click(s,'Send notification');await visible(s,'Saved.');wake('eve');
 await visible(e,'Practice <b>hello</b>');await click(e,'Mark as read');await visible(e,'Saved.');
 await viewport(e);await viewport(s);
 await click(e,'Daily Cup');await click(e,'Start my attempt');await visible(e,'remaining');
 await viewport(e);
 if(process.env.QA_CAPTURE)await e.screenshot({path:'/tmp/cup-entry.png',fullPage:true});
 for(let i=0;i<5;i++){
   const [x,y]=(await e.locator('.sum-line span').nth(i).innerText()).match(/\d+/g).map(Number);
   await field(e,'answer'+i,x+y);
 }
 await click(e,'Submit answers');await visible(e,'Your score · 50');await visible(e,'1 player · You');
 await click(e,'Compound');await click(e,'Refresh');await visible(e,'First practice bonus');
 await pg.seedLegacyRequest('eve',33300);await click(e,'Refresh');await visible(e,'Practice points reserved');
 await click(s,'Requests');await click(s,'Refresh');
 await visible(s,'under review');await field(s,'reason','Checking hold');await click(s,'under review');
 await visible(s,'rejected');await field(s,'reason','Test hold released');await click(s,'rejected');
 await s.locator('[data-status=rejected]').waitFor({state:'detached'});
 await click(e,'Refresh');await visible(e,'Test hold released');
 const result=await pg.hub('eve');
 assert.equal(result.player.practice,1000000);assert.equal(result.player.promo,75000);
 await click(e,'Settings');await field(e,'message','<b>Support check</b>');await click(e,'Send ticket');await visible(e,'Awaiting reply');
 await click(s,'Support');await click(s,'Refresh');await visible(s,'<b>Support check</b>');
 assert.equal(await s.locator('article b').count(),0);
 await field(s,'reason','Ticket resolved');await click(s,'Reply');
 await s.locator('form[data-act=reply]').waitFor({state:'detached'});
 await click(e,'Compound');await click(e,'Refresh');await visible(e,'Test hold released');await click(e,'Settings');await visible(e,'Ticket resolved');
 await viewport(e);assert.deepEqual(errors,[]);
});
test('signup and recovery links bind to the requesting browser, strip query and reject replay',async()=>{
 const p=await open('eve',390);
 const issued=[],exchanged=[],writes=[];
 p.on('request',req=>{
   const url=new URL(req.url());
   if(url.origin!==STAGING_ORIGIN)return;
   if(['/auth/v1/signup','/auth/v1/recover'].includes(url.pathname))issued.push([url.searchParams.get('redirect_to'),req.postDataJSON()]);
   if(url.searchParams.get('grant_type')==='pkce')exchanged.push(req.postDataJSON());
   if(url.pathname==='/auth/v1/user'&&req.method()==='PUT')writes.push(req.postDataJSON());
 });
 for(const kind of ['signup','recover']){
   const signup=kind==='signup',code=crypto.randomUUID();
   await click(p,signup?'Register':'Forgot password?');
   await field(p,'email','test@example.invalid');
   if(signup){
     await field(p,'password','fixture signup only');
     await p.locator('#signup input[type=checkbox]').check();
   }
   if(signup)await field(p,'display_name','Test Player');
   await click(p,signup?'Get verification code':'Get reset code');
   await visible(p,'Enter the email code here');
   const [redirect,body]=issued.at(-1);
   assert.equal(redirect,player+'/');assert.equal(body.code_challenge_method,'s256');
   const callback=redirect+'?code='+code;
   const beforeInvalid=exchanged.length;
   await p.goto(callback+'#unexpected');await visible(p,'Invalid or expired email link');
   assert.equal(exchanged.length,beforeInvalid);
   await p.goto(callback);
   await visible(p,signup?'Email verified':'Choose a new password within');
   assert.equal(p.url(),player+'/');
   const exchange=exchanged.at(-1);
   assert.equal(exchange.auth_code,code);
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(exchange.code_verifier));
   assert.equal(Buffer.from(digest).toString('base64url'),body.code_challenge);
   assert.equal(await p.evaluate(()=>localStorage.length),0);
   if(!signup){
     await field(p,'password','new password fixture');await field(p,'again','different password');
     await click(p,'Update password');await visible(p,'do not match');assert.equal(writes.length,0);
     await field(p,'password','new password fixture');await field(p,'again','new password fixture');
     await click(p,'Update password');await visible(p,'Password updated');assert.equal(writes.length,1);
   }
   const sent=exchanged.length;
   await p.goto(callback);await visible(p,'Open the latest email link');
   assert.equal(exchanged.length,sent);assert.equal(await p.locator('#workspace').isVisible(),false);
 }
 await p.close();assert.deepEqual(errors,[]);
});
test('ordinary customer at staff login never starts TOTP enrollment',async()=>{
 const p=await open('eve',375,true);
 const factors=[];
 p.on('request',r=>{if(r.url().endsWith('/factors'))factors.push(true);});
 await field(p,'email','test@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();await visible(p,'Access unavailable');
 assert.equal(await p.locator('#workspace').isVisible(),false);assert.deepEqual(factors,[]);
 await p.close();assert.deepEqual(errors,[]);
});

test('wallet throttles tab reads, survives outages and clears private UI after expiry', async t => {
 const p=await open('alice',360);
 t.after(()=>p.close());
 await field(p,'email','test@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();
 await p.locator('#workspace').waitFor();
 if(await p.locator('form[data-act=accept]').isVisible()){
   await p.locator('form[data-act=accept] input[type=checkbox]').check();await click(p,'Continue');
   await p.locator('#welcome-skip').click();
 }
 await visible(p,'Solo record');
 const calls=[];
 let unblock, fault=0;
 const hold=new Promise(resolve=>{unblock=resolve});
 t.after(()=>unblock());
 await p.route('**/rpc/practice_store',async r=>{
   calls.push(r.request().postDataJSON());
   if(fault===0){
     await hold;
     return r.fallback();
   }
   if(fault==='offline')return r.abort('internetdisconnected');
   return r.fulfill({status:fault,json:{message:'private service details'},headers:{'Access-Control-Allow-Origin':player}});
 });
 await click(p,'Wallet');
 await p.waitForSelector('body.loading');
 unblock();
 await p.waitForSelector('main:not([inert])');
 await click(p,'Home');await click(p,'Wallet');
 assert.equal(calls.length,1);
 const control='Refresh purchased balance';
 for(const [code,msg] of [['offline','service unavailable'],[503,'could not be completed'],[429,'Too many requests'],[0,'Purchased balance refreshed.'],[401,'session expired']]){
   fault=code;
   await click(p,control);await visible(p,msg);
   assert.equal(await p.getByText('private service details').count(),0);
   if(code!==401){await visible(p,'Purchased balance');assert.equal(await p.locator('[data-act=topup],[data-act=convert]').count(),0);}
 }
 assert.equal(calls.length,6);
 assert.ok(calls.every(c=>c.act==='read'));
 await p.locator('#guest-lobby').waitFor();
 assert.equal(await p.locator('#content').textContent(),'');
 await p.locator('[data-guest-auth=login]').click();
 await p.locator('#login').waitFor();
 assert.equal(await p.locator('#content').innerText(),'');
 assert.equal(await p.evaluate(()=>localStorage.length),0);
 assert.equal(await p.locator('#workspace').isVisible(),false);
 // Only the deliberately failed HTTP responses may produce browser diagnostics.
 assert.deepEqual(errors.filter(e=>!/^Failed to load resource: .*?(401|429|503|ERR_INTERNET_DISCONNECTED)/.test(e)),[]);
 errors.length=0; // The intentional offline/expiry diagnostics have now been checked.
});

test('puzzles save to the account, resume in another browser and show audited staff aggregates',async t=>{
 const openPuzzles=async width=>{
  const p=await open('bob',width);t.after(()=>p.close());
  await field(p,'email','test@example.invalid');await field(p,'password','synthetic password');
  await p.locator('#login button[type=submit]').click();await p.locator('#workspace').waitFor();
  if(await p.locator('form[data-act=accept]').isVisible()){
   await p.locator('form[data-act=accept] input[type=checkbox]').check();await click(p,'Continue');
   await p.locator('#welcome-skip').click();
  }
  await visible(p,'Solo record');await click(p,'Puzzles');await visible(p,'Your puzzle trail');await viewport(p);
  return p;
 };
 const a=await openPuzzles(320);
 if(process.env.QA_CAPTURE)await a.screenshot({path:'/tmp/club-mobile.png'});
 const first='button[data-id=slide][data-level="1"]';
 assert.equal(await a.locator('.club-level').count(),24);
 await a.locator(first).click();await a.locator('[data-cell="6"]').click();await click(a,'Save progress');
 await visible(a,'Progress loaded.');await viewport(a);
 assert.equal(await a.evaluate(()=>localStorage.length),0);
 const b=await openPuzzles(768);await visible(b,'Resume · 1');await b.locator(first).click();
 await b.locator('[data-cell="7"]').click();await b.locator('[data-cell="8"]').click();
 await click(b,'Verify solution');await visible(b,'Solved · Best 3 moves · Rank #1');
 await click(b,'Next level');await visible(b,'Level 2 / 3');await click(b,'All puzzles');
 await visible(b,'1 of 24 medals earned');
 for(const game of ['sokoban','maze-escape','nonogram','sudoku','jigsaw','crossword','word-search']){
   for(const level of [1,2,3]){
    await a.locator('[data-tool=back]').click();
    await a.locator('button[data-id="'+game+'"][data-level="'+level+'"]').click();
    if(process.env.QA_CAPTURE&&level===3)await a.screenshot({path:'/tmp/club-'+game+'.png',fullPage:true});
    await viewport(a);
   }
 }
 await a.locator('[data-tool=back]').click();
 const sudoku='button[data-id="sudoku"][data-level="1"]';
 await a.locator(sudoku).click();await a.locator('[data-cell="0"]').click();
 await a.locator('[data-value="1"]').click();await click(a,'Save progress');await visible(a,'Progress loaded.');
 await click(b,'Home');await click(b,'Puzzles');await b.locator(sudoku).click();
 assert.equal(await b.locator('[data-cell="0"]').textContent(),'1');
 for(const [id,idx] of [['word-search',2],['jigsaw',3],['crossword',3]]){
   await click(a,'All puzzles');await a.locator('button[data-id="'+id+'"][data-level="1"]').click();
   await a.locator('[data-cell="0"]').click();
   await a.locator(id==='crossword'?'[data-value="3"]':'[data-cell="'+idx+'"]').click();
   await visible(a,'Unsaved moves');await viewport(a);
   await click(a,'Save progress');await visible(a,'Progress loaded.');
 }
 const s=await open('super',1280,true);t.after(()=>s.close());await login(s,true);
 await click(s,'Review');await visible(s,'Reports for review');await visible(s,'1 solved');
 const file=s.waitForEvent('download');await click(s,'Export puzzle report');
 assert.equal((await file).suggestedFilename(),'puzzle-progress.csv');
 await click(s,'Control');await visible(s,'Nonogram · Club');await viewport(s);
});

test('guide topics, route isolation and account break reminder controls',async t=>{
 for(const width of [320,360,768,1366]){
  const p=await browser.newPage({viewport:{width,height:820}});
  t.after(()=>p.close());
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(player+'/guide/');
  for(const topic of ['help','points','terms','privacy','breaks']){
    await p.locator('nav a[href="#'+topic+'"]').click();
    assert.equal(new URL(p.url()).hash,'#'+topic);
    await viewport(p);
  }
  assert.deepEqual(errors,[]);
  assert.equal((await p.request.get(staff+'/guide/')).status(),404);
  await p.close();
 }
 const p=await open('bob',360);t.after(()=>p.close());
 await field(p,'email','test@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();await p.locator('#workspace').waitFor();
 if(await p.locator('form[data-act=accept]').isVisible()){
   await p.locator('form[data-act=accept] input[type=checkbox]').check();await click(p,'Continue');
   await p.locator('#welcome-skip').click();
 }
 await visible(p,'Solo record');await click(p,'Settings');await click(p,'Remind me every 20 minutes');
 await click(p,'Home');await click(p,'Settings');await click(p,'Turn off break reminders');
 assert.equal(await p.locator('#remind').getAttribute('aria-pressed'),'false');
 await viewport(p);
});

test('checkout status is read-only, recovers after a bad response and keeps history independent',async t=>{
 const isolated=await setup();
 const p=await open('alice',320,false,false,isolated);
 t.after(async()=>{await p.close();await isolated.db.close()});
 await login(p);
 const reads=[],baseline=(await isolated.hub('alice')).player.coins;
 p.on('request',r=>{
  if(r.url().endsWith('/practice_upi'))reads.push(r.postDataJSON().act);
 });
 const noPayment=async()=>{
  assert.equal(await p.locator('#coin-count,#upi-open,#upi-review,[data-pack],.qr-buy,a[href^="upi:"],.upi-pay,canvas:visible').count(),0);
  assert.equal(await p.locator('#pay-refresh,#report-utr').count(),2);
  assert.equal(await p.locator('.checkout-notice').count(),1);
  await viewport(p);
 };
 await click(p,'Wallet');await click(p,'Payment transaction history');
 await visible(p,'No payment orders recorded.');
 await click(p,'Coin usage');await visible(p,'No purchased coins spent.');
 await click(p,'Orders');await visible(p,'No payment orders recorded.');
 assert.deepEqual(reads,[]);
 await click(p,'Back to wallet');await click(p,'Check UPI QR availability');
 await visible(p,'UPI coin purchases are paused.');await noPayment();
 for(const width of [360,390,768,1366]){
  await p.setViewportSize({width,height:830});await noPayment();
 }
 await p.route('**/rpc/practice_upi',r=>r.fulfill({
  json:{enabled:'true',order:null},headers:{'Access-Control-Allow-Origin':player}
 }),{times:1});
 await click(p,'Check again');await visible(p,'Couldn’t check UPI availability.');await noPayment();
 await click(p,'Check again');await visible(p,'UPI coin purchases are paused.');await noPayment();
 assert.deepEqual(reads,['read','read','read']);
 assert.equal((await isolated.hub('alice')).player.coins,baseline);
 assert.equal((await isolated.db.query('select count(*)::int n from aurum.payment_orders')).rows[0].n,0);
});
test('read-only owner order history, staff finance review, usage and safe exports',async t=>{
 const {orderFor,proof,openOrder,post,uid}=await import('./payment-fixture.mjs');
 const p=await open('alice',360);t.after(()=>p.close());
 await field(p,'email','test@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();await p.locator('#workspace').waitFor();
 if(await p.locator('form[data-act=accept]').isVisible()){
  await p.locator('form[data-act=accept] input[type=checkbox]').check();await click(p,'Continue');await p.locator('#welcome-skip').click();
 }
 await visible(p,'Solo record');
 const reads=[];
 p.on('request',r=>{if(r.url().endsWith('/practice_payments'))reads.push(r.postDataJSON().act)});
 await click(p,'Wallet');await click(p,'Payment transaction history');
 await visible(p,'No payment orders recorded.');await viewport(p);
 assert.equal(await p.locator('#coin-count,#upi-review,[data-pack]').count(),0);
 assert.deepEqual(reads,['read']);
 const code=(await pg.hub('alice')).player.code;
 const pending=async()=>{let o=orderFor(code);await openOrder(pg.db,o);return o};
 const paid=await pending(),e=proof(paid);
 await post(pg.db,e);
 const dup=await pending();await post(pg.db,{...proof(dup),utr_digest:e.utr_digest});
 const other=await pending(),purchase=proof(other);
 await post(pg.db,purchase);await post(pg.db,proof({...other,purchaseId:purchase.id},{kind:'refund',original_id:purchase.id}));
 for(const state of ['failed','rejected']){
  const order=await pending(),token=uid();
  await pg.db.query("update aurum.payment_orders set lease=$1,next_check=now()+interval '30 seconds' where id=$2",[token,order.id]);
  await pg.db.query('select aurum.payment_wait($1,$2,$3)',[order.id,token,state]);
 }
 await click(p,'Refresh history');await p.locator('.payment-line').first().waitFor();
 assert.equal(await p.locator('.payment-line').count(),5);
 assert.equal(await p.locator('[data-kind="alerts"]').count(),0);
 assert.equal(await p.locator('#pay-export').count(),0);
 await viewport(p);
 if(process.env.QA_CAPTURE)await p.screenshot({path:'/tmp/payment-mobile.png',fullPage:true});
 await p.selectOption('#order-state','refunded');
 await p.waitForFunction(()=>document.querySelectorAll('.payment-line').length===1);
 await p.locator('.payment-line summary').first().click();await visible(p,purchase.id);
 await click(p,'Back to wallet');await click(p,'Refresh purchased balance');await visible(p,'Purchased balance refreshed.');
 await click(p,'Games');await p.locator('form[data-store=start_skill] input').check();await click(p,'Start extended skill session');
 await p.locator('form[data-store=finish_skill]').waitFor();
 await click(p,'Payments');await click(p,'Coin usage');await visible(p,'Extended Sum Sprint · fixed access fee');await viewport(p);
 assert.equal((await pg.hub('alice')).player.coins,199);
 assert.ok(reads.every(r=>r==='read'));
 const s=await open('super',1280,true);t.after(()=>s.close());await login(s,true);
 await click(s,'Payments');await visible(s,'Order / ledger difference');await viewport(s);
 await click(s,'Alerts');await visible(s,'Duplicate blocked');
 if(process.env.QA_CAPTURE)await s.screenshot({path:'/tmp/payment-staff.png',fullPage:true});
 const file=s.waitForEvent('download');await click(s,'Export current page');assert.equal((await file).suggestedFilename(),'aurum-alerts.csv');
 await click(s,'Orders');await visible(s,'Compare receiver statement');
 await s.locator('.statement summary').click();
 const csv='order_id,utr,amount_inr,direction,status,at\n'+paid.id+',000111222333,200.00,CR,POSTED,'+new Date().toISOString();
 await s.locator('.statement input').setInputFiles({name:'entry.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
 await visible(s,'Order already processed');await viewport(s);
 assert.equal(await s.locator('.statement').innerText().then(t=>t.includes('000111222333')),false);
 await s.locator('summary').filter({hasText:'Hold purchased coins'}).first().click();
 await s.locator('form[data-order] input').first().fill('Payment review case');
 await click(s,'Confirm hold');await visible(s,'Under review');
 assert.equal((await pg.hub('alice')).player.coins,0);
 await s.locator('summary').filter({hasText:'Release order hold'}).first().click();
 await s.locator('form[data-order] input').first().fill('Receipt matching confirmed');
 await click(s,'Confirm release');await visible(s,'Hold purchased coins');
 assert.equal((await pg.hub('alice')).player.coins,199);
 await click(s,'Settlement ledger');await visible(s,'Linked reversal');await click(s,'Orders and duplicate alerts');await visible(s,'Reconciliation');
});

test('super-only staff directory validates role changes and persists a reason',async()=>{
 const s=await open('super',375,true);
 await login(s,true);await click(s,'Staff');await visible(s,'Team permissions');await viewport(s);
 const row=s.locator('article').filter({hasText:'support@example.invalid'});
 await row.locator('summary').click();
 await row.locator('select[name=role]').selectOption('moderator');
 await row.locator('input[name=reason]').fill('Review this support queue');
 await row.getByRole('button',{name:'Confirm role change'}).click();
 await row.getByText('Moderator',{exact:false}).waitFor();
 await click(s,'Refresh');await viewport(s);
 assert.equal(await s.locator('article').filter({hasText:'super@example.invalid'}).locator('select').count(),0);
 await s.close();
});

test('first staff enrollment challenges a provisioned identity and clears setup data',async()=>{
 const p=await open('super',320,true,true);
 const paths=[];p.on('request',r=>{if(r.url().startsWith(STAGING_ORIGIN))paths.push(new URL(r.url()).pathname)});
 await field(p,'email','staff@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();await click(p,'Show setup key');await visible(p,'SYNTHETIC-ONLY');
 assert.equal(await p.locator('#workspace').isVisible(),false);
 assert.ok(!paths.includes('/rest/v1/rpc/staff_hub'));
 assert.equal(paths.filter(x=>x.endsWith('/practice_staff_eligible')).length,1);
 await viewport(p);await field(p,'code','123456');await click(p,'Verify');await visible(p,'Export metrics');
 assert.equal(await p.locator('#setup').textContent(),'');
 assert.ok(paths.some(path=>path.endsWith('/challenge')));
 assert.ok(paths.findIndex(path=>path.endsWith('/challenge'))<paths.findIndex(path=>path.endsWith('/verify')));
 assert.ok(paths.findIndex(path=>path.endsWith('/verify'))<paths.indexOf('/rest/v1/rpc/staff_hub'));
 await p.close();
});

test('mobile UTR submission, retry, masked history and staff comparison have no balance effect',async t=>{
 const p=await open('alice',360);t.after(()=>p.close());
 await field(p,'email','test@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();await p.locator('#workspace').waitFor();
 if(await p.locator('form[data-act=accept]').isVisible()){
  await p.locator('form[data-act=accept] input[type=checkbox]').check();await click(p,'Continue');await p.locator('#welcome-skip').click();
 }
 await visible(p,'Solo record');
 const balance=(await pg.hub('alice')).player.coins;
 await click(p,'Payments');await click(p,'Report UTR');await visible(p,'My UTR reports');await viewport(p);
 const input=p.locator('input[name=utr]'),utr='000032167890';
 await input.fill('123');await click(p,'Submit UTR');assert.equal(await input.evaluate(e=>e.validity.valid),false);
 for(let i=0;i<2;i++){
   await input.fill(utr);await click(p,'Submit UTR');await visible(p,'Awaiting review');
   await p.waitForFunction(()=>!document.querySelector('main').inert);
   assert.equal(await input.inputValue(),'');
 }
 assert.equal(await p.locator('.payment-line').count(),1);
 assert(!(await p.locator('body').innerText()).includes(utr));
 await viewport(p);
 const s=await open('super',1280,true);t.after(()=>s.close());await login(s,true);
 await click(s,'Payments');await click(s,'Review UTR reports');await visible(s,'UTR •••• 7890');
 await s.locator('summary').filter({hasText:'Check receiver statement'}).first().click();
 await s.locator('input[name=utr]').fill(utr);await click(s,'Compare reference');
 await visible(s,'Reference matched');await click(p,'Refresh reports');await visible(p,'Reference matched');
 assert.equal((await pg.hub('alice')).player.coins,balance);
 await click(p,'Back to payments');await visible(p,'Report UTR');
});
test('Aurum UPI pack review, local QR, pending UTR and verified receipt across viewports',async t=>{
 const {fixtureMerchant}=await import('./upi-fixture.mjs');
 const {settings,proof,post}=await import('./payment-fixture.mjs');
 const p=await open('alice',320);t.after(()=>p.close());
 await field(p,'email','test@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();await p.locator('#workspace').waitFor();
 if(await p.locator('form[data-act=accept]').isVisible()){
  await p.locator('form[data-act=accept] input[type=checkbox]').check();await click(p,'Continue');await p.locator('#welcome-skip').click();
 }
 await visible(p,'Solo record');
 const before=(await pg.hub('alice')).player;
 await click(p,'Wallet');await click(p,'Check UPI QR availability');
 await visible(p,'UPI coin purchases are paused.');await viewport(p);
 assert.equal(await p.locator('a[href^="upi:"],canvas:visible,#upi-open,#upi-review,#coin-count').count(),0);
 await (await fixtureMerchant(pg.db))();
 await click(p,'Check again');await visible(p,'Choose a coin pack');
 const calls=[];
 p.on('request',r=>{if(r.url().endsWith('/practice_upi'))calls.push(r.postDataJSON().act)});
 await click(p,'500 coins');assert.equal(await p.locator('#coin-count').inputValue(),'500');await visible(p,'Estimated amount · ₹500');
 for(const n of ['0','199','1.5','100001','1e3']){await p.fill('#coin-count',n);await visible(p,'Enter 200 to 1,00,000 whole coins.')}
 assert.deepEqual(calls,[]);
 await click(p,'500 coins');await click(p,'Review UPI order');await click(p,'Continue to UPI');
 await p.locator('.upi-pay canvas:visible').waitFor();
 const href=await p.locator('.upi-pay a').getAttribute('href');
 const url=new URL(href),id=(await p.locator('.upi-id').textContent()).slice(6);
 assert.equal(url.searchParams.get('tr'),id.replaceAll('-',''));
 assert.equal(url.searchParams.get('am'),'500.00');assert.equal(url.searchParams.get('cu'),'INR');
 assert.equal(url.searchParams.get('pa'),'checkout@invalid');
 assert.ok(!href.includes(before.code));
 for(const width of [320,360,390,768,1280]){
  await p.setViewportSize({width,height:830});await viewport(p);
 }
 await click(p,'Payment history');await visible(p,'View existing order');
 assert.equal(await p.locator('#upi-review,#coin-count,a[href^="upi:"]').count(),0);
 await click(p,'View existing order');
 assert.equal(await p.locator('.upi-pay a').getAttribute('href'),href);
 const utr='000901234568';
 await field(p,'utr',utr);await click(p,'Submit UTR');await visible(p,'UTR received');
 assert.equal(await p.locator('.upi-pay, input[name=utr]').count(),0);
 assert.equal((await pg.hub('alice')).player.coins,before.coins);
 const o={id,coins:500,merchant:settings.merchant,player:before.code,created_at:new Date().toISOString()};
 await post(pg.db,proof(o,{utr}));
 await click(p,'Refresh status');await visible(p,'Approved');
 assert.equal((await pg.hub('alice')).player.coins,before.coins+500);
 await click(p,'Wallet');await visible(p,'Purchased balance');await click(p,'Refresh purchased balance');await visible(p,'Purchased balance refreshed.');
});
test('Direct merchant credit, review and revocation on mobile Wallet and staff Payments',async t=>{
 // Isolate this reviewer and merchant from other suites' session, rate and gate state.
 const pg=await setup();
 const {fixtureMerchant}=await import('./upi-fixture.mjs');
 await fixtureMerchant(pg.db);
 await pg.db.exec("insert into auth.mfa_factors(user_id,status) select id,'verified' from aurum.staff where role in ('super','finance')");
 await pg.db.query('update aurum.upi_merchant set direct_enabled=true');
 await pg.hub('bob','accept',{version:'practice-v1'});
 const p=await open('bob',360,false,false,pg);
 let s;t.after(async()=>{await p.close();await s?.close();await pg.db.close()});
 await field(p,'email','test@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();await visible(p,'Solo record');
 const initial=(await pg.hub('bob')).player.coins;
 await click(p,'Wallet');await click(p,'Check UPI QR availability');await click(p,'1000 coins');await click(p,'Review UPI order');
 await visible(p,'Submitting a UTR does not issue coins');await click(p,'Continue to UPI');
 await p.locator('.upi-pay canvas:visible').waitFor();await viewport(p);
 const utr='790012345677';
 await field(p,'utr',utr);await click(p,'Submit UTR');await visible(p,'UTR received. Do not pay again.');
 await click(p,'Wallet');await click(p,'Refresh purchased balance');await visible(p,'Awaiting review');await viewport(p);
 assert.equal((await pg.hub('bob')).player.coins,initial);
 s=await open('super',1024,true,false,pg);await login(s,true);
 await click(s,'Payments');await visible(s,'UTR ending 5677');
 for(const act of ['confirm','revoke']){
  const form=s.locator('form[data-direct='+act+']').first();
  await form.locator('..').locator('summary').click();
  if(act==='confirm')await form.locator('[name=utr]').fill(utr);
  await form.locator('[name=reason]').fill(act==='confirm'?'Confirmed on statement':'Disputed reference');
  await form.locator('[type=checkbox]').check();
  await form.locator('button').click();await visible(s,act==='confirm'?'Merchant confirmed receipt':'Payment reversed.');
  assert.equal((await pg.hub('bob')).player.coins,act==='confirm'?initial+1000:initial);
  assert.equal((await pg.hub('bob')).player.coins,initial+(act==='confirm'?1000:0));
 }
 await click(p,'Refresh purchased balance');await visible(p,'Instant credit is disabled');await viewport(p);
});

// Fresh roles and sessions. Only the Auth transport is simulated, all game RPCs
// and the daily ledger run against the repository migrations in disposable Postgres.
test('free release covers six solo games, server credit and two-player finish',async t=>{
 const isolated=await setup();
 const a=await open('alice',360,false,false,isolated),b=await open('bob',768,false,false,isolated);
 t.after(async()=>{await a.close();await b.close();await isolated.db.close()});
 const trace=async(p,label)=>{
   const status=(await p.locator('#status').innerText()).slice(0,100);
   console.log('release step',label,status);
 };
 await login(a);await login(b);
 await click(a,'Settings');await a.locator('.daily-action button').click();
 await a.locator('[data-daily=open]').waitFor();
 assert.equal(await a.locator('[data-act=claim]').count(),0);
 await field(a,'amount','1000');await click(a,'Allocate');
 await visible(a,'Next eligible reward estimate · 30');
 assert.equal((await isolated.hub('alice')).player.earned,0);
 await click(a,'Choose solo game');
 for(const id of ['wingo','k3','fived','motorace','trx','sum']){
   await a.locator('[data-game='+id+']').first().click();
   await a.locator('.arena-'+id).waitFor();
   if(id==='sum'){
     await click(a,'New puzzle');
     await a.locator('#sum-entry').waitFor();
     const q=(await isolated.hub('alice')).puzzle;
     for(const digit of String(q.a+q.b))await a.locator('[data-sprint="'+digit+'"]').click();
     await click(a,'Check answer');
   }else await click(a,'Play round');
   await a.locator('.arena-'+id+' .round-end').waitFor();
   await viewport(a);
   const snapshot=await isolated.hub('alice');
   assert.equal(snapshot.games[0].game,id);
   if(id==='sum')assert.equal(snapshot.games[0].won,true);
   assert.equal(snapshot.player.earned,3000);
   await trace(a,id);
 }
 await a.locator('.daily-action button').click();
 await a.locator('[data-daily=credited]').waitFor();
 assert.equal(await a.locator('[data-act=claim]').count(),0);
 await click(a,'Friends');await click(b,'Friends');
 await a.locator('#room-create').click();
 await a.locator('#room-invite').waitFor();
 const invite=(await a.locator('#room-invite').innerText()).split(' ').at(-1);
 await b.locator('#room-join [name=invite]').fill(invite);
 await b.locator('#room-join button').click();
 await visible(b,'Friend’s turn');
 for(const [i,cell] of [1,4,2,5,3].entries()){
   const current=i%2?b:a;
   await current.locator('#room-refresh').click();
   await visible(current,'Your turn');
   await current.getByRole('button',{name:'Cell '+cell+', empty'}).click();
   await visible(current,i===4?'You won':'Friend’s turn');
 }
 await b.locator('#room-refresh').click();await visible(b,'Your friend won');
 assert.equal(await b.locator('#room-board button:enabled').count(),0);
 await viewport(a);await viewport(b);assert.deepEqual(errors,[]);
});

test('rejected simulated staff factor keeps all staff and reporting screens closed',async t=>{
 const p=await open('super',390,true);
 t.after(()=>p.close());
 const restricted=[];
 p.on('request',r=>{
   const path=new URL(r.url()).pathname;
   if(path.includes('/rest/v1/rpc/')&&!path.endsWith('practice_staff_eligible'))restricted.push(path);
 });
 await p.route('**/factors/*/verify',r=>r.fulfill({status:400,json:{message:'TEST ONLY'},headers:{'Access-Control-Allow-Origin':staff}}));
 await field(p,'email','staff@example.invalid');await field(p,'password','synthetic password');
 await p.locator('#login button[type=submit]').click();
 await field(p,'code','000000');await click(p,'Verify');
 await visible(p,'Invalid or expired authenticator code');
 assert.equal(await p.locator('#workspace').isVisible(),false);
 assert.equal(await p.locator('#content').innerText(),'');
 assert.deepEqual(restricted,[]);
});

async function enterStaffCode(p,setupOnly=false){
 await field(p,'email','staff@example.invalid');
 await field(p,'password','synthetic password');
 if(setupOnly){
  await p.locator('#security-tools summary').click();
  await click(p,'Check my authenticator');
 }else await p.locator('#login input[name=password]').press('Enter');
 await field(p,'code','123456');
 await click(p,'Verify');
}

test('authorized staff can continue after setup without another password or MFA challenge',async t=>{
 const p=await open('super',360,true);
 t.after(()=>p.close());
 const calls=[];
 p.on('request',r=>{if(r.method()==='POST')calls.push(new URL(r.url()).pathname)});
 assert.equal(await p.locator('input[name=security_only]').count(),0);
 await enterStaffCode(p,true);
 await p.locator('#staff-continue').waitFor();await viewport(p);
 assert.equal(await p.locator('#workspace').isVisible(),false);
 assert.equal(await p.locator('#setup').textContent(),'');
 assert.equal(await p.locator('#factor input').inputValue(),'');
 assert.ok(!calls.includes('/rest/v1/rpc/staff_hub'));
 await click(p,'Open admin panel');await visible(p,'Export metrics');
 assert.equal(calls.filter(x=>x.endsWith('/token')).length,1);
 assert.equal(calls.filter(x=>x.endsWith('/verify')).length,1);
 assert.equal(calls.filter(x=>x.endsWith('/practice_staff_eligible')).length,2);
 assert.equal(calls.filter(x=>x.endsWith('/staff_hub')).length,1);
 assert.ok(!calls.includes('/auth/v1/logout'));
 await p.locator('#exit').click();await p.locator('#login').waitFor();
 assert.equal(await p.locator('#staff-continue').isVisible(),false);
 assert.equal(await p.locator('#security-tools').getAttribute('open'),null);
 await enterStaffCode(p);await visible(p,'Export metrics');
 assert.equal(calls.filter(x=>x.endsWith('/token')).length,2);
 assert.equal(calls.filter(x=>x.endsWith('/verify')).length,2);
 assert.equal(calls.filter(x=>x.endsWith('/logout')).length,1);
});

test('staff retries only verified reads after a temporary access or panel failure',async t=>{
 const p=await open('super',390,true);
 t.after(()=>p.close());
 let verified=0,checked=0,hubs=0;
 await p.route('**/factors/*/verify',r=>{
   verified++;
   return r.fulfill({json:{access_token:'verified-fixture',expires_in:3600},headers:{'Access-Control-Allow-Origin':staff}});
 });
 const postTokens=[];
 await p.route('**/rest/v1/rpc/*',r=>{
   if(r.request().method()!=='POST')return r.fallback();
   postTokens.push(r.request().headers().authorization);
   const path=new URL(r.request().url()).pathname;
   if(path.endsWith('/practice_staff_eligible')&&++checked===1||path.endsWith('/staff_hub')&&++hubs===1)
     return r.fulfill({status:503,json:{},headers:{'Access-Control-Allow-Origin':staff}});
   return r.fallback();
 });
 await enterStaffCode(p);
 for(const n of [1,2]){
   await p.locator('#staff-continue').waitFor();
   await p.waitForFunction(()=>!document.querySelector('main').inert);
   assert.equal(await p.locator('#workspace').isVisible(),false);
   assert.equal(await p.locator('#content').innerText(),'');
   assert.equal(checked,n);
   await click(p,'Retry access check');
 }
 await visible(p,'Export metrics');
 assert.deepEqual([verified,checked,hubs],[1,3,2]);
 assert.ok(postTokens.every(v=>v==='Bearer verified-fixture'));
});

test('staff access revoked between setup and continue cannot open the console',async t=>{
 const p=await open('super',320,true);
 t.after(()=>p.close());
 let hubs=0;
 p.on('request',r=>{if(r.url().endsWith('/staff_hub'))hubs++});
 await enterStaffCode(p,true);
 await p.locator('#staff-continue').waitFor();await viewport(p);
 await p.route('**/practice_staff_eligible',r=>r.fulfill({json:false,headers:{'Access-Control-Allow-Origin':staff}}));
 await click(p,'Open admin panel');
 await visible(p,'Access unavailable');
 assert.equal(hubs,0);
 assert.equal(await p.locator('#login').isVisible(),true);
 assert.equal(await p.locator('#workspace').isVisible(),false);
 assert.equal(await p.locator('#staff-continue').isVisible(),false);
 assert.equal(await p.locator('#content').innerText(),'');
});

test('staff hub permission denial never offers a retry or exposes records',async t=>{
 const p=await open('super',375,true);
 t.after(()=>p.close());
 await p.route('**/staff_hub',r=>r.fulfill({status:403,json:{},headers:{'Access-Control-Allow-Origin':staff}}));
 await enterStaffCode(p);await visible(p,'Access unavailable');
 assert.equal(await p.locator('#login').isVisible(),true);
 assert.equal(await p.locator('#staff-continue').isVisible(),false);
 assert.equal(await p.locator('#workspace').isVisible(),false);
 assert.equal(await p.locator('#content').innerText(),'');
});
