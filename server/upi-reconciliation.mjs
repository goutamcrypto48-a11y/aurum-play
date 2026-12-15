// Server only. Bind two independently signed proofs to the authenticated
// checkout. No browser RPC accepts receipt bodies or approval decisions.
import {createReconciler} from './payment-reconciliation.mjs';

export function createUpiReconciler({db,settings,receiptFor,approvalFor,timeoutMs}){
 return createReconciler({
  db,settings,receiptFor,approvalFor,timeoutMs,
  async confirmReview(event){
   if(event.kind!=='purchase')return false;
   const {rows}=await db.query(`
    select 1 from aurum.upi_checkout c
    join aurum.order_references r on r.order_id=c.order_id
    join aurum.payment_orders o on o.id=c.order_id and o.owner_id=c.actor
    join aurum.players p on p.id=c.actor
    where c.order_id=$1 and c.merchant=$2 and o.merchant=c.merchant
      and p.code=$3 and o.coins=$4 and o.paise=$5 and r.digest=$6
      and o.state='pending' and not p.suspended and p.closed_at is null
      and not exists(select from aurum.staff where id=c.actor)`,
    [event.order_id,event.merchant,event.player,event.coins,event.paise,event.utr_digest]);
   return rows.length===1;
  },
 });
}
