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
test('open review hides duplicate submission and paid days show upcoming rate',()=>{
 const d={settings:{bps:200},player:{practice:100000,compound:10000},requests:[{id:'a',amount:500,status:'under_review',events:[]}],today:{task:'round',required:1,rounds:1,bps:300,reward:300,paid_at:'today'}};
 assert.doesNotMatch(render(d,'Wallet'),/data-act="convert"/);
 const screen=render(d,'Compound');
 assert.match(screen,/Next eligible reward estimate · 2/);assert.match(screen,/Credited \+3/);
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

test('player experience has no demo or simulated purchase or new conversion controls',async()=>{
 const {sections}=await import('../account-staging/panel.mjs');
 const {routes}=await import('../account-staging/routes.mjs');
 assert.ok(!sections.includes('Demo'));
 assert.equal(routes(false).has('/classic/'),false);
 assert.ok(routes(false).has('/arcade/'));
 const d={settings:{bps:200},player:{practice:100000,promo:100,compound:10000,sandbox:5000},requests:[{id:'a',amount:500,status:'pending',events:[]}],today:{task:'round',required:1,rounds:1,bps:300,reward:300,paid_at:'today'},ledger:[]};
 const h=render(d,'Wallet');assert.doesNotMatch(h,/data-act="(?:topup|convert)"|Simulate top-up|₹1/);
 assert.match(h,/Historical sandbox credits/);assert.match(h,/data-act="cancel"/);
 assert.match(h,/Transaction history/);assert.match(h,/no monetary value/);
});

test('offline wallet offers pack review without a payment destination or reward',()=>{
 const d={settings:{bps:200},player:{practice:100000,promo:100,compound:10000,sandbox:5000,coins:200},store_enabled:false,store:[],requests:[],ledger:[]};
 const h=render(d,'Wallet');assert.match(h,/Purchased coins/);assert.match(h,/>200</);assert.match(h,/Payment store disconnected/);assert.match(h,/Refresh purchased balance/);
 assert.match(h,/Buy Coins \(UPI QR\)/);
 assert.doesNotMatch(h,/data-act="(?:topup|convert)"|upi:|http[s]?:\/\//);
 const base={...d,player:{...d.player,coins:0},games:[],stats:{played:0,won:0}};
 const games=render(base,'Games');assert.match(games,/Extended Sum Sprint/);assert.match(games,/fixed cost of 1 purchased coin/);assert.doesNotMatch(games,/data-store="start_skill"/);
 const funded=render({...base,player:{...base.player,coins:1}},'Games');assert.match(funded,/data-store="start_skill"/);assert.match(funded,/The score does not grant coins/);
});
test('payment statuses are explicit without allowing provider markup or inferring a credit',async()=>{
 const {paymentState}=await import('../account-staging/panel.mjs');
 assert.deepEqual(['pending','approved','rejected','failed','refunded','reversed','<script>'].map(paymentState),
 ['Pending verification','Approved','Rejected','Failed','Refunded','Reversed','Status unavailable']);
});
