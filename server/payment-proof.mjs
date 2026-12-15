// Offline reference contract only. No network, credentials, SDK, or public endpoint.
// Keys and merchant/order records must be supplied by a trusted server, never a request.
import { createHmac, createHash, verify, KeyObject } from 'node:crypto';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function requireValid(ok) {
  if (!ok) throw Error('Unverified payment evidence');
}
const exact = (v, keys) =>
  v &&
  Object.getPrototypeOf(v) === Object.prototype &&
  Object.keys(v).sort().join(',') === keys.slice().sort().join(',');
function authenticate(packet, key, purpose) {
  requireValid(
    exact(packet, ['body', 'signature']) &&
      typeof packet.body === 'string' &&
      Buffer.byteLength(packet.body) <= 4096 &&
      typeof packet.signature === 'string' &&
      /^[A-Za-z0-9_-]{86}$/.test(packet.signature),
  );
  const signature = Buffer.from(packet.signature, 'base64url');
  requireValid(
    signature.toString('base64url') === packet.signature &&
      verify(
        null,
        Buffer.from('aurum/v1/' + purpose + '\n' + packet.body),
        key,
        signature,
      ),
  );
  let value;
  try {
    value = JSON.parse(packet.body);
  } catch {
    requireValid(false);
  }
  // Canonical compact JSON prevents duplicate keys and ambiguous amounts.
  requireValid(JSON.stringify(value) === packet.body);
  return value;
}
export function createProofVerifier({
  receiptPublicKey,
  approvalPublicKey,
  utrKey,
  merchant,
}) {
  const keys = [receiptPublicKey, approvalPublicKey];
  requireValid(
    keys.every(
      (k) =>
        k instanceof KeyObject &&
        k.type === 'public' &&
        k.asymmetricKeyType === 'ed25519',
    ) &&
      !receiptPublicKey.equals(approvalPublicKey) &&
      Buffer.isBuffer(utrKey) &&
      utrKey.length >= 32 &&
      uuid.test(merchant),
  );
  const privateSalt = Buffer.from(utrKey);
  return (order, receiptPacket, approvalPacket) => {
    const receipt = authenticate(receiptPacket, receiptPublicKey, 'receipt');
    const approval = authenticate(
      approvalPacket,
      approvalPublicKey,
      'approval',
    );
    requireValid(
      exact(receipt, [
        'receipt_id',
        'settlement_id',
        'order_id',
        'merchant',
        'currency',
        'paise',
        'kind',
        'original_id',
        'utr',
        'received_at',
        'state',
      ]) &&
        exact(approval, [
          'approval_id',
          'id',
          'order_id',
          'receipt_sha256',
          'player',
          'coins',
          'approved_at',
          'state',
        ]),
    );
    requireValid(
      [
        receipt.receipt_id,
        receipt.settlement_id,
        receipt.order_id,
        approval.approval_id,
        approval.id,
        approval.player,
      ].every((v) => typeof v === 'string' && uuid.test(v)),
    );
    requireValid(
      approval.receipt_sha256 ===
        createHash('sha256').update(receiptPacket.body).digest('hex') &&
        receipt.merchant === merchant &&
        order.merchant === merchant &&
        receipt.order_id === order.id &&
        approval.order_id === order.id &&
        approval.player === order.player &&
        receipt.state === 'settled' &&
        approval.state === 'approved' &&
        receipt.currency === 'INR' &&
        Number.isSafeInteger(order.coins) &&
        order.coins >= 200 &&
        order.coins <= 100000 &&
        approval.coins === order.coins &&
        receipt.paise === order.coins * 100,
    );
    requireValid(
      receipt.kind === 'purchase'
        ? receipt.original_id === null && order.purchaseId == null
        : ['refund', 'reversal'].includes(receipt.kind) &&
            uuid.test(receipt.original_id) &&
            receipt.original_id === order.purchaseId,
    );
    requireValid(
      typeof receipt.utr === 'string' &&
        /^[0-9]{12}$/.test(receipt.utr) &&
        receipt.utr !== '000000000000',
    );
    const at = [order.created_at, receipt.received_at, approval.approved_at];
    requireValid(
      at.every(
        (v) =>
          typeof v === 'string' &&
          Number.isFinite(Date.parse(v)) &&
          new Date(v).toISOString() === v,
      ),
    );
    requireValid(
      at[0] <= at[1] &&
        at[1] <= at[2] &&
        Date.parse(at[2]) <= Date.now() + 5000,
    );
    return Object.freeze({
      id: approval.id,
      order_id: order.id,
      player: order.player,
      merchant,
      kind: receipt.kind,
      receipt_id: receipt.receipt_id,
      approval_id: approval.approval_id,
      settlement_id: receipt.settlement_id,
      status: approval.state,
      receipt_status: receipt.state,
      currency: receipt.currency,
      coins: approval.coins,
      paise: receipt.paise,
      approved_at: approval.approved_at,
      received_at: receipt.received_at,
      original_id: receipt.original_id,
      utr_digest: createHmac('sha256', privateSalt)
        .update('aurum/utr/v1\n' + receipt.utr)
        .digest('hex'),
    });
  };
}
