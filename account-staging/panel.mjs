import {esc,points,when,card,hidden,form,list,metric,refresh,ledger} from './shared.mjs';
export const sections=['Home','Games','Challenges','Wallet','Compound','Friends','Activity','Settings','Demo'];
const games=[
 ['wingo','Win Go','Choose a digit',0,9],['fived','5D','Predict the first of five digits',0,9],
 ['k3','K3','Choose the total of three dice',3,18],['trx','Trx Win Go','Choose a digit',0,9],
 ['motorace','MotoRace','Pick the winning rider',1,5],['sum','Sum Sprint','Solve the sum within five minutes']
];
const amount=(label,min=1,step='0.01')=>`<label>${label}<input name="amount" type="number" inputmode="decimal" step="${step}" min="${min}" required></label>`;
const tab=(name,label)=>`<button data-tab="${name}">${esc(label)}</button>`;
const gallery=()=>'<div class="gallery">'+games.map(([id,title])=>`<button data-game="${id}">${id==='sum'?'<span>8 + 7</span>':'<img alt="" src="/assets/'+id+'.webp">'}${title}</button>`).join('')+'<button data-tab="Friends"><span>× ○ ×</span>Tic-tac-toe</button></div>';
function play(d,id){
 const game=games.find(g=>g[0]===id);
 if(!game)return '';
 const [,title,help,min,max]=game,q=d.puzzle,last=d.games?.find(x=>x.game===id);
 const controls=id==='sum'?form('puzzle','<label>Difficulty<select name="level"><option>easy</option><option>medium</option><option>expert</option></select></label>','New puzzle')+
 (q?form('play',hidden('game',id)+hidden('challenge',q.challenge)+`<label>${Number(q.a)} + ${Number(q.b)} = ?<input type="number" name="pick" required></label>`,'Check answer'):''):
 form('play',hidden('game',id)+`<label>${help}<select name="pick">${Array.from({length:max-min+1},(_,i)=>'<option>'+(i+min)+'</option>').join('')}</select></label>`,'Play round');
 return card(title,'<p>'+esc(help)+'. No points at stake.</p>'+controls+(last?`<p class="result">${last.won?'Correct':'Try again'} · ${esc(last.outcome)}<small>Your pick · ${Number(last.pick)}</small></p>`:''));
}
function task(d){
 const t=d.today||d.settings,done=t.task==='login'?Number(!!d.today):Number((t.task==='skill'?t.skill:t.rounds)||0);
 const name={login:'Sign in',round:'Complete a solo round',skill:'Solve a Sum Sprint puzzle'}[t.task];
 return card('Daily task',`<p>${name} · ${done} / ${t.required}</p><progress value="${Math.min(t.required,done)}" max="${t.required}"></progress>
 <p>${Math.min(100,Math.floor(done*100/t.required))}% complete · Resets in <b id="countdown"></b></p>`+
 (t.paid_at?'<b>Credited +'+points(t.reward)+'</b>':d.settings.paused?'<p>Rewards paused</p>':done>=t.required&&d.player.compound?form('claim','','Process reward'):tab(done>=t.required?'Compound':'Games',done>=t.required?'Allocate points':'Start playing')));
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
export function render(d,view,selected,page,activity,duel){
 if(d.needsAcceptance)return card('Start free practice','<p>Practice terms & privacy · v1</p><p>Use your own account and play fairly. All credits are virtual. We store profile, device sessions, activity and request records to operate practice games and investigate reports. Friends see your display name and recent activity. Authorized staff review requests. Contact support in Settings about your data.</p>'+form('accept',hidden('version','practice-v1')+'<label class="check"><input type="checkbox" required>I accept the practice terms and privacy notice.</label>','Enter practice'));
 const a=d.player,t=d.today||d.settings;
 const metrics='<div class="metrics">'+metric('Practice',points(a.practice))+metric('Promotional',points(a.promo))+metric('Test purchases',points(a.sandbox))+metric('Compound',points(a.compound))+'</div>';
 const alert=d.settings.maintenance?'Maintenance in progress':Date.parse(a.excluded_until)>Date.now()?'Play paused until '+when(a.excluded_until):d.settings.announcement;
 const banner=alert?'<p class="result">'+esc(alert)+'</p>':'';
 if(view==='Wallet')return banner+metrics+card('Add coins','<p>Sandbox only · Proposed ₹1 per coin, minimum 100. No charge. Test purchases stay separate.</p>'+form('topup',amount('Test coins',100,'1'),'Simulate top-up'))+
 card('Convert My Coins','<p>Reserves practice points for a sandbox review. Rejection or cancellation returns them. Completion consumes the hold. No payout.</p>'+form('convert',amount('Practice points'),'Submit request'))+requests(d)+
 card('Transaction history',ledger(d.ledger)+(page?form('read',hidden('page',page-1),'Newer'):'')+(d.ledger?.length===20?form('read',hidden('page',page+1),'Older'):''));
 if(view==='Compound')return banner+card('Compound practice',metrics+`<p>Earned ${points(a.earned)} · ${t.bps/100}% after today’s task. No task means zero. No cash value.</p>
 <p>Next eligible reward estimate · ${points(Math.round(a.compound*t.bps/10000))}</p>`+
 form('allocate',amount('Move practice points permanently'),'Allocate'))+task(d)+card('Last 14 active days',list(d.days,x=>`<b>${esc(x.day)} · +${points(x.reward)}</b><meter min="0" max="${Math.max(1,...d.days.map(y=>y.reward||0))}" value="${Number(x.reward||0)}"></meter>`))+refresh;
 if(view==='Challenges')return banner+challengePanel(duel,d.friends);
 if(view==='Games')return banner+gallery()+play(d,selected)+card('Recent solo rounds',list(d.games,g=>esc(g.game)+' · '+esc(g.outcome)+' · '+(g.won?'Won':'Lost')+'<small>'+when(g.at)+'</small>'));
 if(view==='Friends')return banner+friends(d);
 if(view==='Activity')return banner+activityPanel(activity,d.stats);
 if(view==='Settings')return banner+card('Devices & sessions',list(activity.sessions,s=>'<b>'+(s.current?'Current session':'Other session')+'</b><p>'+esc(s.agent)+'</p>'+when(s.at))+'<div class="row"><button id="theme">Toggle dark mode</button><button id="remind">Remind me every 20 minutes</button></div>')+card('Help & responsible play','<details><summary>Can I cash out?</summary><p>No. All balances and requests are simulations.</p></details>'+
 form('ticket','<label>Contact support<input name="message" minlength="3" maxlength="500" required></label>','Send ticket')+list(d.tickets,t=>esc(t.message)+' · '+esc(t.reply||'Awaiting reply'))+
 form('exclude','<label class="check"><input type="checkbox" required>Pause games and top-ups for 24 hours. I cannot undo this.</label>','Start break'));
 return banner+`<dialog id="welcome"><h2>Welcome to Aurum Play</h2><p>10,000 free practice points are ready. Optional sandbox top-ups start at 100 test coins at a proposed ₹1 each. No charge or payouts.</p><div class="row"><button id="welcome-add">Explore top-ups</button><button id="welcome-skip">Maybe later</button></div></dialog>
 <section class="intro"><div><p class="eyebrow">VIRTUAL COINS · NO CASH VALUE</p><h1>${points(a.practice+a.promo+a.sandbox)}</h1>${tab('Wallet','View wallet')}</div><img alt="" src="/assets/rewards.webp"></section>`+metrics+
 '<div class="split">'+task(d)+card('Solo record','<h2>'+d.stats.won+' wins · '+(d.stats.played-d.stats.won)+' losses</h2><p>'+d.stats.played+' rounds · '+(d.friends||[]).filter(f=>f.state==='received').length+' friend requests</p>'+tab('Games','Play a round'))+'</div>'+requests(d)+'<a href="/classic/" target="_blank" rel="noopener">Open offline arcade · independent local progress ↗</a>';
}
function challengePanel(state,friends){
 const c=state.current;
 const title=id=>games.find(g=>g[0]===id)?.[1]||'Practice';
 const options=games.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('');
 const pickGame='<label>Game<select name="game">'+options+'</select></label>';
 const choices=(friends||[]).filter(f=>f.state==='friends').map(f=>'<option value="'+esc(f.code)+'">'+esc(f.name)+' · '+esc(f.code.slice(0,6))+'</option>').join('');
 const create=card('Play together','<p>Two players choose in private. A single correct answer wins. Matching results draw. No stakes, prizes or wallet changes. Rooms expire after 30 minutes.</p>'+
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
