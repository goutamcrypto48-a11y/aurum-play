// A prior payment inquiry is separate from checkout and the purchased ledger.
import {card,esc,when} from './shared.mjs';
const labels=new Map([
  ['pending','Awaiting review'],
  ['matched','Reference matched · payment not verified'],
  ['not_found','Reference not found · contact support'],
]);
const field=label=>`<label>${label}
<input type="text" name="utr" inputmode="numeric" autocomplete="off" spellcheck="false"
  required pattern="[0-9]{12}" minlength="12" placeholder="12 digits" aria-label="${label}"></label>`;
const submitForm=`<form data-utr="submit" autocomplete="off">
 <p>Already paid? Enter the UPI reference from your completed transaction. Do not send money again.</p>
 ${field('UPI reference (UTR)')}
 <small>Never enter a PIN or OTP. We keep a private fingerprint and the last four digits for review. Staff review is paused until administrator setup.</small>
 <button type="submit">Submit UTR</button>
 </form>`;
function record(r,staff){
 const check=staff&&r.result==='pending'?`<details><summary>Check receiver statement</summary>
 <p>Use the receiving bank record. Matching the number alone cannot verify the sender, amount or settlement.</p>
 <form data-utr="matched" data-id="${esc(r.id)}" autocomplete="off">
 ${field('UTR from receiver statement')}<button>Compare reference</button></form>
 <form data-utr="not_found" data-id="${esc(r.id)}">
 <label><input type="checkbox" required> I checked the receiving account and found no matching record.</label>
 <button class="secondary">Mark not found</button></form></details>`:'';
 return `<article class="payment-line"><b>UTR •••• ${esc(r.ending)}</b>
 <p>${labels.get(r.result)}</p><small>${when(r.at)}</small>
 ${staff?'<p>Player · '+esc(r.player)+'</p>':''}
 <details><summary>Report ID</summary><p>${esc(r.id)}</p></details>${check}</article>`;
}
export function showInquiries(root,d,staff,send,back,page,prior,notice){
 if(d.staff!==staff)throw Error('Incorrect account scope.');
 const rows=d.rows.slice(0,25);
 root.innerHTML=card(staff?'UTR review':'Report a previous UPI payment',
  `<button class="secondary" id="utr-back">Back to payments</button>
   <p class="pay-note">For a new purchase, submit the UTR on its UPI order. This report cannot issue coins or change your balance.</p>
   ${!staff&&!page?submitForm:''}
   <p role="status" id="utr-note">${esc(notice)}</p>`)+
  card(staff?'Submitted references':'My UTR reports',
   '<button class="secondary" id="utr-refresh">Refresh reports</button>'+
   (rows.map(r=>record(r,staff)).join('')||'<p>No UTR reports yet.</p>')+
   '<div class="row">'+(page?'<button id="utr-newer">Newer reports</button>':'')+
   (d.rows.length>25?'<button id="utr-older">Older reports</button>':'')+'</div>');
 const el=id=>root.querySelector('#utr-'+id);
 el('back').onclick=back;
 el('refresh').onclick=()=>send(page,prior);
 if(page)el('newer').onclick=()=>send(prior.at(-1),prior.slice(0,-1));
 if(el('older'))el('older').onclick=()=>send(rows.at(-1).id,[...prior,page]);
 for(const form of root.querySelectorAll('form[data-utr]')){
  const input=form.elements.utr;
  if(input)input.oninput=()=>input.setCustomValidity('');
  form.onsubmit=event=>{
   event.preventDefault();
   const p=form.dataset.id?{id:form.dataset.id}:{};
   if(input){
    if(!/^[0-9]{12}$/.test(input.value)||input.value==='000000000000'){
     input.setCustomValidity('Enter the 12 digits from the transaction.');input.reportValidity();return;
    }
    p.utr=input.value;
   }
   form.reset();
   send(page,prior,{act:form.dataset.utr,p});
  };
 }
}
