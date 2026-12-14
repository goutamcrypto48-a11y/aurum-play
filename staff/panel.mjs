import {esc,when,points,card,list,metric,form,hidden,refresh,ledger} from './shared.mjs';
export const sections=['Overview','Customers','Rooms','Review','Requests','Settlements','Payments','Support','Control','Rules','Staff','Audit'];
const roles={super:'Administrator',finance:'Virtual points reviewer',moderator:'Moderator',support:'Support agent'};
const gameNames={sum:'Sum Sprint',tic:'Tic-Tac-Toe',motorace:'MotoRace',fived:'5D',k3:'K3 Dice',wingo:'Win Go',trx:'TRX Win Go'};
const reason='<label>Reason or reply<input name="reason" required minlength="3" maxlength="240"></label>';
const restricted=card('Restricted','Your role does not include this action.');
const plain=n=>Number.isFinite(Number(n))?Number(n).toLocaleString('en-IN'):'0';
const title=(label,desc,role)=>'<div class="staff-heading"><div><p class="eyebrow">AURUM OPERATIONS</p><h1>'+esc(label)+'</h1><p>'+esc(desc)+'</p></div><span class="staff-role">'+esc(roles[role]||'Staff')+'</span></div>';
const chart=(entries,label)=>{const max=Math.max(1,...entries.map(([,n])=>Number(n)||0));return entries.length?'<div class="staff-chart">'+entries.map(([k,v])=>'<div><span>'+esc(label(k))+'</span><meter min="0" max="'+max+'" value="'+Math.max(0,Number(v)||0)+'">'+plain(v)+'</meter><b>'+plain(v)+'</b></div>').join('')+'</div>':'<p class="note">No recorded activity yet.</p>';};
export function render(d,tab){
 const root=d.role==='super',finance=root||d.role==='finance',mod=root||d.role==='moderator',support=root||mod||d.role==='support',s=d.settings||{},m=d.metrics||{};
 const heading=(name,desc)=>title(name,desc,d.role);
 if(tab==='Staff'){
  if(!root)return restricted;
  return heading('Staff access','Administrator and MFA required. Only existing staff identities are listed.')+
    card('Team permissions','<p>Support handles tickets. Moderators also review player safety and rooms. Finance reviews points and payment records. Administrator access is protected.</p>'+refresh+
    list(d.directory?.members,x=>{
      const edit=x.role!=='super'&&x.active;
      const choose=['support','moderator','finance'].filter(v=>v!==x.role).map(v=>'<option value="'+v+'">'+esc(roles[v])+'</option>').join('');
      return '<div class="staff-record"><div><b>'+esc(x.email||x.id)+'</b><small>'+esc(roles[x.role])+' · '+(x.mfa?'MFA enrolled':'MFA enrollment pending')+'</small></div><span>'+(x.active?'Verified':'Unavailable')+'</span></div>'+
        (edit?'<details><summary>Change role</summary>'+form('assign',hidden('target',x.id)+hidden('revision',x.revision)+hidden('previous',x.role)+'<label>New role<select required name="role"><option value="">Select a role</option>'+choose+'</select></label>'+reason,'Confirm role change')+'</details>':'')
    },'No staff identities found.'));
 }
 if(tab==='Overview')return heading('Overview','Verified database activity · virtual practice only',d.role)+
 '<div class="staff-kpis">'+[['Registered players',plain(m.players)],['Recently active',plain(m.online)],['Active today',plain(m.active)],['New today',plain(m.new)],['Active rooms',plain(d.rooms)],['Rewards credited today',plain(d.rewards)],['Practice points',points(m.practice)],['Compound practice points',points(m.compound)]].map(([k,v])=>metric(k,v)).join('')+'</div>'+
 '<div class="staff-summary"><div><small>REWARD STATUS</small><b>'+ (s.paused?'Paused':'Enabled')+'</b></div><div><small>PLATFORM MODE</small><b>'+(s.maintenance?'Maintenance':'Available')+'</b></div><div><small>ACCESS</small><b>Staff · MFA required</b></div></div>'+
 '<div class="staff-columns">'+card('Game activity',chart(Object.entries(d.popularity||{}),k=>gameNames[k]||k))+card('Practice request status',chart(Object.entries(d.queue||{}),k=>k.replaceAll('_',' ')))+'</div>'+
 card('Operations report','<p>Counts come from the practice database. Unconnected local arcade scores and real payment records are not included.</p><div class="row">'+refresh+'<button id="export">Export metrics CSV</button></div>');
 if(tab==='Settlements'){
   if(!finance)return restricted;
   const rows=d.report?.rows;
   if(!Array.isArray(rows)||d.report.enabled!==false)return card('Report unavailable','Reopen Settlements to refresh.');
   return heading('Purchased coins','Approved content credits and linked reversals. Live collection remains disabled.')+
    card('Settlements','<div class="row"><button id="latest-settlements">Latest entries</button>'+
    (rows.length?'<button id="export-settlements">Export this page</button>':'')+'</div>'+
    list(rows.slice(0,25),r=>'<b>'+esc(r.kind==='purchase'?'Approved credit':'Linked reversal')+' · '+esc(r.coins)+' coins</b><p>Player '+esc(r.code)+'</p><small>Approved '+when(r.approved_at)+'</small><p>Entry '+esc(r.id)+'</p><p>Settlement '+esc(r.settlement_id)+'</p>'+(r.original_purchase_id?'<p>Original '+esc(r.original_purchase_id)+'</p>':''),'No settled purchases or reversals.')+
    (rows.length>25?'<button id="older-settlements">Older entries</button>':'')+
    '<p>Gateway reconciliation is offline.</p><button data-tab="Payments">Orders and duplicate alerts</button>')
 }
 if(tab==='Customers')return heading('Players','Find registered players and review permitted account actions.')+card('Player search',form('read','<label>Name, player ID or authorized exact email<input name="search" maxlength="80" placeholder="Search players"></label>','Search')+
 list(d.customers,c=>{
   const code=hidden('code',c.code);
   const status=c.closed_at?'Closed':c.suspended?'Suspended':'Active';
   return '<div class="staff-record"><div><b>'+esc(c.display_name||'Player')+'</b><small>'+esc(c.email||'')+'</small><small>'+esc(c.code)+'</small></div><span class="staff-state '+(c.suspended?'off':'on')+'">'+status+'</span></div>'+
   (mod?'<button class="secondary" data-monitor="'+esc(c.code)+'">Game history</button>':'')+
   (finance?form('read',code,'View activity'):'')+
   (mod&&!c.closed_at?'<details><summary>'+ (c.suspended?'Reactivate account':'Suspend account')+'</summary>'+form(c.suspended?'resume':'suspend',code+reason,'Confirm '+(c.suspended?'reactivation':'suspension'))+'</details>':'')+
   (root?'<details><summary>'+(c.closed_at?'Reopen closed account':'Close account')+'</summary><p>'+(c.closed_at?'Administrator-only reopening restores account access.':'Closing blocks access and preserves ledger, activity and audit records. This is not permanent deletion.')+'</p>'+form(c.closed_at?'reopen_account':'close_account',code+reason,c.closed_at?'Confirm reopen':'Confirm closure')+'</details>':'')+
   (root?'<details><summary>Adjust promotional practice points</summary>'+form('grant',code+'<p>Non-redeemable promotional points only. Enter an amount and an audit reason.</p><label>Virtual points<input name="amount" type="number" step=".01" min=".01" max="10000000000" required></label>'+reason+'<div class="row"><button value="grant">Grant promo</button><button value="remove">Remove promo</button></div>')+'</details>':'');
 },'No matching players.'))+(d.focus?card('Player activity · '+d.focus.player.code,
 '<p>'+points(d.focus.player.practice)+' practice · '+points(d.focus.player.promo)+' promo · '+points(d.focus.player.sandbox)+' sandbox · '+points(d.focus.player.compound)+' Compound · '+plain(d.focus.stats.played)+' rounds</p>'+
 list(d.focus.days,x=>esc(x.day)+' · '+esc(x.task)+' · '+plain(x.rounds)+' rounds · +'+points(x.reward))+
 '<h3>Recent completed game activity</h3>'+list(d.focus.games,x=>'<b>'+esc(gameNames[x.game]||x.game)+'</b> · '+when(x.at)+' · '+(x.won?'Won':'Completed'),'No completed games recorded.')+
 '<h3>Wallet ledger</h3>'+ledger(d.focus.ledger))+
 (root?card('Correct an original virtual credit','<p>Reverse an erroneous, unreversed sandbox or promotional credit exactly once. This is not a real UTR or payment reconciliation. Insufficient remaining balance requires review.</p>'+
 list(d.focus.reversible_credits,x=>'<b>'+points(Number(x.promo||0)+Number(x.sandbox||0))+' '+(x.kind==='topup'?'sandbox':'promotional')+' points</b><small>'+when(x.at)+' · '+esc(x.id)+'</small><details><summary>Review reversal</summary>'+form('reverse_credit',hidden('code',d.focus.player.code)+hidden('credit_id',x.id)+reason,'Confirm virtual credit reversal')+'</details>','No reversible virtual credits.')):''):'');
 if(tab==='Rooms'){
  if(!mod)return restricted;
  const r=d.monitor;
  const reload=form('read',hidden('monitor','true'),'Refresh activity');
  if(!r)return heading('Rooms & activity','Authorized server-recorded activity only.')+card('Load activity',reload);
  return heading('Rooms & activity','UTC day · server-recorded practice activity only')+
  '<div class="staff-kpis">'+[['Rooms created today',plain(r.created_today)],['Waiting rooms',plain(r.waiting_now)],['Active rooms',plain(r.active_now)],['Completed rounds today',plain(r.rounds_today)]].map(([k,v])=>metric(k,v)).join('')+'</div>'+
  card('Monitoring snapshot','<p>Updated '+when(r.generated_at)+'. New private rooms require 1,000 available practice and promotional points combined. No fee, debit, stake or prize. Private invite codes and unfinished picks are not displayed. Offline arcade activity is unavailable.</p>'+reload)+
  card('Recent private and matching rooms',list(r.rooms,x=>'<div class="staff-record"><div><b>'+esc(gameNames[x.game]||x.game)+'</b><small>Room '+esc(x.id)+'</small><small>Host '+esc(x.host_code||'Unavailable')+' · Guest '+esc(x.guest_code||'Waiting')+'</small><small>'+when(x.created_at)+'</small></div><span class="staff-state">'+esc(['waiting','active'].includes(x.status)&&Date.parse(x.expires)<=Date.parse(r.generated_at)?'Expired':x.status)+'</span></div>','No recent rooms.'))+
  card('Current timed rounds',list(r.current_rounds,x=>'<b>'+esc(gameNames[x.game]||x.game)+'</b><small>Player '+esc(x.player_code)+' · Ready '+when(x.ready_at)+'</small>','No current timed rounds.'))+
  card('Completed rounds today',list(r.completed_rounds,x=>'<b>'+esc(gameNames[x.game]||x.game)+'</b><small>Player '+esc(x.player_code)+' · '+when(x.at)+' · '+(x.won?'Won':'Completed')+'</small>','No completed rounds today.'));
 }
 if(tab==='Requests')return finance?heading('Virtual point requests','Review only sandbox point activity. No payments or cash transfers.')+card('Sandbox reviews',refresh+list(d.requests,r=>{
 const next={pending:['under_review'],under_review:['approved','rejected'],approved:['completed']}[r.status]||[];
 return '<div class="staff-record"><div><b>'+points(r.amount)+' practice points</b><small>'+esc(r.code)+' · '+when(r.at)+'</small></div><span class="staff-state">'+esc(r.status.replaceAll('_',' '))+'</span></div>'+
 (next.length?form('review',hidden('id',r.id)+reason+'<div class="row">'+next.map(v=>'<button data-status="'+v+'">'+v.replaceAll('_',' ')+'</button>').join('')+'</div>'):'');
 },'No pending requests.')):restricted;
 if(tab==='Support')return support?heading('Support and moderation','Respond to open support tickets and player reports.')+card('Tickets & reports',refresh+list(d.tickets,t=>'<small>'+esc(t.code)+'</small><p>'+esc(t.message)+'</p>'+(t.reported?'<p>Reported player · '+esc(t.reported)+'</p>':'')+form('reply',hidden('id',t.id)+reason,'Reply'),'No open tickets.')):restricted;
 if(tab==='Audit')return root?heading('Audit log','Recorded staff operations · most recent 30 entries.')+card('Staff changes',refresh+list(d.audit,x=>'<b>'+esc(x.action)+'</b> · '+when(x.at)+'<small>'+esc(x.actor)+'</small><details><summary>Operation details</summary><pre>'+esc(JSON.stringify(x.payload,null,2))+'</pre></details>','No recorded staff changes.')):restricted;
 if(tab!=='Rules')return restricted;
 return root?heading('Rules and maintenance','Manage virtual practice challenges and platform settings.')+card('Reward rules',form('rules',
 '<p>Task and rate changes start on each player’s next unstarted UTC day. Pauses take effect immediately. Points are non-redeemable.</p>'+
 '<label>Task<select name="task">'+['round','skill','login'].map(t=>'<option '+(t===s.task?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
 '<label>Required count (one for login)<input name="required" type="number" min="1" max="20" value="'+esc(s.required)+'" required></label>'+
 '<label>Simulated reward basis points<input name="bps" type="number" min="0" max="1000" value="'+esc(s.bps)+'" required></label>'+
 '<label>Announcement<input name="announcement" maxlength="240" value="'+esc(s.announcement)+'"></label>'+
 '<label class="check"><input name="paused" type="checkbox" '+(s.paused?'checked':'')+'>Pause rewards</label>'+
 '<label class="check"><input name="maintenance" type="checkbox" '+(s.maintenance?'checked':'')+'>Maintenance mode</label>'+reason,'Save rules')):restricted;
}

export function gameHistory(view,previous) {
  const names={...gameNames,slide:'Tile Shift',nonogram:'Nonogram',sokoban:'Sokoban','maze-escape':'Maze Escape',sudoku:'Sudoku',crossword:'Crossword',jigsaw:'Jigsaw Puzzle','word-search':'Word Search'};
  const name=id=>esc(names[id]||id);
  const rows=view.rounds.slice(0,25);
  const pick=r=>{
    const v=({parity:['Even','Odd'],color:['Red','Green','Violet'],size:['Small','Big']})[r.variant]?.[r.pick]??r.pick;
    return esc((r.game==='fived'?(r.position?'Digit '+r.position:'Total')+' · ':'')+v);
  };
  return '<button data-users>Back to players</button>'+card('Game history',
    '<p>Player · '+esc(view.code)+'</p><p>Account activity only. This view is recorded in the audit log. Local arcade rounds stay on the player’s device.</p>'+
    (view.timer?'<p>Timed round · '+name(view.timer.game)+' · Ready '+when(view.timer.ready)+'</p>':'')+
    '<button data-monitor-refresh>Refresh history</button>')+
    card('Completed solo rounds',list(rows,r=>'<b>'+name(r.game)+' · '+(r.won?'Won':'Missed')+'</b><p>Pick '+pick(r)+' · Result '+esc(r.outcome)+'</p><small>'+when(r.at)+'</small>','No completed rounds.')+
     (previous?'<button data-newer>Newer rounds</button>':'')+
     (view.rounds.length>25?'<button data-older>Older rounds</button>':''))+
    card('Recent rooms and challenges',list(view.rooms,r=>'<b>'+name(r.game)+'</b> · '+esc(r.result||r.phase)+' · '+when(r.at)))+
    card('Saved puzzle levels',list(view.puzzles,r=>name(r.game)+' · Level '+esc(r.level)+' · '+esc(r.moves)+' moves · '+(r.complete?'Solved':'In progress')+' · '+when(r.at)))+
    card('Daily Cup',list(view.cups,r=>esc(r.day)+' · '+(r.score!==null?esc(r.score)+' / 50':Date.parse(r.deadline)>Date.now()?'Active':'Expired')));
}
