import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {catalog,catalogArtPath} from '../account-staging/catalog.mjs';
import {gamePack} from '../account-staging/arcade/engine.mjs';
import {arena} from '../account-staging/arcade/motion.mjs';

test('only 57 extended games use a lazy pack and every pack can launch',async()=>{
 for(const g of catalog){
   const pack=await gamePack(g.number);
   if(g.number<=15)assert.equal(pack,null);
   else assert.equal(typeof pack.play,'function',g.id);
 }
 assert.equal(await gamePack(73),null);
});

test('normal motion advances 10% faster without drawing duplicate frames or consuming pause time',()=>{
 for(const [reduced,clicks,steps] of [[false,0,66],[true,0,60],[false,1,45],[false,2,75],[false,3,66]]){
  const custom=new Map();
  const patch=(k,v)=>{custom.set(k,Object.getOwnPropertyDescriptor(globalThis,k));Object.defineProperty(globalThis,k,{configurable:true,value:v});};
  let run,draws=0,ticks=0;
  const g=new Proxy({createRadialGradient:()=>({addColorStop(){}})}, {get:(obj,k)=>obj[k]??(()=>{})});
  const canvas=()=>({getContext:()=>g,setAttribute(){}});
  const buttons=[];
  try{
   patch('window',{});patch('document',{createElement:canvas,getElementById:()=>({})});
   patch('requestAnimationFrame',fn=>{run=fn;return 1});
   patch('cancelAnimationFrame',()=>{run=null});
   patch('matchMedia',()=>({matches:reduced}));
   arena({stage:{},controls:{},stats(){},button:(name,fn)=>{
    const b={dataset:{},textContent:name,click:()=>fn(b)};buttons.push(b);return b;
   },on(){},signal:{},msg(){},el:canvas,intro(){},stopped:()=>false,end(){},beep(){}},'Test','',()=>({
    step:()=>ticks++,draw:()=>draws++
   }));
   const [start,speed]=buttons;
   for(let i=0;i<clicks;i++)speed.click();
   start.click();
   for(let t=0;t<=1001;t+=1)run(t);
   assert.equal(ticks,steps);
   assert.equal(draws,ticks+2);
   start.click();assert.equal(run,null);
   start.click();run(50000);assert.equal(ticks,steps);
  }finally{for(const [k,d] of custom)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
 }
});

test('all cover images can reuse a cached response and account traffic stays outside the image cache',async()=>{
 const source=await readFile(new URL('../account-staging/sw.js',import.meta.url),'utf8');
 const origin='https://example.invalid',handlers={},items=new Map();
 let requests=0,blocked=false;
 const caches={open:async()=>{if(blocked)throw Error('disabled');return {match:async req=>items.get(req.url),put:async(req,v)=>items.set(req.url,v)}}};
 const fetch=async req=>{
   requests++;
   const type=req.url.endsWith('svg')?'image/svg+xml':'image/webp';
   return {type:'basic',status:200,headers:new Headers({'content-type':type}),clone(){return this}};
 };
 runInNewContext(source,{self:{location:{origin},addEventListener:(name,fn)=>handlers[name]=fn},URL,caches,fetch});
 async function fire(path,extra={}){
  let value,task;
  handlers.fetch({request:{method:'GET',destination:'image',headers:new Headers(),url:new URL(path,origin).href,...extra},
   respondWith:v=>value=v,waitUntil:t=>task=t});
  await task;
  return value;
 }
 for(const game of catalog){
   const path=catalogArtPath(game);
   assert.ok(await fire(path));assert.ok(await fire(path));
 }
 assert.equal(requests,72);
 for(const path of ['/config.json','/account.mjs','/arcade/','/art/test.webp?x=1','https://other.invalid/art/test.webp','/art/test.html','/api/payments'])
  assert.equal(await fire(path),undefined);
 for(const opt of [{method:'POST'},{destination:'document'},{headers:new Headers({authorization:'ignored'})}])
  assert.equal(await fire('/art/test.webp',opt),undefined);
 blocked=true;assert.ok(await fire('/art/test.webp'));assert.equal(requests,73);
});
