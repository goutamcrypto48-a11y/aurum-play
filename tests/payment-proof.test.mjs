import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProofVerifier } from '../server/payment-proof.mjs';
import {
  uid,
  orderFor,
  proof,
  verify,
  packets,
  seal,
  settings,
} from '../qa/payment-fixture.mjs';
const o = orderFor(uid());
test('requires independently pinned receipt and approval identities', () => {
  assert.throws(() =>
    createProofVerifier({
      ...settings,
      approvalPublicKey: settings.receiptPublicKey,
    }),
  );
  assert.throws(() =>
    createProofVerifier({ ...settings, utrKey: Buffer.alloc(2) }),
  );
  const [r, a] = packets(o);
  for (const pair of [
    [r, null],
    [{}, a],
    [r, r],
    [a, r],
    [r, seal(a.body, 'receipt')],
    [r, packets(o)[1]],
    [{ ...r, body: r.body + ' ' }, a],
    [r, { ...a, body: a.body.replace('approved', 'rejected') }],
  ]) {
    assert.throws(() => verify(o, ...pair), /Unverified/);
  }
});
test('bind paid amount, player, merchant, order, currency and approval to the exact settled receipt', () => {
  for (const r of [
    { currency: 'USD' },
    { paise: 19999 },
    { merchant: uid() },
    { order_id: uid() },
    { state: 'pending' },
    { state: 'failed' },
    { kind: 'refund' },
    { kind: 'other' },
    { received_at: 'invalid' },
    { utr: '   ' },
    { utr: '000000000000' },
    { utr: 123456789012 },
    { unexpected: 1 },
  ])
    assert.throws(() => proof(o, r));
  for (const a of [
    { state: 'pending' },
    { player: uid() },
    { coins: 201 },
    { approved_at: '2099-01-01T00:00:00.000Z' },
    { order_id: uid() },
    { receipt_sha256: 'f'.repeat(64) },
  ])
    assert.throws(() => proof(o, {}, a));
  for (const n of [199, 200.1, 100001, '200'])
    assert.throws(() => proof(orderFor(uid(), n)));
});
test('only a deterministic private UTR fingerprint reaches accounting', () => {
  const utr = '123456789012',
    e = proof(o, { utr });
  assert.ok(!JSON.stringify(e).includes(utr));
  assert.match(e.utr_digest, /^[a-f0-9]{64}$/);
  assert.equal(e.utr_digest, proof(orderFor(uid()), { utr }).utr_digest);
  assert.notEqual(e.utr_digest, proof(o).utr_digest);
});
test('refunds and reversals require a linked original on the correct order', () => {
  const purchase = proof(o),
    order = { ...o, purchaseId: purchase.id };
  for (const kind of ['reversal', 'refund']) {
    const linked = { kind, original_id: purchase.id };
    assert.equal(proof(order, linked).original_id, purchase.id);
    assert.throws(() => proof(order, { ...linked, original_id: uid() }));
    assert.throws(() => proof(o, linked));
    assert.throws(() => proof(order));
  }
});
