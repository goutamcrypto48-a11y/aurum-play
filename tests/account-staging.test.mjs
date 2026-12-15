import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';
import {createAccountStagingServer} from '../account-staging/server.mjs';
async function withServer(options,run){const server=createAccountStagingServer(options);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));try{await run(server.address().port);}finally{await new Promise(resolve=>server.close(resolve));}}
function get(port,path='/',options={}){return new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port,path,...options},res=>{let body='';res.on('data',chunk=>body+=chunk);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));});req.on('error',reject);req.end();});}
test('account shell and strict project-scoped CSP, no credentials collected by default',()=>withServer({publishableKey:''},async port=>{const response=await get(port);assert.equal(response.status,200);assert.match(response.body,/form id="login" hidden/);assert.match(response.headers['content-security-policy'],/connect-src 'self' https:\/\/xjhikjtwxucpzewlferh\.supabase\.co/);assert.match(response.headers['content-security-policy'],/frame-ancestors 'none'/);assert.equal((await get(port,'/config.json')).status,503);for(const path of ['/account.css','/account.mjs','/profile-api.mjs','/auth-input.mjs'])assert.equal((await get(port,path)).status,200);}));
test('rejects untrusted host, mutation methods, filesystem paths',()=>withServer({},async port=>{assert.equal((await get(port,'/',{headers:{host:'evil.example'}})).status,403);assert.equal((await get(port,'/',{method:'POST'})).status,405);for(const path of ['/.env','/server.mjs','/../dist/store.js','/api/users','/config.json?x=1'])assert.equal((await get(port,path)).status,404);assert.equal((await get(port,'/',{method:'HEAD'})).body,'');}));
test('only a valid publishable key is served in explicit configuration',()=>{assert.throws(()=>createAccountStagingServer({publishableKey:'sb_secret_do_not_expose'}));return withServer({publishableKey:'sb_publishable_test_01234567890'},async port=>{const r=await get(port,'/config.json');assert.equal(r.status,200);assert.deepEqual(JSON.parse(r.body),{origin:'https://xjhikjtwxucpzewlferh.supabase.co',publishableKey:'sb_publishable_test_01234567890'});assert.equal(r.headers['cache-control'],'no-store');});});
test('customer and staff builds have distinct routes, panels and isolated assets',async()=>{
 for(const staff of [false,true])await withServer({staff},async port=>{
   const panel=await get(port,'/panel.mjs'),home=await get(port);
   assert.equal(panel.body.includes('Sandbox reviews'),staff);
   assert.equal(home.body.includes('id="signup"'),!staff);
   assert.equal((await get(port,'/classic/')).status,404);
   assert.equal((await get(port,'/assets/hero.webp')).status,staff?404:200);
   assert.equal((await get(port,'/../staff/panel.mjs')).status,404);
 });
});
test('only the player shell accepts a single constrained email callback',async()=>{
 const code=crypto.randomUUID();
 for(const staff of [false,true])await withServer({staff},async port=>{
   assert.equal((await get(port,'/?code='+code)).status,staff?404:200);
   for(const path of ['/?code=a','/?code='+code+'&next=evil','/config.json?code='+code])assert.equal((await get(port,path)).status,404);
 });
});
test('arcade landing document and code cannot open network connections',()=>withServer({},async port=>{
 for(const path of ['/arcade/','/arcade/engine.mjs']){
  const r=await get(port,path);
  assert.equal(r.status,200);assert.match(r.headers['content-security-policy'],/connect-src 'none'/);
  assert.match(r.headers['content-security-policy'],/frame-ancestors 'none'/);
  if(path==='/arcade/')assert.match(r.body,/http-equiv="Content-Security-Policy"[^>]+connect-src 'none'/);
 }
}));
