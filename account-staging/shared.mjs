export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const points=x=>(Number(x||0)/100).toLocaleString('en-IN',{maximumFractionDigits:2});
export const when=x=>new Date(x).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
export const card=(title,body)=>`<section class="panel"><h2>${esc(title)}</h2>${body}</section>`;
export const hidden=(key,value)=>`<input type="hidden" name="${key}" value="${esc(value)}">`;
export const form=(act,body,label='')=>`<form data-act="${act}">${body}${label?'<button>'+esc(label)+'</button>':''}</form>`;
export const list=(data,item,empty='No entries yet.')=>data?.length?data.map(r=>'<article>'+item(r)+'</article>').join(''):'<p class="note">'+esc(empty)+'</p>';
export const metric=(name,value)=>`<div class="metric"><small>${esc(name)}</small><strong>${esc(value)}</strong></div>`;
export const refresh=form('read','','Refresh');
// A closed gate says nothing about the merchant's verification status.
export function checkoutNotice(locale='en',unavailable=false){
 const hi=locale==='hi';
 const title=unavailable
  ?(hi?'UPI की स्थिति पता नहीं चल सकी।':'Couldn’t check UPI availability.')
  :(hi?'अभी UPI से कॉइन नहीं खरीद सकते।':'UPI coin purchases are paused.');
 const detail=hi?'अगर भुगतान कर चुके हैं, तो दोबारा पैसे न भेजें। पेमेंट हिस्ट्री देखें।':
  'If you’ve already paid, check your payment history. Don’t pay again.';
 return '<div class="checkout-notice" role="status" lang="'+(hi?'hi':'en')+'"><strong>'+title+'</strong><p>'+detail+'</p></div>';
}
export const ledger=rows=>list(rows,r=>`<b>${esc(r.kind)} · ${when(r.at)}</b><p>${esc(r.reason)}</p>${['practice','promo','sandbox','compound'].filter(k=>r[k]).map(k=>k+' '+(r[k]>0?'+':'')+points(r[k])).join(' · ')}<small>${esc(r.id)}</small>`);
const names={club_sudoku:'Sudoku · Club',club_jigsaw:'Jigsaw Puzzle · Club','club_word-search':'Word Search · Club',club_crossword:'Crossword · Club',club_slide:'Tile Shift · Club',club_sokoban:'Sokoban · Club',club_nonogram:'Nonogram · Club','club_maze-escape':'Maze Escape · Club',sum:'Sum Sprint',tic:'Tic-tac-toe',motorace:'MotoRace',fived:'5D',k3:'K3',wingo:'Win Go',trx:'Trx Win Go'};
export function centerPanel(d,staff,code){
 const summary=card('Game availability','<div class="availability">'+Object.entries(d.controls).map(([id,on])=>
   '<div><b>'+esc(names[id])+'</b> · '+(on?'Open':'Paused')+
   (staff?'<details><summary>'+(on?'Pause':'Resume')+'</summary>'+form('toggle',hidden('game',id)+hidden('enabled',!on)+reason(),'Confirm change')+'</details>':'')+'</div>').join('')+'</div>');
 function reason(){return '<label>Reason<input required name="reason" minlength="3" maxlength="240"></label>';}
 const address='<label>Player ID<input required name="code" minlength="36" maxlength="36"></label>';
 if(!staff)return card('Private notifications',refresh+list(d.inbox,m=>
   '<b>'+esc(m.message)+'</b><small>'+when(m.sent)+'</small>'+(m.opened?'Read':form('open',hidden('id',m.id),'Mark as read')),'You’re up to date.'))+
   card('Invite a friend','<p>Your referral code</p><b>'+esc(code)+'</b><p>Approved invitations · '+Number(d.approved)+'</p><p>New players can enter one existing player’s ID in their first seven days. Solve a Sum Sprint puzzle to qualify. Staff review each referral before the inviter receives 25 promotional points. No cash value.</p>'+
   (d.referral?'<b>My referral · '+esc(d.referral)+'</b>':d.eligible?form('refer',address,'Submit referral'):'Your entry period has ended.'))+summary;
 return card('Seven-day solo report',refresh+'<p>Approved referrals · '+Number(d.approved)+' &nbsp; Messages read · '+Number(d.delivered)+'</p>'+
   list(d.report,r=>'<b>'+esc(names[r.game])+'</b><p>'+Number(r.players)+' players · '+Number(r.rounds)+' rounds · '+Number(r.wins)+' wins</p>')+
   '<button id="export-games">Export game report</button>')+summary+
   card('Private in-app message',form('notify',address+'<label>Message<textarea required name="reason" minlength="3" maxlength="240"></textarea></label>','Send notification'))+
   card('Referral reviews',list(d.queue,r=>'<small>'+when(r.submitted)+'</small><p>New player · '+esc(r.member)+'</p><p>Inviter · '+esc(r.sponsor)+'</p>'+
     form('decline',hidden('code',r.member)+reason()+'<div class="row">'+(r.qualified?'<button value="approve">Approve 25 promo points</button>':'Awaiting skill win')+'<button value="decline">Decline</button></div>')));
}

export function hundredths(raw){
 if(typeof raw!=='string'||!/^\d{1,11}(?:\.\d{1,2})?$/.test(raw))throw new Error('Use up to two decimal places.');
 const [whole,part='']=raw.split('.');
 return Number(whole)*100+Number(part.padEnd(2,'0'));
}
