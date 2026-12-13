export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const points=x=>(Number(x||0)/100).toLocaleString('en-IN',{maximumFractionDigits:2});
export const when=x=>new Date(x).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
export const card=(title,body)=>`<section class="panel"><h2>${esc(title)}</h2>${body}</section>`;
export const hidden=(key,value)=>`<input type="hidden" name="${key}" value="${esc(value)}">`;
export const form=(act,body,label='')=>`<form data-act="${act}">${body}${label?'<button>'+esc(label)+'</button>':''}</form>`;
export const list=(data,item,empty='No entries yet.')=>data?.length?data.map(r=>'<article>'+item(r)+'</article>').join(''):'<p class="note">'+esc(empty)+'</p>';
export const metric=(name,value)=>`<div class="metric"><small>${esc(name)}</small><strong>${esc(value)}</strong></div>`;
export const refresh=form('read','','Refresh');
export const ledger=rows=>list(rows,r=>`<b>${esc(r.kind)} · ${when(r.at)}</b><p>${esc(r.reason)}</p>${['practice','promo','sandbox','compound'].filter(k=>r[k]).map(k=>k+' '+(r[k]>0?'+':'')+points(r[k])).join(' · ')}<small>${esc(r.id)}</small>`);
export function demoPanel(d,host){
 const intro='<p>Controlled outcomes for consenting players. Stars disappear on reset and never enter a wallet or leaderboard.</p>';
 const join=host?form('create','','Create private demo'):form('join','<label>Private demo code<input name="code" required></label><label class="check"><input type="checkbox" required name="consent" value="controlled-demo-v1">I agree that the host chooses the result.</label>','Enter controlled game');
 if(!d||d.result==='closed')return card('Admin Demo / Fun Mode',intro+join);
 const fields=hidden('code',d.code)+hidden('revision',d.revision);
 const controls=host&&d.joined?form('ready',fields+'<label>Demo stars<input name="stars" type="number" min="0" max="999" value="5" required></label><div class="row"><button value="win">Win</button><button value="loss">Loss</button><button value="draw">Draw</button><button value="ready">Reset</button></div>'):'';
 return card('Admin Demo / Fun Mode',intro+'<small>Private code</small>'+esc(d.code)+'<h2 class="result">'+(d.joined?'Player result · '+esc(d.result)+' · ★ '+Number(d.stars):'Waiting for consent')+'</h2>'+controls+form('read',fields,'Refresh demo')+form('closed',fields,'End demo'));
}

const names={sum:'Sum Sprint',tic:'Tic-tac-toe',motorace:'MotoRace',fived:'5D',k3:'K3',wingo:'Win Go',trx:'Trx Win Go'};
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
