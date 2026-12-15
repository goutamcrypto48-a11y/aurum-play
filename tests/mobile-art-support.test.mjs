import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {catalog,catalogArtPath,compactNavPlan} from '../account-staging/catalog.mjs';
import {neoArtPath} from '../account-staging/arcade/neo-motion.mjs';
import {routes} from '../account-staging/routes.mjs';
import {render,sections} from '../account-staging/panel.mjs';

test('all 72 titles use distinct, present, allowlisted original WebP or SVG artwork',async()=>{
 const player=routes(false),staff=routes(true),paths=new Set();
 for(const game of catalog){
  const path=catalogArtPath(game);
  assert.equal(neoArtPath(game),path);
  assert.match(path,/^\/art\/[a-z0-9-]+\.(webp|svg)$/);
  assert.ok(!paths.has(path));paths.add(path);
  assert.equal(staff.has(path),false);
  const [file,type]=player.get(path);
  const data=await readFile(file);
  assert.ok(data.length>1024,path+' art must not be an empty placeholder');
  if(game.vector){assert.equal(type,'image/svg+xml');assert.match(data.toString('utf8'),/<svg\b/);}
  else{assert.equal(type,'image/webp');assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');}
 }
 assert.equal(paths.size,72);
});
test('compact member navigation preserves primary and secondary sections',()=>{
 const a=compactNavPlan(sections,'Wallet'),b=compactNavPlan(sections,'Settings');
 assert.deepEqual(a.primary,['Home','Games','Friends','Wallet']);
 assert.equal(a.moreActive,false);assert.equal(b.moreActive,true);
 assert.ok(a.more.includes('Settings'));assert.equal(new Set([...a.primary,...a.more]).size,sections.length);
 assert.deepEqual(compactNavPlan(['Home','Home','Wallet'],'Wallet'),{primary:['Home','Wallet'],more:[],moreActive:false});
});
test('Wallet offers ordinary content issue support without balance adjustment or payout',()=>{
 const d={settings:{},player:{coins:200,code:'demo'},store_enabled:false,store:[],tickets:[{at:'2026-12-15T00:00:00Z',message:'Missing puzzle access',reply:'<b>Checking</b>'}]};
 const html=render(d,'Wallet');
 assert.match(html,/Purchased content support/);
 assert.match(html,/<form data-act="ticket">/);
 assert.match(html,/name="message" minlength="3" maxlength="500"/);
 assert.match(html,/does not change your balance or request a cash payout/);
 assert.match(html,/Missing puzzle access/);
 assert.match(html,/&lt;b&gt;Checking&lt;\/b&gt;/);
 assert.doesNotMatch(html,/data-act="(?:topup|convert|withdraw|settle|payout|allocate|claim)"|name="(?:upi|amount|bank_account)"/);
});
test('mobile styles define five-slot navigation, larger controls, safe-area space and two-column artwork',async()=>{
 const base=new URL('../account-staging/',import.meta.url);
 const [css,arcade,app]=await Promise.all(['gold.css','arcade/style.css','account.mjs'].map(f=>readFile(new URL(f,base),'utf8')));
 assert.match(css,/#tabs\.mobile-player-nav:not\(:empty\)/);
 assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 for(const style of [css,arcade]){assert.match(style,/min-height:48px/);assert.match(style,/env\(safe-area-inset-bottom\)/);assert.match(style,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);}
 assert.match(app,/lobbyPresentation\.catalogArtPath\(g\)/);
 assert.match(app,/compactNavPlan\(items,tab\)/);
});
