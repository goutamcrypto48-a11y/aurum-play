import test from 'node:test';
import assert from 'node:assert/strict';
import {allocationPreview,hundredths,rewardPreview,play} from '../account-staging/practice.mjs';
import {render} from '../account-staging/panel.mjs';
test('practice estimates match server half-up rounding each day',()=>{
  let balance=hundredths('10000');
  for(const expected of [1030000,1060900,1092727]){
    balance+=rewardPreview(balance,300);
    assert.equal(balance,expected);
  }
  assert.equal(rewardPreview(150,300),5);
  assert.equal(rewardPreview(1000000000000,1000),100000000000);
});
test('only available practice points may be allocated',()=>{
 const a={practice:110050,promo:90000000,sandbox:500000,compound:150};
 const rules={bps:300};
 assert.deepEqual(allocationPreview(a,rules,'1000.50'),{amount:100050,remaining:10000,total:100200,bonus:3006});
 for(const input of ['1e4','1.001','1100.51','0.99','',null,NaN,'-10'])assert.throws(()=>allocationPreview(a,rules,input));
 assert.throws(()=>allocationPreview({...a,compound:1e12},rules,'1'));
});
test('round result only reflects supplied game record and escapes unexpected text',()=>{
 const result={game:'wingo',pick:3,outcome:'<img src=x onerror=alert(1)>',at:new Date(0).toISOString(),won:false};
 assert.doesNotMatch(play({games:[result]},'trx'),/Your pick/);
 assert.doesNotMatch(play({games:[result]},'wingo'),/<img src=x/);
 assert.match(play({games:[result]},'wingo'),/Try again/);
});
test('fresh accounts render zero statistics and never offer legacy review or allocation controls',()=>{
 const d={settings:{},player:{coins:0,practice:100000,compound:10000},requests:[{id:'a',amount:500,status:'under_review',events:[]}],store_enabled:false,store:[]};
 const home=render(d,'Home');
 assert.match(home,/0 wins · 0 losses/);
 assert.match(home,/0 rounds/);
 assert.match(home,/Purchased coins/);
 assert.match(home,/data-tab="Compound"/);assert.doesNotMatch(home,/data-act="(?:convert|allocate|claim)"|Available practice points/i);
 const activity=render(d,'Activity',undefined,undefined,null);
 assert.match(activity,/<small>Wins<\/small><strong>0<\/strong>/);
 assert.match(activity,/0 days/);
 const oldRoute=render(d,'Compound');
 assert.doesNotMatch(oldRoute,/Next eligible reward estimate|data-act="(?:convert|allocate|claim)"|data-tab="Compound"/);
 const partial=render({...d,stats:{played:3}},'Home');
 assert.match(partial,/0 wins · 3 losses/);
});
test('all 17 timed solo options match the archived game durations',async()=>{
 const {GAME_CONFIG}=await import('../source-import/dist/game-rules.js');
 const {durations}=await import('../account-staging/practice.mjs');
 for(const [game,{durations:expected}] of Object.entries(GAME_CONFIG)){
   assert.deepEqual(durations[game],expected);
   const html=play({games:[]},game);
   assert.ok(html.includes('name="seconds"'));
   for(const n of expected)assert.ok(html.includes('<option value="'+n+'">'));
 }
 assert.equal(Object.values(durations).flat().length,17);
});

test('player wallet shows purchased coins and real transaction history without virtual controls',async()=>{
 const {sections}=await import('../account-staging/panel.mjs');
 const {routes}=await import('../account-staging/routes.mjs');
 assert.ok(!sections.includes('Demo'));
 assert.ok(sections.includes('Compound'));
 assert.equal(routes(false).has('/classic/'),false);
 assert.ok(routes(false).has('/arcade/'));
 const d={settings:{},player:{coins:400,practice:100000,promo:100,compound:10000,sandbox:5000},requests:[{id:'a',amount:500,status:'pending',events:[]}],ledger:[],store_enabled:true,store:[
  {id:'purchase-1',kind:'purchase',coins:600,at:'2026-12-14T00:00:00Z'},
  {id:'reversal-1',kind:'reversal',coins:-200,at:'2026-12-14T00:00:01Z',original_purchase_id:'purchase-1'},
  {id:'mock-hidden',kind:'sandbox',coins:5000,at:'2026-12-14T00:00:02Z'}
 ]};
 const h=render(d,'Wallet');
 assert.match(h,/<small>Purchased coins<\/small><strong>400<\/strong>/);
 assert.match(h,/<button data-tab="Payments"\s*>Buy Coins \(UPI QR\)<\/button>/);
 assert.match(h,/Payment transaction history/);
 assert.match(h,/Credited · 600 coins/);
 assert.match(h,/Reversal · -200 coins/);
 assert.match(h,/Original purchase purchase-1/);
 assert.doesNotMatch(h,/Demo|Sandbox|Simulate Top-up|Compound|Available practice points|Virtual wallet|mock-hidden|data-act="(?:topup|convert|allocate|claim|cancel)"/i);
 for(const store_enabled of [undefined,null,1,'true']){
  const blocked=render({...d,store_enabled},'Wallet');
  assert.match(blocked,/<button data-tab="Payments" disabled>Buy Coins \(UPI QR\)<\/button>/);
  assert.doesNotMatch(blocked,/class="qr-buy"/);
 }
 const external=render({...d,store_enabled:false},'Wallet');
 assert.match(external,/class="qr-buy"/);
 assert.doesNotMatch(external,/<button data-tab="Payments"\s*>Buy Coins/);
 assert.match(external,/Internal checkout is disabled/);
 const empty=render({...d,player:{coins:0},store:[]},'Wallet');
 assert.match(empty,/<small>Purchased coins<\/small><strong>0<\/strong>/);
 assert.match(empty,/No approved purchased credits/);
 const pending=render({...d,provisional:200},'Wallet');
 assert.match(pending,/<small>Purchased coins<\/small><strong>Pending verification<\/strong>/);
});
test('offline internal checkout stays disabled while external fixed-price content navigation has no wallet mutation',()=>{
 const d={settings:{bps:200},player:{practice:100000,promo:100,compound:10000,sandbox:5000,coins:200},store_enabled:false,store:[],requests:[],ledger:[]};
 const h=render(d,'Wallet');assert.match(h,/Purchased coins/);assert.match(h,/>200</);assert.match(h,/Internal checkout is disabled/);assert.match(h,/Refresh purchased balance/);
 assert.match(h,/Get Digital Arcade Credits \(UPI\)/);
 assert.match(h,/does not confirm payment or automatically add Wallet credits/);
 assert.doesNotMatch(h,/data-act="(?:topup|convert)"|upi:|<button data-tab="Payments"/);
 const links=[...h.matchAll(/href="(https?:\/\/[^"]+)"/g)];
 assert.equal(links.length,1);
 const external=new URL(links[0][1].replaceAll('&amp;','&'));
 assert.equal(external.origin,'https://id-preview--2f5ada3a-c73e-4598-a9b6-824bab46b78e.lovable.app');
 assert.equal(external.searchParams.get('player'),'guest');
 assert.equal(external.searchParams.get('coins'),'200');
 assert.match(h,/target="_blank" rel="noopener noreferrer"/);
 const base={...d,player:{...d.player,coins:0},games:[],stats:{played:0,won:0}};
 const games=render(base,'Games');assert.doesNotMatch(games,/class="qr-buy"/);assert.match(games,/Extended Sum Sprint/);assert.match(games,/fixed cost of 1 purchased coin/);assert.doesNotMatch(games,/data-store="start_skill"/);
 const funded=render({...base,player:{...base.player,coins:1}},'Games');assert.match(funded,/data-store="start_skill"/);assert.match(funded,/The score does not grant coins/);
});
test('payment statuses are explicit without allowing provider markup or inferring a credit',async()=>{
 const {paymentState}=await import('../account-staging/panel.mjs');
 assert.deepEqual(['pending','approved','rejected','failed','refunded','reversed','<script>'].map(paymentState),
 ['Pending verification','Approved','Rejected','Failed','Refunded','Reversed','Status unavailable']);
});

test('Compound is separate from purchased credits and uses only game progression',()=>{
 const d={settings:{bps:300,task:'round',required:1},today:{bps:300,task:'round',required:1,rounds:1},player:{coins:200,practice:10000,compound:1000,earned:0},days:[],store:[]};
 const h=render(d,'Compound');
 assert.match(h,/COMPOUND · GAME POINTS ONLY/);
 assert.match(h,/Purchased coins and promotional points are not eligible/);
 assert.match(h,/No cash value, withdrawal or investment return/);
 assert.match(h,/data-act="allocate"/);
 assert.match(h,/Claim game points/);
 assert.doesNotMatch(h,/data-store=|data-act="(?:topup|convert)"/);
 assert.doesNotMatch(render(d,'Wallet'),/COMPOUND · GAME POINTS ONLY|data-act="allocate"|Claim game points/);
});
test('public lobby resumes only known games and account destinations',async()=>{
 const {catalog}=await import('../account-staging/catalog.mjs');
 const {guestDestination,matchingPassword}=await import('../account-staging/auth-input.mjs');
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('../account-staging/index.html',import.meta.url),'utf8');
 assert.equal(catalog.length,72);
 assert.match(html,/<section id="guest-lobby"/);
 assert.match(html,/<section class="panel" id="access" hidden>/);
 assert.match(html,/data-guest-auth="login"/);
 assert.match(html,/data-guest-auth="signup"/);
 assert.match(html,/data-guest-target="Compound"/);
 assert.match(html,/name="again"/);
 assert.deepEqual(guestDestination('Wallet',catalog),{section:'Wallet'});
 assert.deepEqual(guestDestination('Compound',catalog),{section:'Compound'});
 assert.deepEqual(guestDestination('game:sum',catalog),{section:'Games',game:'sum'});
 assert.deepEqual(guestDestination('game:memory',catalog),{section:'Games',arcade:'memory'});
 assert.deepEqual(guestDestination('game:tictactoe',catalog),{section:'Friends'});
 for(const input of ['https://dmplay20.com','game:../wallet','game:unknown','Admin','Payments'])assert.equal(guestDestination(input,catalog),null);
 assert.throws(()=>matchingPassword('first','second'));
});

test('catalog search covers every local game without mixing the account-only titles',async()=>{
 const {catalog}=await import('../account-staging/catalog.mjs');
 const {catalogQuery,lobbyTarget,guestDestination}=await import('../account-staging/auth-input.mjs');
 assert.equal(catalogQuery(catalog).length,72);
 assert.equal(catalogQuery(catalog,'All','',true).length,65);
 assert.deepEqual(catalogQuery(catalog,'All','  CHESS ').map(g=>g.id),['chess']);
 assert.equal(catalogQuery(catalog,'All','no-such-title').length,0);
 assert.ok(catalogQuery(catalog,'Board','',true).every(g=>g.cat==='Board'&&g.number>7));
 for(const g of catalog){
   assert.equal(lobbyTarget('#play='+g.id),'game:'+g.id);
   assert.ok(guestDestination('game:'+g.id,catalog));
 }
 assert.equal(lobbyTarget('#wallet'),'Wallet');
 assert.equal(lobbyTarget('#play=chess','?code=example'),null);
 assert.equal(lobbyTarget('#play=chess','',true),null);
 assert.equal(lobbyTarget('#play=../../admin'),null);
 assert.equal(guestDestination(lobbyTarget('#play=not-a-game'),catalog),null);
});


test('external arcade credits URL safely encodes player ID and preserves account and review holds',()=>{
 const d={settings:{},player:{coins:200,code:'player & "x" + <tag>'},store_enabled:false,store:[]};
 const before=structuredClone(d);
 const html=render(d,'Wallet');
 const href=html.match(/class="qr-buy" href="([^"]+)"/)?.[1];
 assert.ok(href);
 const url=new URL(href.replaceAll('&amp;','&'));
 assert.equal(url.origin,'https://id-preview--2f5ada3a-c73e-4598-a9b6-824bab46b78e.lovable.app');
 assert.equal(url.pathname,'/');
 assert.equal(url.searchParams.get('player'),d.player.code);
 assert.deepEqual([...url.searchParams.keys()],['player','coins']);
 assert.equal(url.searchParams.get('coins'),'200');
 assert.doesNotMatch(html,/<tag>|style="/);
 assert.deepEqual(d,before);
 for(const patch of [{provisional:200},{instant_blocked:true},{store_held:1},{store_shortfall:1},{settings:{maintenance:true}},{player:{...d.player,excluded_until:'2999-01-01T00:00:00Z'}},{player:{...d.player,coins:null}},{store_enabled:undefined},{store_enabled:null}]){
  const blocked=render({...d,...patch},'Wallet');
  assert.doesNotMatch(blocked,/class="qr-buy"/);
  assert.match(blocked,/<button data-tab="Payments" disabled>/);
 }
});
