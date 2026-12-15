import test from 'node:test';
import assert from 'node:assert/strict';
import {
  showPayments,
  checkoutState,
  checkoutView,
  validateHistory,
  downloadRows,
  quantity,
} from '../account-staging/payments.mjs';
import { routes } from '../account-staging/routes.mjs';
import { showUpi } from '../account-staging/upi.mjs';
test('price display uses whole, bounded values only', () => {
  for (const value of [
    '2e2',
    '200.0',
    '0199',
    '0200',
    '1,000',
    '199',
    '100001',
    'NaN',
    'Infinity',
    ' 200',
    '200 ',
  ])
    assert.equal(quantity(value), null);
  for (const n of [200, 201, 500, 1000, 100000])
    assert.equal(quantity(String(n)), n);
});
test('payment UI fails closed on cross-role, unknown, incomplete or inconsistent data', () => {
  const row = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    coins: 200,
    state: 'pending',
    paise: 20000,
    player: null,
    purchase_id: null,
    return_id: null,
  };
  const d = {
    section: 'orders',
    filter: 'all',
    enabled: false,
    rows: [row],
    staff: false,
    summary: null,
  };
  assert.equal(validateHistory(d, false, {}), true);
  for (const bad of [
    { enabled: true },
    { staff: true },
    { summary: {} },
    { section: 'alerts' },
    { rows: Array(27).fill(row) },
  ])
    assert.equal(validateHistory({ ...d, ...bad }, false, {}), false);
  for (const bad of [
    { coins: 1 },
    { paise: 20100 },
    { state: 'approved' },
    { player: crypto.randomUUID() },
    { state: '<img onerror=script>' },
    { id: 'invalid' },
  ])
    assert.equal(
      validateHistory({ ...d, rows: [{ ...row, ...bad }] }, false, {}),
      false,
    );
  assert.ok(downloadRows({ rows: [{ id: '=cmd' }] }).includes("'=cmd"));
});
test('server proof verification and private payment data stay out of both builds', () => {
  for (const staff of [true, false]) {
    const map = routes(staff);
    assert.ok(map.has('/payments.mjs'));
    for (const [path, [file]] of map) {
      assert.ok(!file.pathname.includes('/server/'));
      assert.doesNotMatch(path, /sql|fixture|payment-proof|payment-worker/i);
    }
  }
});

const paymentRoot=()=>({
 innerHTML:'',
 querySelector(s){return ['#pay-refresh','#upi-back','#upi-proof','#upi-status','#upi-cancel','#upi-recheck'].includes(s)?{}:null},
 querySelectorAll(){return []},scrollIntoView(){}
});
const history={section:'orders',filter:'all',staff:false,enabled:false,rows:[],summary:null};
function draw({query={},d=history,...opts}={}){
 const el=paymentRoot();
 showPayments(el,d,query,()=>{},null,null,null,null,opts);
 return el.innerHTML;
}
const paymentControls=/data-pack|id="coin-count"|id="upi-review"|id="upi-open"|href="upi:|<canvas|lovable\.app|qr-buy|pending merchant|unavailable internally/i;
test('only an explicit fresh checkout read can offer a pack, never history or truthy flags',()=>{
 assert.ok(validateHistory(history,false,{}));
 for(const snapshot of [null,history,{},true,{enabled:'true',order:null},{enabled:1,order:null},{enabled:true},{enabled:true,order:{}},{enabled:false,order:false}]){
   const checkout=checkoutState(snapshot);
   assert.deepEqual(checkout,{status:'unknown'});
   const html=draw({checkout});
   assert.match(html,/Couldn’t check UPI availability/);
   assert.match(html,/Check again/);
   assert.doesNotMatch(html,paymentControls);
 }
 assert.doesNotMatch(draw(),paymentControls);
 const ready=draw({checkout:checkoutState({enabled:true,order:null})});
 assert.match(ready,/id="upi-review"/);
 assert.doesNotMatch(ready,/href="upi:|<canvas|id="upi-open"|pending merchant|paused|unavailable internally/);
});
test('a disabled UPI checkout has one accurate notice, no purchase controls and working history',()=>{
 for(const locale of ['hi','en']){
  const checkout=checkoutState({enabled:false,order:null});
  const html=draw({checkout,locale});
  const review=paymentRoot();
  showUpi(review,{enabled:false,order:null},200,assert.fail,assert.fail,locale);
  for(const output of [html,review.innerHTML]){
   assert.match(output,locale==='hi'?/अभी UPI से कॉइन नहीं खरीद सकते/:/UPI coin purchases are paused/);
   assert.equal(output.split('class="checkout-notice"').length,2);
   assert.doesNotMatch(output,paymentControls);
  }
  assert.match(html,/id="pay-refresh"/);
  assert.match(html,/id="report-utr"/);
  assert.match(review.innerHTML,/id="upi-back"/);
 }
});
test('staff, history links, pagination, filters and usage do not read checkout or show purchase controls',()=>{
 const summary={pending:0,unresolved:0,approved:0,returns:0,duplicates:0,ledger_net:0,difference:0};
 for(const opts of [{history:true},{query:{before:'older'}},{d:{...history,section:'usage'}},{d:{...history,filter:'pending'}},{d:{...history,staff:true,summary}}]){
  assert.equal(checkoutView(opts.d||history,opts.query||{},opts.history),false);
  const html=draw({...opts,checkout:{status:'ready'}});
  assert.doesNotMatch(html,paymentControls);
  assert.doesNotMatch(html,/upi-recheck|upi-resume|checkout-notice/);
  assert.match(html,/id="pay-refresh"/);
 }
});
test('pending orders are retained without leaking payee information or offering a second order',()=>{
 const id=crypto.randomUUID();
 const order={state:'pending',id,coins:200,received:false,upiId:'example@invalid',payeeName:'Example'};
 for(const enabled of [true,false]){
  const checkout=checkoutState({enabled,order});
  assert.deepEqual(checkout,{status:'pending',id,coins:200});
  const html=draw({checkout});
  assert.match(html,/View existing order/);
  assert.doesNotMatch(html,paymentControls);
  assert.ok(!html.includes(id)&&!html.includes(order.upiId)&&!html.includes(order.payeeName));
 }
 for(const patch of [{id:'bad'},{coins:0},{coins:'200'},{received:'false'},{state:'mystery'}])
  assert.equal(checkoutState({enabled:true,order:{...order,...patch}}).status,'unknown');
 const el=paymentRoot();
 showUpi(el,{enabled:false,order},200,assert.fail,assert.fail);
 assert.doesNotMatch(el.innerHTML,paymentControls);
 assert.match(el.innerHTML,/id="upi-proof"/);
 assert.match(el.innerHTML,/id="upi-cancel"/);
 assert.ok(!el.innerHTML.includes(order.upiId));
});
