import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, identities } from './db.mjs';
let pg;
before(async () => {
  pg = await setup();
  await pg.hub('alice', 'accept', { version: 'practice-v1' });
});
after(async () => pg?.db.close());
const report = async (user, p = {}, claims = {}, k = crypto.randomUUID()) =>
  (
    await pg.as(
      user,
      "select public.staff_store_report('read',$1,$2) v",
      [k, JSON.stringify(p)],
      claims,
    )
  )[0].v;
test('finance read requires verified staff and MFA, rejects arbitrary payloads', async () => {
  for (const u of ['alice', 'support', 'moderator'])
    await assert.rejects(report(u), /Finance MFA/);
  await assert.rejects(report('finance', {}, { aal: 'aal1' }), /Finance MFA/);
  await assert.rejects(report('super', { id: 'invalid' }), /Invalid report/);
  assert.deepEqual(await report('finance'), { enabled: false, rows: [] });
});
test('synthetic receipts page without overlaps and report retries use one audit record', async () => {
  const key=crypto.randomUUID();
  const {orderFor,openOrder,post,proof}=await import('./payment-fixture.mjs');
  const {player}=await pg.hub('alice');
  for(let i=0;i<28;i++){
    const order=orderFor(player.code);
    await openOrder(pg.db,order);
    assert.equal(await post(pg.db,proof(order)),'approved');
  }
  const first = await report('super', {}, {}, key),
    next = await report('super', { before: first.rows[24].id });
  assert.deepEqual(first, await report('super', {}, {}, key));
  assert.equal(first.rows.length, 26);
  assert.equal(next.rows.length, 3);
  assert.equal(
    new Set([...first.rows.slice(0, 25), ...next.rows].map((x) => x.id)).size,
    28,
  );
  assert.equal(
    (
      await pg.db.query(
        'select count(*)::int n from aurum.operations where op=$1',
        [key],
      )
    ).rows[0].n,
    1,
  );
});
test('database owner cannot rewrite transaction or operation history through normal DML', async () => {
  for (const table of ['operations', 'ledger', 'store_entries','payment_log','payment_receipts']) {
    await assert.rejects(
      pg.db.exec('delete from aurum.' + table + ' where false'),
      /append-only/,
    );
    await assert.rejects(
      pg.db.exec('update aurum.' + table + (table==='payment_receipts'?' set id=id':' set at=at')+' where false'),
      /append-only/,
    );
  }
});
