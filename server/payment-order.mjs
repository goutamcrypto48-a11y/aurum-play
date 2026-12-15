// Disconnected order creation for an isolated trusted worker. No HTTP route or QR.
// verifySession must authenticate the token with the configured Supabase project,
// including issuer, audience, signature and lifetime. Never accept decoded client claims.
// transaction must wrap a single read-committed connection in BEGIN / COMMIT / ROLLBACK.
import { createHmac } from 'node:crypto';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const validId = value => typeof value === 'string' && uuid.test(value);
function orderId(key, user, nonce) {
  // Pin this independent key across restarts and retries. Scope client retry IDs
  // to the authenticated user. A different amount on retry must conflict.
  const b = createHmac('sha256', key)
    .update('aurum/order/v1\n' + user + '\n' + nonce).digest();
  b[6] = (b[6] & 15) | 128;
  b[8] = (b[8] & 63) | 128;
  return b.subarray(0, 16).toString('hex')
    .replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
}

export function createOrderIssuer(options) { return orderAction(options, false); }

// Bind only to a previously issued order. This action cannot issue an order,
// mark it paid, change a balance, accept a player ID or contact a gateway.
export function createReferenceRecorder(options) { return orderAction(options, true); }

function orderAction({ merchant, orderKey, verifySession, transaction, utrKey }, recording) {
  if (!validId(merchant) || !Buffer.isBuffer(orderKey) || orderKey.length !== 32 ||
      typeof verifySession !== 'function' || typeof transaction !== 'function')
    throw Error('Missing order configuration');
  const key = Buffer.from(orderKey);
  if(recording && (!Buffer.isBuffer(utrKey)||utrKey.length<32||key.equals(utrKey)))
    throw Error('Separate reference key required');
  const salt=recording?Buffer.from(utrKey):null;
  return async function issue(token, input) {
    if (!input || Object.getPrototypeOf(input) !== Object.prototype ||
        Object.keys(input).sort().join(',') !== (recording?'coins,requestId,utr':'coins,requestId'))
      throw Error('Invalid order');
    const { coins, requestId, utr } = input;
    if(recording && (typeof utr!=='string'||!/^\d{12}$/.test(utr)||utr==='000000000000'))
      throw Error('Invalid payment reference');
    if (!Number.isSafeInteger(coins) || coins < 200 || coins > 100000 || !validId(requestId))
      throw Error('Invalid order');
    if (typeof token !== 'string' || !token || token.length > 8192)
      throw Error('Verified session required');
    const { sub, session_id, is_anonymous, exp, aal, role } = (await verifySession(token)) ?? {};
    if (!validId(sub) || !validId(session_id) || is_anonymous !== false ||
        !['aal1','aal2'].includes(aal) || role !== 'authenticated' ||
        !Number.isSafeInteger(exp) || exp <= Date.now() / 1000)
      throw Error('Verified session required');
    const id = orderId(key, sub, requestId);
    const digest=recording?createHmac('sha256',salt).update('aurum/utr/v1\n'+utr).digest('hex'):null;
    return transaction(async tx => {
      await tx.query("set local lock_timeout='2s'");
      if(recording){
        // Lock the order before the player, consistent with settlement and review.
        const found=await tx.query('select id from aurum.payment_orders where id=$1 and owner_id=$2 and merchant=$3 and coins=$4 for update',[id,sub,merchant,coins]);
        if(!found.rows.length)throw Error('Original order unavailable');
      }
      // Serialize the quota and the insert. Recheck session and expiry after the lock.
      await tx.query('select id from aurum.players where id=$1 for update', [sub]);
      const { rows: [player] } = await tx.query(`
        select p.code from aurum.players p join auth.users u on u.id=p.id
        join auth.sessions s on s.user_id=p.id
        where p.id=$1 and s.id=$2 and not p.suspended and p.closed_at is null
          and (p.excluded_until is null or p.excluded_until<=clock_timestamp())
          and not u.is_anonymous and u.email_confirmed_at is not null
          and (u.banned_until is null or u.banned_until<=clock_timestamp())
          and (s.not_after is null or s.not_after>clock_timestamp())
          and to_timestamp($3)>clock_timestamp()
          and ($4='aal2' or not exists(select from auth.mfa_factors where user_id=p.id and status='verified'))
          and not exists(select from aurum.staff where id=p.id)
        for share of u,s`, [sub,session_id,exp,aal]);
      if (!player) throw Error('Verified session required');
      if(recording){
        await tx.query(`insert into aurum.order_references(order_id,digest)
          select id,$2 from aurum.payment_orders where id=$1 and state='pending'
            and not exists(select from aurum.payment_receipts where utr_digest=$2)
          on conflict do nothing`,[id,digest]);
        const {rows:[bound]}=await tx.query(`select o.id,o.state,true as reference_received
          from aurum.payment_orders o join aurum.order_references r on r.order_id=o.id
          where o.id=$1 and r.digest=$2`,[id,digest]);
        if(!bound)throw Error('Payment reference unavailable');
        return Object.freeze(bound);
      }
      const { rows: [limits] } = await tx.query(`
        select exists(select from aurum.payment_orders where owner_id=$1 and id=$2) as retry,
        exists(select from aurum.payment_orders where owner_id=$1 and state='pending') as pending,
        (select count(*) from aurum.payment_orders where owner_id=$1
          and created_at>clock_timestamp()-interval '1 hour') as recent`, [sub,id]);
      if (!limits.retry && (limits.pending || Number(limits.recent) >= 5))
        throw Error('Check payment history before retrying');
      await tx.query('select aurum.payment_open($1,$2,$3,$4)', [id,player.code,merchant,coins]);
      const { rows: [result] } = await tx.query(
        'select id,coins,paise,state from aurum.payment_orders where id=$1 and owner_id=$2',
        [id,sub]);
      if (!result) throw Error('Order unavailable');
      return Object.freeze(result);
    });
  };
}
