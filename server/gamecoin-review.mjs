// Server-only. No live configuration, web handler or schedule is installed.
// The authenticated store review is additional evidence. Never import GET entries.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReconciler } from './payment-reconciliation.mjs';
const hex = /^[a-f0-9]{64}$/;
const endpoint =
  'https://project--2f5ada3a-c73e-4598-a9b6-824bab46b78e.lovable.app/api/public/game/coins';
export function createGamecoinReconciler({
  db,
  settings,
  receiptFor,
  approvalFor,
  reviewKey,
  transport = fetch,
  timeoutMs,
}) {
  if (
    typeof reviewKey !== 'string' ||
    !hex.test(reviewKey) ||
    Buffer.from(reviewKey, 'hex').equals(settings.utrKey)
  )
    throw Error('Independent review key required');
  const sign = (purpose, data) =>
    createHmac('sha256', Buffer.from(reviewKey, 'hex'))
      .update('aurum/store/v1/' + purpose + '\n' + data)
      .digest();
  return createReconciler({
    db,
    settings,
    receiptFor,
    approvalFor,
    timeoutMs,
    async confirmReview(event, utr, signal) {
      const {
        merchant,
        order_id: order,
        approval_id: id,
        player,
        coins,
      } = event;
      const nonce = randomBytes(32).toString('hex'),
        stamp = String(Date.now());
      const challenge = [merchant, id, order, nonce, stamp].join('\n');
      const reply = await transport(endpoint, {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        credentials: 'omit',
        signal,
        headers: {
          'x-aurum-review': id,
          'x-aurum-order': order,
          'x-aurum-nonce': nonce,
          'x-aurum-time': stamp,
          'x-aurum-auth': sign('request', challenge).toString('hex'),
        },
      });
      if (reply.body) await reply.body.cancel();
      const proof = reply.headers.get('x-aurum-match');
      if (reply.status === 409) return false;
      if (
        reply.status !== 204 ||
        reply.redirected ||
        !proof ||
        !hex.test(proof) ||
        !timingSafeEqual(
          sign('response', [challenge, player, coins, utr].join('\n')),
          Buffer.from(proof, 'hex'),
        )
      )
        throw Error('Store review unavailable');
      return true;
    },
  });
}
