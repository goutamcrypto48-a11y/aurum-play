import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHmac } from 'node:crypto';
import { setup } from './db.mjs';
import { orderFor, openOrder, packets, settings } from './payment-fixture.mjs';
import { createGamecoinReconciler } from '../server/gamecoin-review.mjs';

test('store cross-check requires independent key material', () => {
  for (const reviewKey of [undefined, 'short', settings.utrKey.toString('hex')])
    assert.throws(
      () => createGamecoinReconciler({ settings, reviewKey }),
      /Independent/,
    );
});

test('store never substitutes for bank evidence, GET feed, invalid matches and late replies fail closed', async () => {
  const { db, hub } = await setup();
  try {
    const p = (await hub('alice', 'accept', { version: 'practice-v1' })).player;
    const records = new Map();
    const key = randomBytes(32);
    for (const scenario of [
      'match',
      'pending',
      'legacy',
      'tampered',
      'stale',
      'timeout',
      'missing',
      'no-approval',
      'forged',
    ]) {
      const o = orderFor(p.code);
      await openOrder(db, o);
      const [receipt, approval] = packets(o);
      records.set(o.id, {
        scenario,
        receipt,
        approval,
        utr: JSON.parse(receipt.body).utr,
      });
    }
    const requests = [];
    const run = createGamecoinReconciler({
      db,
      settings,
      reviewKey: key.toString('hex'),
      timeoutMs: 600,
      receiptFor: async (id) => {
        const r = records.get(id);
        return r.scenario === 'missing'
          ? null
          : r.scenario === 'forged'
            ? { ...r.receipt, body: '{}' }
            : r.receipt;
      },
      approvalFor: async (id) =>
        records.get(id).scenario === 'no-approval'
          ? null
          : records.get(id).approval,
      transport: async (url, options) => {
        const h = options.headers,
          order = h['x-aurum-order'],
          r = records.get(order);
        requests.push({
          scheme: new URL(url).protocol,
          query: new URL(url).search,
          method: options.method,
          redirect: options.redirect,
          disclosed: [p.code, r.utr, key.toString('hex')].some((v) =>
            JSON.stringify(h).includes(v),
          ),
          scenario: r.scenario,
        });
        if (r.scenario === 'timeout')
          return new Promise((resolve) =>
            options.signal.addEventListener('abort', () =>
              resolve(new Response(null, { status: 409 })),
            ),
          );
        if (r.scenario === 'legacy')
          return Response.json({ entries: [{ coins: 200, kind: 'purchase' }] });
        if (r.scenario === 'pending')
          return new Response(null, { status: 409 });
        const parts = [
          settings.merchant,
          h['x-aurum-review'],
          order,
          h['x-aurum-nonce'],
          h['x-aurum-time'],
          p.code,
          200,
          r.utr,
        ];
        if (r.scenario === 'tampered') parts[6] = 600;
        if (r.scenario === 'stale') parts[3] = '0'.repeat(64);
        const proof = createHmac('sha256', key)
          .update(['aurum/store/v1/response', ...parts].join('\n'))
          .digest('hex');
        return new Response(null, {
          status: 204,
          headers: { 'x-aurum-match': proof },
        });
      },
    });
    const results = await run(12);
    assert.deepEqual(results.sort(), [
      'approved',
      ...Array(3).fill('pending'),
      ...Array(5).fill('unavailable'),
    ]);
    assert.equal(requests.length, 6);
    for (const x of requests) {
      assert.equal(x.scheme, 'https:');
      assert.equal(x.query, '');
      assert.equal(x.method, 'POST');
      assert.equal(x.redirect, 'error');
      assert.equal(x.disclosed, false);
      assert.ok(!['missing', 'no-approval', 'forged'].includes(x.scenario));
    }
    const issued = await db.query(
      'select order_id from aurum.payment_receipts',
    );
    assert.equal(issued.rows.length, 1);
    assert.equal(records.get(issued.rows[0].order_id).scenario, 'match');
    assert.equal((await hub('alice')).player.coins, 200);
  } finally {
    await db.close();
  }
});
