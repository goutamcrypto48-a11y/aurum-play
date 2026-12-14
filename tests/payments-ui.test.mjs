import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateHistory,
  downloadRows,
  quantity,
} from '../account-staging/payments.mjs';
import { routes } from '../account-staging/routes.mjs';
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
