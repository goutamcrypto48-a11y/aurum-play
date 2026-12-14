import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './db.mjs';
import { orderFor, openOrder, proof, post, uid } from './payment-fixture.mjs';
let db, as, hub, alice, bob;
before(async () => {
  ({ db, as, hub } = await setup());
  alice = (await hub('alice', 'accept', { version: 'practice-v1' })).player;
  bob = (await hub('bob', 'accept', { version: 'practice-v1' })).player;
});
after(async () => db?.close());
const history = async (user, p = {}, claims = {}) =>
  (
    await as(
      user,
      "select public.practice_payments('read',$1,$2) v",
      [uid(), JSON.stringify(p)],
      claims,
    )
  )[0].v;
const start = async (player = alice) => {
  const order = orderFor(player.code);
  await openOrder(db, order);
  return order;
};
const claim = async () =>
  (await db.query('select * from aurum.payment_claim(20)')).rows;
test('minimum, exact integer quantity, order binding and no client writes', async () => {
  for (const qty of [199, 200.5, 100001, null])
    await assert.rejects(openOrder(db, orderFor(alice.code, qty)));
  const o = await start();
  await openOrder(db, o);
  for (const bad of [{ player: bob.code }, { merchant: uid() }, { coins: 600 }])
    await assert.rejects(openOrder(db, { ...o, ...bad }), /Order conflict/);
  await assert.rejects(
    db.query('update aurum.payment_orders set coins=201 where id=$1', [o.id]),
    /immutable/,
  );
  for (const sql of [
    "select aurum.payment_post('{}')",
    'select * from aurum.payment_claim(1)',
    'select * from aurum.payment_log',
    'select * from aurum.payment_orders',
    'select * from aurum.payment_receipts',
    "select aurum.payment_wait(null,null,'failed')",
    'select aurum.payment_open(null,null,null,200)',
  ]) {
    await assert.rejects(as('alice', sql), /permission denied/);
  }
  for (const role of ['anon', 'authenticated', 'service_role']) {
    const r = await db.query(
      "select count(*)::int n from pg_proc p join pg_namespace n on p.pronamespace=n.oid where n.nspname='aurum' and p.proname in ('payment_post','payment_open','payment_wait','payment_claim','store_apply') and has_function_privilege($1,p.oid,'EXECUTE')",
      [role],
    );
    assert.equal(r.rows[0].n, 0);
  }
  assert.equal((await history('alice')).rows[0].state, 'pending');
  assert.equal((await hub('alice')).player.coins, 0);
});
test('bounded retries, exclusive claims, stale responses and delayed approvals', async () => {
  const [o] = await claim();
  assert.equal((await claim()).length, 0);
  const wait = async (id, lease, status) =>
    (
      await db.query('select aurum.payment_wait($1,$2,$3) ok', [
        id,
        lease,
        status,
      ])
    ).rows[0].ok;
  assert.equal(await wait(o.order_id, uid(), 'failed'), false);
  assert.equal(await wait(o.order_id, o.lease_id, 'unavailable'), true);
  assert.equal(await wait(o.order_id, o.lease_id, 'rejected'), false);
  assert.equal((await history('alice')).rows[0].state, 'pending');
  await assert.rejects(db.query('select aurum.payment_claim(21)'));
  const record = (
    await db.query(
      'select merchant,id,coins from aurum.payment_orders where id=$1',
      [o.order_id],
    )
  ).rows[0];
  const receipt = proof({ ...orderFor(alice.code), ...record });
  assert.equal(await post(db, receipt), 'approved');
  assert.equal(await wait(o.order_id, o.lease_id, 'failed'), false);
  assert.equal((await hub('alice')).player.coins, 200);
});
test('no credit on a reference, wrong account, currency, unsigned status, amount, or partial batch', async () => {
  const o = await start(),
    event = proof(o);
  for (const p of [
    { utr: '123456789012' },
    { merchant: uid() },
    { receipt_status: 'pending' },
    { player: bob.code },
    { currency: 'USD' },
    { status: 'pending' },
    { paise: 19999 },
    { coins: 200.5 },
    { kind: 'refund' },
    { approved_at: 'infinity' },
    { utr_digest: 'bad' },
  ]) {
    await assert.rejects(post(db, { ...event, ...p }));
  }
  await assert.rejects(post(db, { utr: '123456789012' }));
  await assert.rejects(
    db.transaction(async (tx) => {
      await post(tx, event);
      await post(tx, { ...event, coins: 0 });
    }),
  );
  assert.equal((await hub('alice')).player.coins, 200);
});
test('deduplicate UTR, settlement, approval and receipt across players; no alert on exact replay', async () => {
  const o = await start(),
    b = await start(bob),
    e = proof(o);
  assert.equal(await post(db, e), 'approved');
  assert.equal(await post(db, e), 'replayed');
  for (const k of [
    'id',
    'settlement_id',
    'approval_id',
    'receipt_id',
    'utr_digest',
  ]) {
    const conflict = { ...proof(b), [k]: e[k] };
    assert.equal(await post(db, conflict), 'duplicate');
    assert.equal(await post(db, conflict), 'duplicate');
  }
  const alerts = await history('finance', { section: 'alerts' });
  assert.equal(alerts.summary.duplicates, 5);
  assert.equal(alerts.summary.difference, 0);
  assert.equal((await hub('bob')).player.coins, 0);
  assert.equal((await hub('alice')).player.coins, 400);
  assert.equal((await history('bob')).rows[0].state, 'pending');
  assert.equal(JSON.stringify(alerts).includes('utr_digest'), false);
});
test('one verified full refund per purchase, linked reversal, no free balance impact', async () => {
  const before = await hub('bob');
  for (const kind of ['refund', 'reversal']) {
    const o = await start(bob),
      buy = proof(o);
    await post(db, buy);
    const original_id = buy.id,
      refund = proof({ ...o, purchaseId: original_id }, { kind, original_id });
    await assert.rejects(post(db, { ...refund, original_id: uid() }));
    await assert.rejects(post(db, { ...refund, paise: 100 }));
    assert.equal(
      await post(db, refund),
      kind === 'refund' ? 'refunded' : 'reversed',
    );
    assert.equal(await post(db, refund), 'replayed');
    assert.equal(await post(db, buy), 'replayed');
    assert.equal(await post(db, { ...refund, id: uid() }), 'duplicate');
    const row = (await history('bob')).rows.find((x) => x.id === o.id);
    assert.equal(row.purchase_id, original_id);
    assert.equal(row.return_id, refund.id);
  }
  const after = await hub('bob');
  assert.deepEqual(after.ledger, before.ledger);
  assert.deepEqual(after.player, before.player);
});
test('MFA gating and customer cursor isolation, status filters and action restrictions', async () => {
  for (const name of ['support', 'moderator', 'eve'])
    await assert.rejects(history(name));
  await assert.rejects(history('super', {}, { aal: 'aal1' }));
  await assert.rejects(history('alice', { section: 'alerts' }));
  await assert.rejects(history('alice', { owner: 'bob' }));
  await assert.rejects(
    history('alice', { before: (await history('bob')).rows[0].id }),
  );
  await assert.rejects(
    as(
      'finance',
      "select public.practice_payments('approve',gen_random_uuid(),'{}')",
    ),
  );
  const own = await history('alice', { filter: 'approved' });
  assert.equal(own.rows.length, 2);
  assert.equal(own.summary, null);
  assert.ok(own.rows.every((e) => e.player === null));
  assert.equal((await history('super')).summary.difference, 0);
});
test('trusted terminal events stay uncredited, exhausted retries go to review, old responses never roll back a newer lease', async () => {
  const order = await start(),
    second = await start();
  for (const [item, outcome] of [
    [order, 'failed'],
    [second, 'rejected'],
  ]) {
    const token = uid();
    await db.query(
      "update aurum.payment_orders set lease=$1,next_check=now()+interval '30 seconds' where id=$2",
      [token, item.id],
    );
    await db.query('select aurum.payment_wait($1,$2,$3)', [
      item.id,
      token,
      outcome,
    ]);
    await assert.rejects(post(db, proof(item)), /Closed order/);
    assert.equal(
      (await history('alice', { filter: outcome })).rows[0].id,
      item.id,
    );
  }
  const exhausted = await start();
  await db.query(
    "update aurum.payment_orders set checks=12,next_check=now()-interval '1 hour' where id=$1",
    [exhausted.id],
  );
  // The initial worker cooldown is deliberately still active. Check the cap in a fresh isolated store.
  const fresh = await setup();
  try {
    const a = (await fresh.hub('alice', 'accept', { version: 'practice-v1' }))
      .player;
    const item = orderFor(a.code);
    await openOrder(fresh.db, item);
    await fresh.db.query(
      'update aurum.payment_orders set checks=12 where id=$1',
      [item.id],
    );
    assert.deepEqual(
      (await fresh.db.query('select * from aurum.payment_claim(10)')).rows,
      [],
    );
    assert.equal(
      (
        await fresh.db.query(
          "select event from aurum.payment_log where event='review'",
        )
      ).rows.length,
      1,
    );
    assert.equal((await fresh.hub('alice')).player.coins, 0);
  } finally {
    await fresh.db.close();
  }
});
test('history cursor returns disjoint pages for one player and conceals all evidence identifiers', async () => {
  for (let i = 0; i < 27; i++) await start(bob);
  const p = await history('bob'),
    next = await history('bob', { before: p.rows[24].id });
  assert.equal(p.rows.length, 26);
  assert.ok(next.rows.length > 0);
  const ids = [...p.rows.slice(0, 25), ...next.rows].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.doesNotMatch(
    JSON.stringify(p),
    /utr_digest|approval_id|merchant|receipt_id|owner_id/,
  );
});
test('a fixed-price debit appears in history and cannot be edited, removed or reassigned', async () => {
  const key = uid();
  const play = () =>
    as(
      'alice',
      'select public.practice_store(\'start_skill\',$1,\'{"consent":"fixed-skill-access-v1"}\')',
      [key],
    );
  await play();
  await play();
  const list = await history('alice', { section: 'usage' });
  assert.equal(list.rows.length, 1);
  assert.equal(list.rows[0].coins, -1);
  assert.equal((await history('bob', { section: 'usage' })).rows.length, 0);
  await assert.rejects(
    db.exec('delete from aurum.store_skill_sessions'),
    /append-only/,
  );
  await assert.rejects(
    db.exec('update aurum.store_skill_sessions set op=gen_random_uuid()'),
    /immutable/,
  );
});

import { createReconciler } from '../server/payment-reconciliation.mjs';
import { settings, packets } from './payment-fixture.mjs';
test('disconnected worker verifies both lookups, times out safely and discards stale replies', async () => {
  const fresh = await setup();
  const { db, hub } = fresh;
  try {
    const player = (await hub('alice', 'accept', { version: 'practice-v1' }))
      .player;
    const orders = new Map();
    for (const scenario of [
      'good',
      'late',
      'offline',
      'missing',
      'timeout',
      'forged',
      'wrong',
      'stale',
    ]) {
      const order = orderFor(player.code);
      await openOrder(db, order);
      orders.set(order.id, {
        scenario,
        proof: packets(
          order,
          {},
          scenario === 'wrong' ? { player: uid() } : {},
        ),
      });
    }
    let aborted = false;
    assert.throws(
      () =>
        createReconciler({
          db,
          settings,
          receiptFor: async () => null,
          approvalFor: async () => null,
        }),
      /Invalid worker/,
    );
    const run = createReconciler({
      confirmReview: async (event) =>
        orders.get(event.order_id).scenario === 'good' ||
        orders.get(event.order_id).scenario === 'stale',
      db,
      settings,
      timeoutMs: 400,
      receiptFor: async (id, signal) => {
        const { scenario, proof } = orders.get(id);
        if (scenario === 'timeout')
          return new Promise((resolve) =>
            signal.addEventListener('abort', () => {
              aborted = true;
              resolve(proof[0]);
            }),
          );
        if (scenario === 'offline') throw Error('Provider not reachable');
        if (scenario === 'missing') return null;
        if (scenario === 'stale')
          await db.query(
            'update aurum.payment_orders set lease=gen_random_uuid() where id=$1',
            [id],
          );
        if (scenario === 'forged')
          return { ...proof[0], body: proof[0].body + ' ' };
        return proof[0];
      },
      approvalFor: async (id) =>
        orders.get(id).scenario === 'late' ? null : orders.get(id).proof[1],
    });
    const outcomes = await run(10);
    assert.deepEqual(outcomes.sort(), [
      'approved',
      'pending',
      'pending',
      'stale',
      ...Array(4).fill('unavailable'),
    ]);
    assert.equal(aborted, true);
    assert.deepEqual(await run(), []);
    assert.equal((await hub('alice')).player.coins, 200);
    assert.equal(
      (await db.query('select count(*)::int n from aurum.payment_receipts'))
        .rows[0].n,
      1,
    );
  } finally {
    await db.close();
  }
});

test('signed returns resolve original from database, recover after a lost response and exclude duplicate deductions', async () => {
  const { createReturnImporter } = await import(
    '../server/payment-reconciliation.mjs'
  );
  const fresh = await setup();
  const { db, hub } = fresh;
  try {
    const alice = (await hub('alice', 'accept', { version: 'practice-v1' }))
      .player;
    const bob = (await hub('bob', 'accept', { version: 'practice-v1' })).player;
    const a = orderFor(alice.code),
      b = orderFor(bob.code);
    const apply = createReturnImporter({ db, settings });
    await openOrder(db, a);
    await openOrder(db, b);
    await assert.rejects(
      apply(a.id, ...packets(a)),
      /Missing original purchase/,
    );
    const pa = proof(a),
      pb = proof(b);
    await post(db, pa);
    await post(db, pb);
    const ref = { kind: 'refund', original_id: pa.id },
      pair = packets(a, ref);
    await assert.rejects(apply(b.id, ...pair), /Unverified/);
    await assert.rejects(
      apply(a.id, ...packets(a, { ...ref, original_id: pb.id })),
      /Unverified/,
    );
    await assert.rejects(
      apply(a.id, ...packets(a, { ...ref, paise: 19900 })),
      /Unverified/,
    );
    await assert.rejects(apply(a.id, ...packets(a)), /Unverified/);
    await assert.rejects(apply(a.id, pair[0], null), /Unverified/);
    const interrupted = createReturnImporter({
      settings,
      db: {
        query: async (sql, args) => {
          const r = await db.query(sql, args);
          if (sql.includes('payment_post'))
            throw Error('Connection closed after commit');
          return r;
        },
      },
    });
    await assert.rejects(interrupted(a.id, ...pair), /Connection closed/);
    assert.equal(await apply(a.id, ...pair), 'replayed');
    assert.equal(await apply(a.id, ...packets(a, ref)), 'duplicate');
    assert.equal((await hub('alice')).player.coins, 0);
    assert.equal((await hub('bob')).player.coins, 200);
    assert.equal(
      await apply(
        b.id,
        ...packets(b, { kind: 'reversal', original_id: pb.id }),
      ),
      'reversed',
    );
    assert.equal((await hub('bob')).player.coins, 0);
    const {
      rows: [net],
    } = await db.query(
      'select count(*)::int n,sum(coins)::int total from aurum.store_entries',
    );
    assert.deepEqual(net, { n: 4, total: 0 });
  } finally {
    await db.close();
  }
});
