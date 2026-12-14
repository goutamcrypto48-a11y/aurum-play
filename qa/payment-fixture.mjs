// Ephemeral signing identities, used exclusively by disposable tests.
import {
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign,
  createHash,
} from 'node:crypto';
import { createProofVerifier } from '../server/payment-proof.mjs';
export const uid = randomUUID;
const bank = generateKeyPairSync('ed25519'),
  reviewer = generateKeyPairSync('ed25519');
const merchant = uid(),
  utrKey = randomBytes(32);
export const settings = {
  receiptPublicKey: bank.publicKey,
  approvalPublicKey: reviewer.publicKey,
  merchant,
  utrKey,
};
export const verify = createProofVerifier(settings);
let seq = 310000000000;
export const orderFor = (player, coins = 200) => ({
  merchant,
  id: uid(),
  player,
  coins,
  created_at: new Date().toISOString(),
});
export const seal = (
  value,
  purpose,
  signer = purpose === 'receipt' ? bank : reviewer,
) => {
  const body = typeof value === 'string' ? value : JSON.stringify(value);
  return {
    body,
    signature: sign(
      null,
      Buffer.from('aurum/v1/' + purpose + '\n' + body),
      signer.privateKey,
    ).toString('base64url'),
  };
};
export function packets(o, receipt = {}, approval = {}) {
  const r = seal(
    {
      receipt_id: uid(),
      settlement_id: uid(),
      order_id: o.id,
      merchant,
      currency: 'INR',
      paise: o.coins * 100,
      kind: 'purchase',
      original_id: null,
      utr: String(++seq),
      received_at: new Date().toISOString(),
      state: 'settled',
      ...receipt,
    },
    'receipt',
  );
  const a = seal(
    {
      approval_id: uid(),
      id: uid(),
      order_id: o.id,
      receipt_sha256: createHash('sha256').update(r.body).digest('hex'),
      player: o.player,
      coins: o.coins,
      approved_at: new Date().toISOString(),
      state: 'approved',
      ...approval,
    },
    'approval',
  );
  return [r, a];
}
export const proof = (o, r, a) => verify(o, ...packets(o, r, a));
export const openOrder = (db, o) =>
  db.query('select aurum.payment_open($1,$2,$3,$4)', [
    o.id,
    o.player,
    o.merchant,
    o.coins,
  ]);
export const post = async (db, e) =>
  (await db.query('select aurum.payment_post($1) outcome', [JSON.stringify(e)]))
    .rows[0].outcome;
