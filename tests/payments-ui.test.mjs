import test from 'node:test';
import assert from 'node:assert/strict';
import {
  showPayments,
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

test('external checkout is visible on player payment pages, unavailable until verified and absent for staff',()=>{
 const root=()=>({innerHTML:'',querySelector(s){return s==='#pay-refresh'||s==='#upi-back'?{}:null;},querySelectorAll(){return [];},scrollIntoView(){}});
 const base={section:'orders',filter:'all',staff:false,enabled:false,rows:[],summary:null};
 for(const query of [{},{section:'usage'},{before:'older'}]){
  const el=root();showPayments(el,{...base,section:query.section||'orders'},query,()=>{});
  assert.match(el.innerHTML,/<button class="qr-buy" type="button" disabled[^>]*>Buy Coins via UPI QR<\/button>/);
  assert.match(el.innerHTML,/Checkout temporarily unavailable internally/);
  assert.doesNotMatch(el.innerHTML,/lovable\.app|href="upi:|<a class="qr-buy"/);
 }
 const admin=root();showPayments(admin,{...base,staff:true,summary:{pending:0,unresolved:0,approved:0,returns:0,duplicates:0,ledger_net:0,difference:0}}, {},()=>{});
 assert.doesNotMatch(admin.innerHTML,/Buy Coins via UPI QR/);
 const review=root();showUpi(review,{enabled:false,order:null},200,()=>{},()=>{});
 assert.match(review.innerHTML,/Checkout temporarily unavailable internally/);
 assert.match(review.innerHTML,/<button class="qr-buy" type="button" disabled/);
 assert.doesNotMatch(review.innerHTML,/lovable\.app|href="upi:|id="upi-open"|Do not send money/);
});
