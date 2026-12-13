import {esc,when,points,card,list,metric,form,hidden,refresh,ledger} from './shared.mjs';
export const sections=['Overview','Customers','Requests','Support','Control','Rules','Audit','Demo'];
const reason='<label>Reason or reply<input name="reason" required minlength="3" maxlength="240"></label>';
const restricted=card('Restricted','Your role does not include this action.');
export function render(d,tab){
 const root=d.role==='super',finance=root||d.role==='finance',mod=root||d.role==='moderator',s=d.settings;
 if(tab==='Overview')return card('Practice operations · '+d.role,'<div class="metrics">'+
 Object.entries({...d.metrics,rooms:d.rooms,rewards:d.rewards}).map(([k,v])=>metric(k,['compound','practice'].includes(k)?points(v):v)).join('')+
 '</div>'+refresh+'<button id="export">Export metrics CSV</button>')+
 card('Game rounds',list(Object.entries(d.popularity||{}),([k,v])=>esc(k)+' · '+Number(v)))+
 card('Request status',list(Object.entries(d.queue||{}),([k,v])=>esc(k)+' · '+Number(v)));
 if(tab==='Customers')return card('Customer search',form('read','<label>Name, ID or authorized exact email<input name="search" maxlength="80"></label>','Search')+
 list(d.customers,c=>{
   const code=hidden('code',c.code);
   return '<b>'+esc(c.display_name||'Player')+'</b> '+esc(c.email)+'<small>'+esc(c.code)+'</small>'+
   (finance?form('read',code,'View activity'):'')+
   (mod?form(c.suspended?'resume':'suspend',code+reason,c.suspended?'Reactivate':'Suspend'):'')+
   (root?form('grant',code+'<label>Virtual points<input name="amount" type="number" step=".01" min=".01" required></label>'+reason+
   '<div class="row"><button value="grant">Grant promo</button><button value="remove">Remove promo</button><button value="allocate">Allocate practice to Compound</button></div>'):'');
 }))+(d.focus?card('Player activity · '+d.focus.player.code,
 '<p>'+points(d.focus.player.practice)+' practice · '+points(d.focus.player.compound)+' Compound · '+d.focus.stats.played+' rounds</p>'+
 list(d.focus.days,x=>esc(x.day)+' · '+esc(x.task)+' · '+x.rounds+' rounds · +'+points(x.reward))+ledger(d.focus.ledger)):'');
 if(tab==='Requests')return finance?card('Sandbox reviews',refresh+list(d.requests,r=>
 '<b>'+points(r.amount)+' practice · '+esc(r.status)+'</b><small>'+esc(r.code)+' · '+when(r.at)+'</small>'+
 form('review',hidden('id',r.id)+reason+'<div class="row">'+({pending:['under_review'],under_review:['approved','rejected'],approved:['completed']}[r.status]).map(v=>'<button data-status="'+v+'">'+v.replace('_',' ')+'</button>').join('')+'</div>'))):restricted;
 if(tab==='Support')return d.role==='finance'?restricted:card('Tickets & reports',refresh+list(d.tickets,t=>esc(t.code)+' · '+esc(t.message)+(t.reported?'<p>Reported player · '+esc(t.reported)+'</p>':'')+form('reply',hidden('id',t.id)+reason,'Reply')));
 if(tab==='Audit')return root?card('Staff changes',refresh+list(d.audit,x=>'<b>'+esc(x.action)+'</b> · '+when(x.at)+'<small>'+esc(x.actor)+'</small><p>'+esc(JSON.stringify(x.payload))+'</p>')):restricted;
 return root?card('Reward rules',form('rules',`<p>Task and rate changes start on each player’s next unstarted UTC day. Pauses take effect immediately.</p>
 <label>Task<select name="task">${['round','skill','login'].map(t=>'<option '+(t===s.task?'selected':'')+'>'+t+'</option>').join('')}</select></label>
 <label>Required count (one for login)<input name="required" type="number" min="1" max="20" value="${s.required}" required></label>
 <label>Rate in basis points (300 = 3%)<input name="bps" type="number" min="0" max="1000" value="${s.bps}" required></label>
 <label>Announcement<input name="announcement" maxlength="240" value="${esc(s.announcement)}"></label>
 <label class="check"><input name="paused" type="checkbox" ${s.paused?'checked':''}>Pause rewards</label>
 <label class="check"><input name="maintenance" type="checkbox" ${s.maintenance?'checked':''}>Maintenance mode</label>`+reason,'Save rules')):restricted;
}
