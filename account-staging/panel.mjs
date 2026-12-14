import {esc,points,when,card,hidden,form,list,metric,refresh,ledger} from './shared.mjs';
export const sections=['Home','Games','Daily Cup','Challenges','Wallet','Payments','Compound','Friends','Puzzles','Activity','Inbox','Settings'];
import {games,gallery,play,compound,choiceLabel,timedPanel} from './practice.mjs';
const amount=(label,min=1,step='0.01')=>`<label>${label}<input name="amount" type="number" inputmode="decimal" step="${step}" min="${min}" required></label>`;
const tab=(name,label)=>`<button data-tab="${name}">${esc(label)}</button>`;
function task(d,inCompound=false){
 const t=d.today||d.settings,done=t.task==='login'?Number(!!d.today):Number((t.task==='skill'?t.skill:t.rounds)||0);
 const name={login:'Sign in',round:'Complete a solo round',skill:'Solve a Sum Sprint puzzle'}[t.task];
 return card('Daily task',`<p>${name} · ${done} / ${t.required}</p><progress value="${Math.min(t.required,done)}" max="${t.required}"></progress>
 <p>${Math.min(100,Math.floor(done*100/t.required))}% complete · Resets in <b id="countdown"></b></p>`+
 (t.paid_at?'<b>Credited +'+points(t.reward)+'</b>':d.settings.paused?'<p>Rewards paused</p>':done>=t.required&&d.player.compound?form('claim','','Process reward'):done>=t.required&&inCompound?'<p>Allocate practice points and process today’s reward before the reset.</p>':tab(done>=t.required?'Compound':'Games',done>=t.required?'Allocate points':'Start playing')));
}
function requests(d){
 return card('Request updates',refresh+list(d.requests,r=>`<b>${points(r.amount)} · ${esc(r.status.replace('_',' '))}</b><small>${esc(r.id)}</small>`+
 r.events.map(x=>'<p>'+when(x.at)+' · '+esc(x.status)+' · '+esc(x.note)+'</p>').join('')+
 (r.status==='pending'?form('cancel',hidden('id',r.id),'Cancel request'):'')));
}
function friends(d){
 return card('Your player ID','<p>'+esc(d.player.code)+'</p>'+form('friend','<label>Friend’s player ID<input name="code" required maxlength="36"></label>','Send request')+refresh)+
 card('Friends & invitations',list(d.invites,inv=>`<button data-room="join" value="${esc(inv)}">Join invited room</button>`,'No room invitations.')+
 list(d.friends,f=>`<b>${esc(f.name)} · ${esc(f.state)}${f.online?' · active recently':''}</b>`+form('remove',hidden('code',f.code)+
 '<div class="row">'+(f.state==='received'?'<button value="confirm">Accept</button><button value="decline">Decline</button>':f.state==='friends'?'<button value="invite">Invite to game</button><button value="remove">Remove</button>':'<button>Cancel</button>')+
 '<button value="block">Block</button></div>')+form('report',hidden('code',f.code)+'<label>Report reason<input name="message" required minlength="3" maxlength="500"></label>','Report')))+
 card('Recent rooms',list(d.rooms,r=>`<button data-room="get" value="${esc(r.id)}">${esc(r.status)} · You are ${esc(r.mark)} · ${esc(r.id.slice(0,8))}</button>`));
}
function activityPanel(a,stats){
 const table=rows=>list(rows,row=>'<b>'+esc(row.me?'You':row.name)+'</b> · '+Number(row.score)+' points','Finish a match with a friend to enter.');
 const badges=[['First round',stats.played>=1],['Mental maths',a.skill>=1],['Three-day streak',a.streak>=3],['Friendly rivalry',a.matches?.length>0]];
 return card('Achievements','<div class="metrics">'+metric('Level',1+Math.floor(stats.played/10))+metric('Active streak',a.streak+' days')+metric('Sums solved',a.skill)+metric('Wins',stats.won)+'</div>'+badges.map(([name,earned])=>'<p>'+(earned?'★ ':'☆ ')+name+'</p>').join(''))+
 '<p>Friends standings · Best result per opponent. Win 3, draw 1, loss 0. Resets at midnight UTC and on Mondays. No prizes.</p>'+
 '<div class="split">'+card('Today',table(a.daily))+card('This week',table(a.weekly))+'</div>'+
 card('Match history',list(a.matches,m=>'<b>'+esc(m.outcome)+'</b> · '+when(m.finished)+
 '<details><summary>See every move</summary><div class="boards">'+m.boards.map(board=>'<div class="mini">'+[...board].map(cell=>'<span>'+esc(cell)+'</span>').join('')+'</div>').join('')+'</div></details>'+
 (m.rematch?form('invite',hidden('code',m.rematch),'Request rematch'):'')));
}

// Whole purchased coins are a separate server-issued content entitlement, never a stake or reward.
const paymentLabels=new Map([['pending','Pending verification'],['approved','Approved'],['rejected','Rejected'],['failed','Failed'],['refunded','Refunded'],['reversed','Reversed']]);
export function paymentState(status){return paymentLabels.get(status)||'Status unavailable'}
function purchasedAccess(d,showSkill=false){
 const count=d.player.coins;
 const known=Number.isSafeInteger(count)&&count>=0;
 const quantity=known?count.toLocaleString('en-IN'):'Unavailable';
 const skill=d.store_skill;
 const started=skill&&!skill.completed_at&&Array.isArray(skill.questions)&&skill.questions.length===10;
 const history=list(d.store,e=>'<b>'+paymentState(e.kind==='purchase'?'approved':e.kind==='reversal'?'reversed':null)+' · '+esc(e.coins)+' coins</b><small>'+when(e.at)+'</small><p>Entry '+esc(e.id)+'</p>'+(e.original_purchase_id?'<p>Original purchase '+esc(e.original_purchase_id)+'</p>':''),'No approved purchased credits.');
 let html='<div class="metrics">'+metric('Purchased coins',quantity)+'</div>'+
 '<p>Separate from free practice, promotional and compound points. Non-transferable access credits only. No wagers, cash conversion, prizes or compound returns.</p>'+
 (d.store_enabled===true?'':'<p>Payment store disconnected. No new purchases can be made.</p>')+
 (!showSkill?'<button data-tab="Payments">Buy Coins (UPI QR)</button> <button id="payment-history" class="secondary">Coin packs and payment history</button>':'')+
 (d.provisional>0?'<p role="status">'+esc(d.provisional)+' provisional coins included. Invalid transfers are reversed.</p>':'')+
 (d.instant_blocked?'<p>Instant credit is disabled after a rejected payment. New transfers require manual review.</p>':'')+
 (known?'<form data-store="read"><button>Refresh purchased balance</button></form>':'')+
 (Number.isSafeInteger(d.store_held)&&d.store_held>0?'<p role="status">'+d.store_held+' purchased coins under review. The available balance excludes this amount. Check Payments for the original order.</p>':'')+
 (Number(d.store_shortfall)>0?'<p>Previous refund correction is awaiting review. New paid access is blocked until the purchased balance is sufficient.</p>':'');
 if(!showSkill){
  const names={advance:'Provisional credit',deferred:'Awaiting review',confirm:'Payment confirmed',reject:'Payment rejected',revoke:'Credit revoked'};
  const direct=d.direct_history?.length?'<h3>UPI activity</h3>'+list(d.direct_history,e=>'<b>'+esc(names[e.kind])+' · '+esc(e.coins>0?'+'+e.coins:e.coins)+' coins</b><small>'+when(e.at)+'</small><p>Order '+esc(e.order_id)+'</p>',''):'';
  return card('Purchased balance',html+direct+(direct&&!d.store?.length?'':history));
 }
 html+='<h3>Extended Sum Sprint</h3><p>Ten addition questions · fixed cost of 1 purchased coin per session. The score does not grant coins or affect free practice rewards.</p>';
 if(started){
  html+='<form data-store="finish_skill">'+hidden('id',skill.id)+skill.questions.map((q,i)=>
   '<label>'+esc(i+1)+'. '+esc(q.a)+' + '+esc(q.b)+'<input name="answer'+i+'" type="number" inputmode="numeric" min="0" max="999" step="1" required></label>').join('')+
   '<button>Finish skill session</button></form>';
 }else{
  if(skill?.completed_at)html+='<p>Last session score: '+esc(skill.score)+'/10.</p>';
  html+=known&&count>=1?'<form data-store="start_skill"><label class="check"><input name="consent" type="checkbox" required> I agree to spend one purchased coin for this session.</label><button>Start extended skill session</button></form>':'<button disabled>Purchased access unavailable</button>';
 }
 return card('Extended skill access',html);
}

export function render(d,view,selected,page,activity,duel,level,pick,style,cup){
 if(d.needsAcceptance)return card('Start free practice','<p>Practice terms & privacy · v1</p><p>Use your own account and play fairly. All credits are virtual. We store profile, device sessions, activity and request records to operate practice games and investigate reports. Friends see your display name and recent activity. Authorized staff review requests. Contact support in Settings about your data.</p>'+form('accept',hidden('version','practice-v1')+'<label class="check"><input type="checkbox" required>I accept the practice terms and privacy notice.</label>','Enter practice'));
 const a=d.player,t=d.today||d.settings;
 const metrics='<div class="metrics">'+metric('Practice',points(a.practice))+metric('Promotional',points(a.promo))+(a.sandbox?metric('Historical sandbox credits',points(a.sandbox)):'')+metric('Compound',points(a.compound))+'</div>';
 const alert=d.settings.maintenance?'Maintenance in progress':Date.parse(a.excluded_until)>Date.now()?'Play paused until '+when(a.excluded_until):d.settings.announcement;
 const banner=alert?'<p class="result">'+esc(alert)+'</p>':'';
 if(view==='Wallet')return banner+metrics+card('Virtual wallet','<p>Your recorded game points have no monetary value. Purchases, cash conversion and withdrawals are unavailable.</p>')+purchasedAccess(d)+requests(d)+
 card('Transaction history',ledger(d.ledger)+(page?form('read',hidden('page',page-1),'Newer'):'')+(d.ledger?.length===20?form('read',hidden('page',page+1),'Older'):''));
 if(view==='Compound')return banner+compound(d,task(d,true));
 if(view==='Daily Cup')return banner+cupPanel(cup);
 if(view==='Challenges')return banner+challengePanel(duel,d.friends);
 if(view==='Games'&&selected)return banner+timedPanel(d.timer)+play(d,selected,level,pick,style)+'<h2>Switch game</h2>'+gallery();
 if(view==='Games')return banner+'<button class="secondary" data-tab="Puzzles">Puzzle Club · Save and resume 24 levels</button>'+purchasedAccess(d,true)+timedPanel(d.timer)+'<h2>Choose a game</h2>'+gallery()+'<a class="arcade-promo" href="/arcade/" target="_blank" rel="noopener"><span class="arcade-symbol" aria-hidden="true">▦</span><span><small>NEW · FREE SKILL GAMES</small><strong>Explore Arcade Club</strong><span>65 free arcade games · No wallet needed</span></span><b aria-hidden="true">→</b></a>'+card('Recent solo rounds',list(d.games,g=>esc(g.game)+' · '+esc(choiceLabel(g))+' → '+esc(g.outcome)+' · '+(g.won?'Won':'Lost')+'<small>'+when(g.at)+'</small>'));
 if(view==='Friends')return banner+friends(d);
 if(view==='Activity')return banner+activityPanel(activity,d.stats);
 if(view==='Settings')return banner+card('Devices & sessions',list(activity.sessions,s=>'<b>'+(s.current?'Current session':'Other session')+'</b><p>'+esc(s.agent)+'</p>'+when(s.at))+'<div class="row"><button id="theme">Switch light / dark</button><button id="remind">Remind me every 20 minutes</button></div>')+card('Help & responsible play','<a href="/guide/" target="_blank" rel="noopener">Help centre, terms and privacy</a><details><summary>Can I cash out?</summary><p>No. Virtual points cannot be exchanged for cash. Historical sandbox requests remain visible for review.</p></details>'+
 form('ticket','<label>Contact support<textarea name="message" minlength="3" maxlength="500" required rows="3"></textarea></label><small>Leave out passwords, verification codes and payment details.</small>','Send ticket')+'<h3>Recent tickets</h3>'+list(d.tickets,t=>'<small>'+when(t.at)+'</small><p>'+esc(t.message)+'</p><strong>'+esc(t.reply||'Awaiting reply')+'</strong>','No support tickets yet.')+
 form('exclude','<label class="check"><input type="checkbox" required>Pause games for 24 hours. I cannot undo this.</label>','Start break'));
 return banner+`<dialog id="welcome"><h2>Welcome to Aurum Play</h2><p>Your account is ready. Your available virtual practice points: ${points(a.practice)}. Points have no cash value.</p><div class="row"><button id="welcome-add">View wallet</button><button id="welcome-skip">Start playing</button></div></dialog>
 <section class="lobby-hero"><div><small>AVAILABLE PRACTICE POINTS</small><h1>${points(a.practice)}</h1><p>Virtual only · No cash value</p><div class="row">${tab('Games','Play now')}${tab('Wallet','View wallet')}</div></div></section>
 <div class="quick-links"><button data-tab="Compound"><small>Compound</small><strong>${points(a.compound)}</strong><span>Earned +${points(a.earned)}</span></button>
 <button data-tab="Challenges"><small>Multiplayer</small><strong>Play together</strong><span>Invite or find a player</span></button>
 <button data-tab="Wallet"><small>Available points</small><strong>${points(a.practice+a.promo)}</strong><span>Available practice &amp; promotional points</span></button></div>
 <div class="game-heading"><h2>Quick play</h2><button class="secondary" data-tab="Games">All games</button></div>${gallery(true)}<a class="arcade-promo" href="/arcade/" target="_blank" rel="noopener"><span class="arcade-symbol" aria-hidden="true">▦</span><span><small>NEW · FREE SKILL GAMES</small><strong>Explore Arcade Club</strong><span>65 free arcade games · No wallet needed</span></span><b aria-hidden="true">→</b></a>`+
 '<div class="split">'+task(d)+card('Solo record','<h2>'+d.stats.won+' wins · '+(d.stats.played-d.stats.won)+' losses</h2><p>'+d.stats.played+' rounds · '+(d.friends||[]).filter(f=>f.state==='received').length+' friend requests</p>'+tab('Games','Play a round'))+'</div>'+requests(d);
}
function challengePanel(state,friends){
 const c=state.current;
 const title=id=>games.find(g=>g[0]===id)?.[1]||'Practice';
 const options=games.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('');
 const pickGame='<label>Game<select name="game">'+options+'</select></label>';
 const choices=(friends||[]).filter(f=>f.state==='friends').map(f=>'<option value="'+esc(f.code)+'">'+esc(f.name)+' · '+esc(f.code.slice(0,6))+'</option>').join('');
 const create=card('Play together','<p>Two players choose in private. A single correct answer wins. Matching results draw. No stakes, prizes or wallet changes. Invitations last 30 minutes. Once matched, both players have 90 seconds. An expired game awards no win.</p>'+
 form('create',pickGame+'<label>Who can join?<select name="code"><option value="">Anyone with my private code</option>'+choices+'</select></label>','Create challenge')+
 '<details><summary>Find an opponent</summary>'+form('queue',pickGame,'Join matchmaking')+'</details>'+
 '<details><summary>Join by code or watch</summary>'+form('join','<label>Private invitation<input name="invite" required maxlength="36"></label>','Join challenge')+
 form('watch','<label>Spectator code<input name="viewer" required maxlength="36"></label>','Watch live')+'</details>');
 const rooms=card('My challenges',refresh+list(state.rooms,r=>'<b>'+esc(title(r.game))+' · '+esc(r.phase)+'</b><small>Expires '+when(r.expires)+'</small>'+
 (r.side==='invited'?form('join',hidden('invite',r.invite),'Accept challenge'):form('read',hidden('id',r.id),'Open match'))));
 if(!c)return create+rooms;
 const id=hidden('id',c.id),game=games.find(g=>g[0]===c.game),viewer=c.side==='spectator';
 let body='<p>'+esc(c.phase)+' · '+esc(c.side)+' · Expires '+when(c.expires)+'</p>';
 if(c.phase==='waiting')body+=c.invite?'<small>Share privately</small><p>'+esc(c.invite)+'</p>':'<p>Looking for an opponent…</p>';
 if(c.phase==='active'){
   body+='<strong class="clock" id="pick-time"></strong>';
   const min=game[3]??2,max=game[4]??200;
   body+='<p>'+esc(c.prompt||game[2])+'</p>';
   if(!viewer)body+=c.submitted?'<p>Answer locked. Waiting for the other player.</p>':form('pick',id+'<label>Your answer ('+min+'–'+max+')<input name="pick" type="number" required min="'+min+'" max="'+max+'"></label>','Lock answer');
 }
 if(c.phase==='finished'){
   const result=c.winner==='draw'?'Draw':viewer?c.winner+' wins':c.winner===c.side?'You won':'Opponent won';
   body+='<p class="result">'+esc(result)+' · '+esc(c.details)+'<small>Host '+Number(c.hostPick)+' · Guest '+Number(c.guestPick)+'</small></p>';
   if(!viewer&&c.canRematch)body+=form('rematch',id,'Request friend rematch');
 }
 if(!viewer&&['active','finished'].includes(c.phase)){
   body+='<p>Both players must agree before a spectator can watch.</p>'+form('consent',id+hidden('allow',!c.watchAllowed),c.watchAllowed?'Revoke spectator access':'Allow spectators');
   if(c.viewer)body+='<small>Spectator code</small>'+esc(c.viewer);
 }
 if(!viewer&&['waiting','active'].includes(c.phase))body+=form('close',id,'Close challenge');
 return card(title(c.game),body)+rooms;
}

function cupPanel(c){
 const intro='<section class="cup-hero"><small>DAILY CUP &nbsp; / &nbsp; '+esc(c.day)+'</small><h1>Five sums.<br>90 seconds.</h1><p>One free attempt per UTC day. Each correct answer earns 10 tournament points. Tied scores share a place.</p></section>';
 let content;
 if(!c.entry)content=card('Sum Sprint Cup','<p>Submit all five answers before the clock runs out. The timer keeps running when you leave. Standings show scores only. Tournament points never enter your wallet.</p>'+form('start',hidden('day',c.day),'Start my attempt'));
 else if(c.prompts)content=card('Finish all five','<strong id="cup-time" class="clock"></strong>'+
   form('submit',hidden('entry',c.entry)+c.prompts.map(([a,b],i)=>'<label class="sum-line"><span>'+Number(a)+' + '+Number(b)+' =</span><input required inputmode="numeric" type="number" min="0" max="999" name="answer'+i+'"></label>').join(''),'Submit answers'));
 else content=card(c.score===null?'Time expired':'Your score · '+Number(c.score)+' / 50','<p>Next cup opens at '+when(c.reset)+'.</p>');
 return intro+'<div class="split"><div>'+content+'</div><div>'+card('Today’s standings',list(c.standings,r=>
   '<b>#'+Number(r.place)+' &nbsp; '+Number(r.score)+' points</b> · '+Number(r.players)+' player'+(r.players===1?'':'s')+(c.score===r.score?' · You':''),'Be the first to finish today.')+refresh)+
   card('Your previous cups',list(c.history,r=>esc(r.day)+' · '+(r.score===null?'Expired':Number(r.score)+' points')))+'</div></div>';
}
