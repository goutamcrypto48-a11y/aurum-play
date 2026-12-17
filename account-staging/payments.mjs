// Payment inquiries open separately. The pack picker does not initiate payment.
import { esc, card, metric, when, checkoutNotice } from './shared.mjs';
const states = new Map([
  ['pending', 'Pending verification'],
  ['approved', 'Approved'],
  ['rejected', 'Rejected'],
  ['failed', 'Failed'],
  ['refunded', 'Refunded'],
  ['reversed', 'Reversed'],
]);
const labels = new Map([
  ...states,
  ['complete', 'Session completed'],
  ['open', 'Session open'],
  ['duplicate', 'Duplicate blocked'],
  ['unavailable', 'Verification delayed'],
  ['review', 'Review required'],
]);
const messages = {
  pending: 'No coins issued. Do not pay again while verification is pending.',
  approved: 'Purchased coins were issued to this account.',
  rejected: 'Verification was rejected. No coins were issued.',
  failed: 'The payment failed. No coins were issued.',
  refunded: 'A full refund was recorded against the original purchase.',
  reversed: 'The original purchase was reversed.',
  duplicate: 'The duplicate entry did not issue coins.',
  unavailable:
    'Receipt confirmation could not be completed. The order is still pending.',
  review:
    'The retry limit was reached. Check the original order before further processing.',
};
export const paymentState = (s) => labels.get(s) || 'Status unavailable';
export function quantity(text) {
  if (!/^[1-9][0-9]{2,5}$/.test(text)) return null;
  const n = Number(text);
  return n >= 200 && n <= 100000 ? n : null;
}
function price(n) {
  return '₹' + n.toLocaleString('en-IN');
}
const orderPicker = () =>
  card(
    'UPI · Choose a coin pack',
    `
 <p class="pay-note">Choose a pack or enter your own quantity. You can review the total before opening UPI.</p>
 <div class="row pack-picker">${[200, 500, 1000, 2000].map((n) => '<button type="button" class="secondary" data-pack="' + n + '">' + n + ' coins</button>').join('')}</div>
 <label>Number of coins<input id="coin-count" inputmode="numeric" maxlength="6" value="200" aria-describedby="coin-estimate"></label>
 <output id="coin-estimate" aria-live="polite"></output>
 <small>Minimum 200 · Maximum 1,00,000 · ₹1 per coin. </small>
 <button type="button" id="upi-review">Review UPI order</button>
 <details><summary>How credits work</summary><p>Coins give fixed-price access to optional skill content. Purchased coins are issued only after actual payment verification and approval. No transfer, wagering, withdrawal or Compound use.</p></details>`,
  );
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
// Only a fresh player UPI read can describe checkout. History is always read-only.
export function checkoutState(snapshot) {
  if (typeof snapshot?.enabled !== 'boolean') return {status:'unknown'};
  const o=snapshot.order;
  if (o===null) return {status:snapshot.enabled?'ready':'paused'};
  if (o?.state!=='pending' || typeof o.received!=='boolean' || !uuid.test(o.id) ||
      !Number.isSafeInteger(o.coins) || quantity(String(o.coins))!==o.coins)
    return {status:'unknown'};
  // Never retain payee data, payment links or references in the picker.
  return {status:'pending', id:o.id, coins:o.coins};
}
export function checkoutView(d,query,history) {
  return d.staff===false && !history && d.section==='orders' && d.filter==='all' && !query.before;
}
function checkoutPanel(checkout,locale) {
  if (checkout?.status==='ready') return orderPicker();
  const hi=locale==='hi';
  if (checkout?.status==='pending') {
    return card(hi?'मौजूदा UPI ऑर्डर':'Existing UPI order',
      '<p role="status">'+(hi?'इस ऑर्डर की स्थिति देखें। दोबारा पैसे न भेजें।':'Check this order before starting another. Don’t pay twice.')+
      '</p><button id="upi-resume" type="button">'+(hi?'ऑर्डर देखें':'View existing order')+'</button>');
  }
  return card(hi?'UPI QR से खरीदारी':'UPI QR checkout',
    checkoutNotice(locale,checkout?.status!=='paused')+
    '<button type="button" class="secondary" id="upi-recheck">'+(hi?'दोबारा जाँचें':'Check again')+'</button>');
}
const refundLabels=new Map([['requested','Refund request received'],['reviewing','Under review'],['declined','Request declined'],['refund_recorded','Refund recorded against original purchase']]);
export function validRefundRecord(r){
 if(r.refund_eligible!==undefined&&typeof r.refund_eligible!=='boolean')return false;
 if(r.refund_eligible===true&&(r.state!=='approved'||!uuid.test(r.purchase_id)||r.refund_case!=null))return false;
 const f=r.refund_case;
 if(f==null)return true;
 return typeof f==='object'&&refundLabels.has(f.status)&&
   typeof f.reason==='string'&&f.reason.length>=5&&f.reason.length<=220&&
   (f.note===null||(typeof f.note==='string'&&f.note.length>=5&&f.note.length<=220))&&
   Number.isFinite(Date.parse(f.requested_at))&&Number.isFinite(Date.parse(f.updated_at))&&
   (f.status!=='refund_recorded'||(r.state==='refunded'&&uuid.test(r.return_id)));
}
export function refundCasePanel(r,staff=false,canAct=true){
 if(!uuid.test(r.id)||!validRefundRecord(r))return '';
 const f=r.refund_case;
 const reason='<label>Reason (no UTR, PIN, OTP or bank details)<textarea name="reason" required minlength="5" maxlength="220" rows="3"></textarea></label>';
 if(!f){
   if(staff||!canAct||r.refund_eligible!==true)return '';
   return '<details class="refund-case"><summary>Request refund of original purchase</summary><p>Request a review of this verified purchase only. This is not a withdrawal and does not send money. Refund eligibility depends on the original purchase and verified payment record.</p><form data-refund="request" data-id="'+esc(r.id)+'">'+reason+'<button>Submit refund request</button></form></details>';
 }
 const label=refundLabels.get(f.status);
 const actions=staff&&canAct&&['requested','reviewing'].includes(f.status)&&r.state!=='refunded'
   ?'<form data-refund="review" data-id="'+esc(r.id)+'"><label>Review decision<select name="status" required>'+ (f.status==='requested'?'<option value="reviewing">Start review</option>':'')+'<option value="declined">Decline request</option></select></label>'+reason+'<small>This records a review only. It does not refund money or change balances.</small><button>Save review</button></form>':'';
 return '<section class="refund-case"><b>'+esc(label)+'</b><p>'+esc(f.reason)+'</p><small>Requested '+when(f.requested_at)+'</small>'+(f.note?'<p>Review response: '+esc(f.note)+'</p>':'')+(f.status!=='refund_recorded'?'<p>No refund is confirmed by this request status.</p>':'<p>A verified refund record exists for the original order.</p>')+actions+'</section>';
}
export function validateHistory(d, staff, query) {
  const section = query.section || 'orders';
  if (
    d?.staff !== staff ||
    d.enabled !== false ||
    d.section !== section ||
    d.filter !== (query.filter || 'all') ||
    !Array.isArray(d.rows) ||
    d.rows.length > 26 ||
    (!staff && (section === 'alerts' || d.summary !== null)) ||
    !['orders', 'usage', 'alerts'].includes(section)
  )
    return false;
  if (
    staff &&
    [
      'pending',
      'approved',
      'returns',
      'unresolved',
      'duplicates',
      'ledger_net',
      'difference',
    ].some((k) => !Number.isSafeInteger(d.summary?.[k]))
  )
    return false;
  return d.rows.every((r) => {
    if (
      !uuid.test(r?.id) ||
      !Number.isFinite(Date.parse(r.at)) ||
      (staff ? !uuid.test(r.player) : r.player !== null)
    )
      return false;
    if (section === 'usage')
      return ['complete', 'open'].includes(r.state) && r.coins === -1;
    if (section === 'alerts')
      return (
        ['duplicate', 'unavailable', 'review'].includes(r.state) &&
        uuid.test(r.order_id)
      );
    const paid = ['approved', 'refunded', 'reversed'].includes(r.state),
      returned = ['refunded', 'reversed'].includes(r.state);
    return (
      states.has(r.state) && validRefundRecord(r) &&
      (d.filter === 'all' || r.state === d.filter) &&
      Number.isSafeInteger(r.coins) &&
      r.coins >= 200 &&
      r.coins <= 100000 &&
      r.paise === 100 * r.coins &&
      (paid ? uuid.test(r.purchase_id) : r.purchase_id === null) &&
      (returned ? uuid.test(r.return_id) : r.return_id === null)
    );
  });
}
export function downloadRows(d) {
  const fields = [
    'id',
    'state',
    'at',
    'player',
    'coins',
    'paise',
    'order_id',
    'purchase_id',
    'return_id',
    'checks',
  ];
  const cell = (v) => {
    const s = String(v ?? '');
    return (
      '"' +
      (/^[\s=+@-]/.test(s) && typeof v !== 'number' ? "'" : '') +
      s.replaceAll('"', '""') +
      '"'
    );
  };
  return [
    fields.join(','),
    ...d.rows.slice(0, 25).map((r) => fields.map((k) => cell(r[k])).join(',')),
  ].join('\r\n');
}
function directText(r){
 const label={advance:'Provisional coins added. Awaiting manual review.',deferred:'Awaiting manual review. No coins added.',confirm:'Merchant confirmed receipt.',reject:'Rejected. Any provisional coins were removed.',revoke:'Payment reversed. The original credit was removed.'};
 return (label[r.audit]||'Check order status.')+' · UTR ending '+esc(r.ending);
}
function reviewForm(r){
 if(!['approved','pending'].includes(r.state))return '';
 const form=(act,label)=>'<details><summary>'+label+'</summary><form data-direct="'+act+'" data-id="'+esc(r.id)+'">'+
  (act==='confirm'?'<label>Full UTR from the matching bank credit<input name="utr" required autocomplete="off" inputmode="numeric" pattern="[0-9]{12}" maxlength="12"></label>':'<p>This action removes any credited coins and blocks future instant credits.</p>')+
  '<label>Review reason (omit UTR)<input name="reason" required minlength="5" maxlength="220"></label><label class="check"><input type="checkbox" required> I checked this order, amount and receiving statement.</label><button>Record '+act+'</button></form></details>';
 return r.state==='approved'?form('revoke','Revoke credited coins'):form('confirm','Confirm received payment')+form('reject','Reject UTR');
}
export function showPayments(root, d, query, navigate, previous, review, audit, refund, options={}) {
  const { section, filter, staff, summary: s } = d;
  const entries = d.rows.slice(0, 25);
  const buttons = [
    ['orders', 'Orders'],
    ['usage', 'Coin usage'],
    ...(staff ? [['alerts', 'Alerts']] : []),
  ];
  const tabs = buttons
    .map(
      ([v, label]) =>
        '<button data-kind="' +
        v +
        '" class="' +
        (section === v ? '' : 'secondary') +
        '" aria-pressed="' +
        (section === v) +
        '">' +
        label +
        '</button>',
    )
    .join('');
  const filters =
    section !== 'orders'
      ? ''
      : '<label>Payment status<select id="order-state">' +
        [['all', 'All statuses'], ...states]
          .map(
            ([v, label]) =>
              '<option value="' +
              v +
              '" ' +
              (v === filter ? 'selected' : '') +
              '>' +
              label +
              '</option>',
          )
          .join('') +
        '</select></label>';
  const totals = staff
    ? card(
        'Reconciliation',
        `<p>Recorded orders and ledger entries. Direct UPI decisions require a check against the receiving account.</p>
 <div class="metrics">${[
   ['Pending', s.pending],
   ['Provisional coins', s.provisional??0],
   ['Delayed', s.unresolved],
   ['Approved', s.approved],
   ['Refunds & reversals', s.returns],
   ['Duplicate alerts', s.duplicates],
   ['Net issued coins', s.ledger_net],
   ['Order / ledger difference', s.difference],
 ]
   .map(([label, n]) => metric(label, n.toLocaleString('en-IN')))
   .join('')}</div>
 ${s.difference !== 0 ? '<p role="alert">Order totals differ from the purchased ledger. Investigate before enabling any processing.</p>' : ''}`,
      )
    : '';
  const rows = entries
    .map(
      (
        r,
      ) => `<article class="payment-line"><div class="row"><b>${paymentState(r.state)}</b>
 ${section === 'alerts' ? '' : '<strong>' + r.coins.toLocaleString('en-IN') + ' coins' + (section === 'orders' ? ' · ' + price(r.paise / 100) : '') + '</strong>'}</div>
 <small>${when(r.at)}</small><p>${section === 'usage' ? 'Extended Sum Sprint · fixed access fee' : r.direct?directText(r):messages[r.state]}</p>
 ${r.direct&&staff&&audit?reviewForm(r):''}
 ${!r.direct&&r.state==='pending'&&r.reference_received===true?'<p>Reference received. Waiting for independent confirmation.</p>':''}
 ${r.held===true?'<p role="status"><b>Under review</b> · Coins from this order are unavailable. Contact support with your order ID.</p>':''}
 ${staff && review && !r.direct && section==='orders' && r.state==='approved' && Number.isSafeInteger(r.review_revision)?
   '<details><summary>'+(r.held?'Release order hold':'Hold purchased coins')+'</summary><p>This affects only the original purchase. It cannot post a refund or change free points.</p>'+
   '<form data-order="'+esc(r.id)+'"><label>Audit reason<input name="reason" required minlength="5" maxlength="220"></label><button>Confirm '+(r.held?'release':'hold')+'</button></form></details>':''}
 ${r.delayed ? '<p>Confirmation is delayed. Contact support with the order ID if needed.</p>' : ''}
 ${section==='orders'?refundCasePanel(r,staff,typeof refund==='function'):''}
 <details><summary>Record details</summary>
 <p>${section === 'usage' ? 'Session' : 'Order'} · ${esc(r.order_id || r.id)}</p>
 ${staff ? '<p>Player · ' + esc(r.player) + '</p>' : ''}
 ${r.purchase_id ? '<p>Original purchase · ' + esc(r.purchase_id) + '</p>' : ''}
 ${r.return_id ? '<p>Return · ' + esc(r.return_id) + '</p>' : ''}
 ${r.updated_at ? '<small>Updated ' + when(r.updated_at) + '</small>' : ''}</details></article>`,
    )
    .join('');
  const empty =
    section === 'alerts'
      ? 'No payment alerts.'
      : section === 'usage'
        ? 'No purchased coins spent.'
        : filter === 'all'
          ? 'No payment orders recorded.'
          : 'No orders with this status.';
  root.innerHTML =
    (checkoutView(d,query,options.history) ? checkoutPanel(options.checkout,options.locale) : '') +
    card(staff?'UPI inquiries':'Already paid?',
     '<button id="report-utr">'+(staff?'Review UTR reports':'Report UTR')+'</button><p>For older transfers without an order. Submit a new UTR on its own UPI order.</p>') +
    totals +
    card(
      staff ? 'Payment activity' : 'Your payment activity',
      `<div class="row">${tabs}</div>${filters}
 <div class="row"><button class="secondary" id="pay-refresh">Refresh history</button>
 ${staff && entries.length ? '<button id="pay-export">Export current page</button>' : ''}</div>
 ${rows || '<p class="note">' + empty + '</p>'}<div class="row">
 ${previous ? '<button id="pay-newer">Newer</button>' : ''}${d.rows.length > 25 ? '<button id="pay-older">Older</button>' : ''}
 </div>${staff ? '<button data-return="Settlements" class="secondary">Settlement ledger</button>' : '<button data-return="Wallet" class="secondary">Back to wallet</button>'}`,
    );
  if(refund)for(const form of root.querySelectorAll('form[data-refund]')){
    let last,key;
    form.onsubmit=e=>{
      e.preventDefault();
      const input=form.elements.reason,reason=input.value.trim();
      input.setCustomValidity(reason.length<5||reason.length>220||/[0-9]{12}/.test(reason)?'Enter a reason, without full payment references.':'');
      input.oninput=()=>input.setCustomValidity('');
      if(!input.reportValidity())return;
      const act=form.dataset.refund,payload={id:form.dataset.id,reason,...(act==='review'?{status:form.elements.status.value}:{})};
      const fingerprint=JSON.stringify([act,payload]);
      if(fingerprint!==last){key=crypto.randomUUID();last=fingerprint;}
      refund(act,payload,key);
    };
  }
  if(staff&&audit)for(const f of root.querySelectorAll('form[data-direct]')){
   const key=crypto.randomUUID();
   f.onsubmit=e=>{
    e.preventDefault();
    audit(f.dataset.direct,{id:f.dataset.id,...Object.fromEntries(new FormData(f))},key);
   };
  }
  if(staff && review)for(const form of root.querySelectorAll('form[data-order]')){
    const row=entries.find(x=>x.id===form.dataset.order);
    let last, key;
    form.onsubmit=e=>{
      e.preventDefault();
      const reason=form.elements.reason.value.trim();
      if(reason!==last){key=crypto.randomUUID();last=reason}
      review(row.held?'release':'hold',{order_id:row.id,purchase_id:row.purchase_id,
        code:row.player,revision:row.review_revision,reason},key);
    };
  }
  if(staff && section==='orders' && entries.length){
    const page=root.firstElementChild;
    import('./statement.mjs').then(({statementPanel})=>{
      if(page?.isConnected && page===root.firstElementChild)statementPanel(root,entries);
    }).catch(()=>{if(page?.isConnected)page.append('Statement comparison unavailable. Refresh to retry.');});
  }
  const el = (id) => root.querySelector('#' + id);
  if (el('upi-recheck')) el('upi-recheck').onclick = () => navigate(query, 'refresh');
  if (el('coin-count')) {
    const input = el('coin-count'),
      update = () => {
        const n = quantity(input.value);
        input.setAttribute('aria-invalid', String(!n));
        el('upi-review').disabled = !n;
        el('coin-estimate').textContent = n
          ? 'Estimated amount · ' + price(n)
          : 'Enter 200 to 1,00,000 whole coins.';
        root
          .querySelectorAll('[data-pack]')
          .forEach((b) =>
            b.setAttribute(
              'aria-pressed',
              String(n === Number(b.dataset.pack)),
            ),
          );
      };
    input.oninput = update;
    root.querySelectorAll('[data-pack]').forEach(
      (b) =>
        (b.onclick = () => {
          input.value = b.dataset.pack;
          update();
        }),
    );
    update();
  }
  root
    .querySelectorAll('[data-kind]')
    .forEach(
      (b) => (b.onclick = () => navigate({ section: b.dataset.kind }, 'first')),
    );
  if (el('order-state'))
    el('order-state').onchange = (e) =>
      navigate({ section, filter: e.target.value }, 'first');
  el('pay-refresh').onclick = () => navigate(query, 'refresh');
  if (previous) el('pay-newer').onclick = () => navigate(previous, 'back');
  if (el('pay-older'))
    el('pay-older').onclick = () =>
      navigate({ section, filter, before: entries.at(-1).id }, 'next');
  if (el('pay-export'))
    el('pay-export').onclick = () => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(
        new Blob([downloadRows(d)], { type: 'text/csv' }),
      );
      link.download = 'aurum-' + section + '.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
}
