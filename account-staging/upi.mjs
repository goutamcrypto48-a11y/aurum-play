// Adapted from GameCoin Gateway cd4334a (src/lib/coins.ts and src/routes/index.tsx).
// Never use a device id, query-string payee or client-supplied player.
import {esc,card} from './shared.mjs';
import {quantity,paymentState} from './payments.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const amount=n=>'₹'+n.toLocaleString('en-IN');
const validCoins=n=>Number.isSafeInteger(n)&&quantity(String(n))===n;
export function buildUpiLink(o){
 if(!uuid.test(o?.id)||o.state!=='pending'||o.received!==false||!validCoins(o.coins)||
    !/^[a-zA-Z0-9._-]{2,100}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(o.upiId)||
    typeof o.payeeName!=='string'||!o.payeeName.trim()||o.payeeName.length>80||/[\x00-\x1f]/.test(o.payeeName))
  throw Error('Payment details unavailable. Do not pay.');
 const parts=['pa='+o.upiId,'pn='+encodeURIComponent(o.payeeName),'am='+o.coins.toFixed(2),
  'cu=INR','tr='+o.id.replaceAll('-',''),'tn='+encodeURIComponent('Aurum '+o.id)];
 return 'upi://pay?'+parts.join('&');
}
async function draw(canvas,link){
 const {matrix}=await import('./upi-qr.mjs');
 const {size,data}=matrix(link);
 const scale=8;
 canvas.width=canvas.height=(size+8)*scale;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#000';
 for(let i=0;i<data.length;i++)if(data[i])ctx.fillRect(((i%size)+4)*scale,(Math.floor(i/size)+4)*scale,scale,scale);
 canvas.hidden=false;
}
export function showUpi(root,snapshot,selected,send,back){
 const o=snapshot?.order,enabled=snapshot?.enabled;
 if(typeof enabled!=='boolean'||(o!==null&&(!uuid.test(o?.id)||!validCoins(o.coins)||typeof o.received!=='boolean'||
  !['pending','approved','rejected','failed','refunded','reversed'].includes(o.state)))||!validCoins(selected))
  throw Error('Order details unavailable. Please refresh your wallet.');
 const coins=o?.coins??selected,waiting=o?.state==='pending'&&!o.received;
 const link=waiting&&enabled?buildUpiLink(o):null;
 const policy=snapshot.direct?(snapshot.blocked?'Your transfers require manual review before coins are added.':'Coins are provisional until the merchant checks your payment. A rejected transfer reverses the credit and disables future instant credit.'):'Coins appear after payment verification and approval.';
 const note='<p role="status" class="pay-note">UPI checkout is unavailable. Do not send money.</p>';
 let body='<div class="metrics"><div><small>Purchased coins</small><strong>'+coins.toLocaleString('en-IN')+'</strong></div>'+
  '<div><small>Order total</small><strong>'+amount(coins)+'</strong></div></div>';
 if(o)body+='<p class="upi-id">Order '+esc(o.id)+'</p>';
 if(!o){
  body+='<p>₹1 per coin · Fixed-price skill content only. No transfers, wagers or cash value.</p><p>'+policy+'</p>'+
   (enabled?'<button id="upi-open">Continue to UPI</button>':note);
 }else if(waiting){
  body+=link?'<div class="upi-pay"><p>Check the recipient and amount before paying once.</p>'+
   '<b>'+esc(o.payeeName)+'</b><small>'+esc(o.upiId)+'</small>'+
   '<canvas hidden role="img" aria-label="Scan to pay '+amount(coins)+' by UPI"></canvas>'+
   '<a href="'+esc(link)+'">Open UPI app · '+amount(coins)+'</a></div>':note;
  body+='<form id="upi-proof"><label>UTR from this payment<input required name="utr" inputmode="numeric" autocomplete="off" maxlength="12" pattern="[0-9]{12}" placeholder="12 digits"></label>'+
   '<p>After paying, enter the UTR once. '+policy+'</p>'+
   '<button>Submit UTR</button></form><details><summary>Cancel unpaid order</summary>'+
   '<p>Only cancel if you have not sent money.</p><button class="secondary" id="upi-cancel">I have not paid · Cancel order</button></details>';
 }else{
  body+='<h3 role="status">'+esc(paymentState(o.state))+'</h3>';
  if(o.state==='pending')body+='<p>UTR received. Do not pay again.</p><p>'+(o.audit==='advance'?coins.toLocaleString('en-IN')+' provisional coins added. Check Wallet for your updated balance.':policy)+'</p>';
 }
 body+='<div class="row"><button class="secondary" id="upi-back">Payment history</button>'+
   (o?.state==='pending'?'<button id="upi-status">Refresh status</button>':'')+'</div>';
 root.innerHTML=card(o?'UPI order':'Review UPI order',body);
 const find=s=>root.querySelector(s);
 find('#upi-back').onclick=back;
 const k=crypto.randomUUID();
 if(find('#upi-open'))find('#upi-open').onclick=()=>send('open',{coins},k);
 if(find('#upi-status'))find('#upi-status').onclick=()=>send('read',{});
 if(waiting){
  find('#upi-cancel').onclick=()=>send('cancel',{id:o.id},k);
  find('#upi-proof').onsubmit=e=>{
   e.preventDefault();
   const input=e.currentTarget.elements.utr;
   input.setCustomValidity(/^0{12}$/.test(input.value)?'Check the reference on your receipt.':'');
   input.oninput=()=>input.setCustomValidity('');
   if(input.reportValidity())send('submit',{id:o.id,utr:input.value},k);
  };
  if(link){
   const canvas=find('canvas');
   draw(canvas,link).catch(()=>canvas.replaceWith('QR unavailable. Use the UPI app link.'));
  }
 }
 root.scrollIntoView({block:'start'});
}
