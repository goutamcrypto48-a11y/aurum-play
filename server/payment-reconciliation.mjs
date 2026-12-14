// Disconnected reference worker. No deployment entrypoint, scheduler or provider client.
// Only a trusted server may construct it. Never source keys, lookup functions or order
// bindings from requests. The DB handle must never be shared with the web application.
import { createProofVerifier } from './payment-proof.mjs';

export function createReconciler({
  db,
  settings,
  receiptFor,
  approvalFor,
  confirmReview,
  timeoutMs = 5000,
}) {
  const verify = createProofVerifier(settings);
  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 10000 ||
    typeof receiptFor !== 'function' ||
    typeof approvalFor !== 'function' ||
    typeof confirmReview !== 'function'
  )
    throw Error('Invalid worker configuration');
  const merchant = settings.merchant;
  const query = async (sql, args) => (await db.query(sql, args)).rows;
  async function check({ order_id, lease_id }) {
    const ids = [order_id, lease_id];
    const [row] = await query(
      `select o.id,o.merchant,o.coins,o.created_at,p.code as player
   from aurum.payment_orders o join aurum.players p on p.id=o.owner_id
   where o.id=$1 and o.lease=$2 and o.state='pending' and o.next_check>clock_timestamp()`,
      ids,
    );
    if (!row) return 'stale';
    const wait = async (state) =>
      (
        await query('select aurum.payment_wait($1,$2,$3) ok', [...ids, state])
      )[0].ok
        ? state
        : 'stale';
    if (row.merchant !== merchant) return wait('unavailable');
    const order = Object.freeze({
      ...row,
      created_at: new Date(row.created_at).toISOString(),
    });
    const controller = new AbortController();
    let timer, evidence;
    try {
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Lookup expired')), timeoutMs);
      });
      const [receipt, approval] = await Promise.race([
        deadline,
        Promise.all([
          receiptFor(order.id, controller.signal),
          approvalFor(order.id, controller.signal),
        ]),
      ]);
      if (receipt == null || approval == null) return wait('pending');
      evidence = verify(order, receipt, approval);
      // Only use the UTR after both signatures and order bindings were verified.
      // The same deadline covers the two lookups and the store cross-check.

      const approved = await Promise.race([
        deadline,
        confirmReview(
          evidence,
          JSON.parse(receipt.body).utr,
          controller.signal,
        ),
      ]);
      if (approved !== true) return wait('pending');
    } catch {
      // Do not persist an adapter exception, packet or reference. Unsigned negative
      // responses cannot mark an order permanently failed.
      return wait('unavailable');
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
    // The network calls hold no database locks. Check the lease again while locking
    // the row and post in the same statement. An uncertain commit is never retried here.
    const [result] = await query(
      `with current_order as materialized (
    select id from aurum.payment_orders where id=$1 and lease=$2 and state='pending'
     and next_check>clock_timestamp() for update)
    select aurum.payment_post($3::jsonb) as outcome from current_order`,
      [...ids, JSON.stringify(evidence)],
    );
    return result?.outcome ?? 'stale';
  }
  return async function reconcile(batch = 5) {
    const claims = await query('select * from aurum.payment_claim($1)', [
      batch,
    ]);
    return Promise.all(claims.map(check));
  };
}

// A trusted offline importer can redeliver the exact signed pair after an unknown
// commit outcome. Never use this as an HTTP handler or trust a caller's player ID.
export function createReturnImporter({ db, settings }) {
  const verify = createProofVerifier(settings);
  return async function importReturn(orderId, receipt, approval) {
    const {
      rows: [order],
    } = await db.query(
      `select o.id,o.merchant,o.coins,o.created_at,p.code as player,
   r.id as "purchaseId" from aurum.payment_orders o join aurum.players p on o.owner_id=p.id
   join aurum.payment_receipts r on r.order_id=o.id and r.kind='purchase'
   where o.id=$1 and o.state in ('approved','refunded','reversed')`,
      [orderId],
    );
    if (!order) throw Error('Missing original purchase');
    const event = verify(
      { ...order, created_at: new Date(order.created_at).toISOString() },
      receipt,
      approval,
    );
    if (!['refund', 'reversal'].includes(event.kind))
      throw Error('Expected a return');
    const {
      rows: [result],
    } = await db.query('select aurum.payment_post($1::jsonb) outcome', [
      JSON.stringify(event),
    ]);
    return result.outcome;
  };
}
