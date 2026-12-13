import { GAME_CONFIG, createOutcome, validateStake, evaluateSelection, reserveRound, settleRound, cancelRound, selectionLabel, formatTime } from './game-rules.js';

const RIDERS = ['#ff8b9a', '#87dce6', '#caff53', '#8ce5c0', '#c6a6ff'];
const DICE_PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };

function dice(face, spinning = false) {
  return `<span class="g-die ${spinning ? 'rolling' : ''}" aria-label="Die ${face}">${Array.from({length:9}, (_,i)=>`<i class="${DICE_PIPS[face].includes(i+1)?'on':''}"></i>`).join('')}</span>`;
}
function bike() {
  return '<svg viewBox="0 0 64 34" fill="none" aria-hidden="true"><circle cx="13" cy="25" r="8" fill="#171b1d" stroke="#a9b0b0" stroke-width="3"/><circle cx="51" cy="25" r="8" fill="#171b1d" stroke="#a9b0b0" stroke-width="3"/><path d="M12 24 25 12H42L51 24M25 12l8 14H17M32 26l8-14" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="m29 13 6-9 10 2-4 9" fill="currentColor"/><circle cx="39" cy="4" r="4" fill="#f5f3e9"/></svg>';
}

export function mountGame(container, params, ctx) {
  const gameId = GAME_CONFIG[params.gameId] ? params.gameId : GAME_CONFIG[params.id] ? params.id : 'wingo';
  const config = GAME_CONFIG[gameId];
  let duration = config.durations.includes(Number(params.duration)) ? Number(params.duration) : config.durations[0];
  let position = 0;
  let selection = null;
  let activeRound = null;
  let lastOutcome = null;
  let historyTab = 'results';
  let interval = null;
  let disposed = false;
  let audioContext = null;
  let roundSerial = 0;
  const esc = ctx.esc;
  const format = ctx.format;
  const title = config.title;
  const initialState = ctx.getState();
  const gameAccent = {wingo:'#caff53',k3:'#87dce6',fived:'#c6a6ff',trx:'#87dce6',motorace:'#ff8b9a'}[gameId];

  container.innerHTML = `<div class="games-page game-${gameId}" style="--game-accent:${gameAccent}">
    <header class="g-header"><button type="button" class="g-icon-button" data-action="back" aria-label="Back to games">${ctx.icon('back',22)}</button><div><span class="g-brand-line">AURUM PLAY</span><h1>${esc(title)}</h1><span class="g-subtitle">${esc(config.subtitle)}</span></div><button type="button" class="g-icon-button" data-action="rules" aria-label="How to play">${ctx.icon('help',22)}</button></header>
    <section class="g-wallet" aria-label="Practice wallet"><div><span class="g-overline">PRACTICE BALANCE</span><strong data-balance>${format(initialState.balance)} <small>credits</small></strong></div><div class="g-wallet-tools"><button class="g-sound g-icon-button" type="button" data-action="sound" aria-label="${initialState.preferences.sound?'Mute sounds':'Enable sounds'}" aria-pressed="${!!initialState.preferences.sound}">${ctx.icon('volume',22)}</button><span class="g-demo-pill">PRACTICE</span></div></section>
    <div class="g-intro">${ctx.icon('help',18)}<span>Virtual credits. No cash value.</span><button type="button" data-action="rules">How to play</button></div>
    <div class="g-duration-group" role="group" aria-label="Round duration">${config.durations.map(value=>`<button type="button" data-duration="${value}" class="${value===duration?'active':''}" aria-pressed="${value===duration}">${ctx.icon('clock',20)}<strong>${value<60?value+'s':value/60+' min'}</strong><span>Round</span></button>`).join('')}</div>
    <section class="g-arena" aria-label="${esc(title)} play area"><div class="g-arena-head"><div><span class="g-overline" data-round-label>READY TO PLAY</span><strong data-round-title>Make your selection</strong></div><div class="g-timer" aria-label="Time remaining" data-timer>${formatTime(6)}</div></div><div data-stage>${stageMarkup()}</div><div class="g-arena-bottom"><span data-stage-caption>${gameId==='trx'?'Local practice result · no blockchain connection':'Your next result appears here'}</span><span class="g-round-status" data-round-status>Ready</span></div></section>
    <section class="g-choice-panel" aria-labelledby="g-choice-title"><div class="g-choice-heading"><h2 id="g-choice-title">${gameId==='motorace'?'Choose your rider':gameId==='k3'?'Choose a total':gameId==='fived'?'Choose a position':'Choose a result'}</h2><button type="button" class="g-text-button" data-action="random">Random pick</button></div>${gameId==='fived'?`<div class="g-position-tabs" role="group" aria-label="5D position">${['A','B','C','D','E','Sum'].map((n,i)=>`<button type="button" data-position="${i===5?'sum':i}" aria-pressed="${i===0}" class="${i===0?'active':''}">${n}</button>`).join('')}</div>`:''}<div data-choices>${choiceMarkup()}</div></section>
    <form class="g-ticket" data-ticket-form novalidate><div class="g-ticket-title"><div><span class="g-overline">YOUR SELECTION</span><strong data-selection>Choose a result above</strong></div><div class="g-potential-wrap"><span>Possible credits</span><strong class="g-potential" data-potential>—</strong></div></div><label class="g-amount-label" for="g-practice-amount">Practice amount <span>credits</span></label><div class="g-amount-control"><button type="button" data-amount-step="-10" aria-label="Decrease by ten credits">−</button><input id="g-practice-amount" name="stake" type="number" min="1" max="10000" step="0.01" value="10" inputmode="decimal" autocomplete="off" aria-describedby="g-amount-error"><button type="button" data-amount-step="10" aria-label="Increase by ten credits">+</button></div><div class="g-amount-presets" role="group" aria-label="Practice amount presets">${[10,50,100,500].map(n=>`<button type="button" data-amount="${n}" class="${n===10?'active':''}">${n}</button>`).join('')}</div><div id="g-amount-error" class="g-field-error" role="alert"></div><label class="g-speed"><input type="checkbox" data-quick checked><span>Quick practice <small>6-second rounds</small></span><span class="g-toggle" aria-hidden="true"></span></label><button type="submit" class="g-start" data-start>${ctx.icon('play',19)}<span>Play practice round</span></button><button class="g-reveal" type="button" data-action="reveal" hidden>Reveal result now</button><p class="g-ticket-note">Your selection is locked while a round is playing.</p></form>
    <section class="g-last-result" data-result-panel aria-live="polite" hidden></section>
    <section class="g-history"><div class="g-history-tabs" role="tablist" aria-label="Game information"><button id="g-tab-results" role="tab" type="button" data-tab="results" aria-selected="true" aria-controls="g-history-panel" tabindex="0">Game history</button><button id="g-tab-chart" role="tab" type="button" data-tab="chart" aria-selected="false" aria-controls="g-history-panel" tabindex="-1">Chart</button><button id="g-tab-mine" role="tab" type="button" data-tab="mine" aria-selected="false" aria-controls="g-history-panel" tabindex="-1">My rounds</button></div><div id="g-history-panel" data-history-content role="tabpanel" aria-labelledby="g-tab-results" tabindex="0"></div></section>
    <p class="g-footnote">Play at your own pace. Practice credits have no cash value.</p>
  </div>`;
  const root = container.querySelector('.games-page');
  const q = selector => root.querySelector(selector);
  const stakeInput = q('[name="stake"]');
  renderHistory();

  function stageMarkup() {
    if (gameId==='k3') return `<div class="g-dice-stage" aria-label="Three dice">${[1,3,5].map(n=>dice(n)).join('')}<span class="g-dice-sum" data-sum>Σ —</span></div>`;
    if (gameId==='fived') return `<div class="g-digit-reels">${'ABCDE'.split('').map((letter,i)=>`<div class="g-digit-column ${i===position?'highlight':''}"><span>${letter}</span><strong data-digit="${i}">?</strong></div>`).join('')}</div><div class="g-sum-line">Combined total <strong data-sum>—</strong></div>`;
    if (gameId==='motorace') return `<div class="g-race-track" aria-label="Five lane circuit">${RIDERS.map((color,i)=>`<div class="g-race-lane"><span class="g-lane-number" style="color:${color}">${i+1}</span><div class="g-racer" data-racer="${i+1}" style="color:${color}">${bike()}</div><i class="g-finish-line"></i></div>`).join('')}</div>`;
    if (gameId==='trx') return '<div class="g-trx-stage"><div class="g-trx-orbit"></div><span class="g-trx-number" data-number>?</span><span class="g-local-chip">LOCAL</span></div><div class="g-hash-display" data-hash>A fresh local hash is generated each round</div>';
    return '<div class="g-orb-stage"><span class="g-orbit orbit-one"></span><span class="g-orbit orbit-two"></span><span class="g-number-orb" data-number>?</span><span class="g-spark spark-one">✦</span><span class="g-spark spark-two">✧</span></div>';
  }

  function selectButton(kind, value, label, cls='') {
    const selected = selection && selection.kind===kind && String(selection.value)===String(value) && (gameId!=='fived'||selection.position===position);
    return `<button type="button" class="g-choice ${cls} ${selected?'selected':''}" data-choice="${kind}" data-value="${value}" aria-pressed="${!!selected}">${label}</button>`;
  }

  function choiceMarkup() {
    if (gameId==='motorace') return `<div class="g-rider-choices">${RIDERS.map((color,i)=>selectButton('rider',i+1,`<span style="--rider-color:${color}">${bike()}</span><strong>Rider ${i+1}</strong><small>4×</small>`,'g-rider-choice')).join('')}</div>`;
    if (gameId==='k3') return `<div class="g-trait-grid">${selectButton('size','big','Big <small>11–18</small>','g-choice-big')}${selectButton('size','small','Small <small>3–10</small>','g-choice-small')}${selectButton('parity','odd','Odd')}${selectButton('parity','even','Even')}</div><span class="g-choice-subheading">Exact sum</span><div class="g-sum-choices">${Array.from({length:16},(_,i)=>selectButton('sum',i+3,String(i+3),'g-sum-choice')).join('')}</div>`;
    const numbers = `<div class="g-number-choices">${Array.from({length:10},(_,n)=>selectButton('number',n,`<span>${n}</span>`,`g-number-choice ${n%2?'g-green':'g-red'} ${[0,5].includes(n)?'g-violet-edge':''}`)).join('')}</div>`;
    if (gameId==='fived') return `${position==='sum'?'<p class="g-position-help">Choose the range or parity of all five digits added together.</p>':numbers}<div class="g-trait-grid">${selectButton('size','big',`Big <small>${position==='sum'?'23–45':'5–9'}</small>`,'g-choice-big')}${selectButton('size','small',`Small <small>${position==='sum'?'0–22':'0–4'}</small>`,'g-choice-small')}${selectButton('parity','odd','Odd')}${selectButton('parity','even','Even')}</div>`;
    return `<div class="g-color-choices">${selectButton('color','green','<span>●</span> Green','g-green')}${selectButton('color','violet','<span>◆</span> Violet','g-violet')}${selectButton('color','red','<span>■</span> Red','g-red')}</div>${numbers}<div class="g-size-choices">${selectButton('size','big','Big <small>5–9</small>','g-choice-big')}${selectButton('size','small','Small <small>0–4</small>','g-choice-small')}</div>`;
  }

  function renderChoices() {
    const restoreFocus = q('[data-choices]').contains(document.activeElement);
    q('[data-choices]').innerHTML = choiceMarkup();
    q('[data-selection]').textContent = selectionLabel(selection);
    updatePotential();
    if (restoreFocus) q('[data-choices] .selected')?.focus({preventScroll:true});
  }

  function updatePotential() {
    q('[data-selection]').textContent = selection ? selectionLabel(selection) : 'Choose a result above';
    const mock = createOutcome(gameId,()=>.5);
    const multiplier = selection ? evaluateSelection(gameId,selection,mock).multiplier : 0;
    const amount = Number(stakeInput.value);
    q('[data-potential]').textContent = multiplier && Number.isFinite(amount) && amount>0 ? `${multiplier}× · ${format(amount*multiplier)}` : '—';
    root.querySelectorAll('[data-amount]').forEach(button=>button.classList.toggle('active',Number(button.dataset.amount)===amount));
  }

  function updateWallet() { q('[data-balance]').innerHTML = `${format(ctx.getState().balance)} <small>credits</small>`; }

  function showRules() {
    const common = '<p>This is a practice game. Credits are virtual, stay in this browser and have no cash value. Every result is generated for this practice round.</p>';
    const details = {
      wingo: '<p>One digit from 0–9 is drawn. Odd digits are green, even digits red. Digits 0 and 5 also count as violet. Big is 5–9; Small is 0–4.</p><ul><li>Exact digit: 9×</li><li>Red, Green, Big or Small: 1.8×</li><li>Violet: 4×</li></ul>',
      trx: '<p>This is a local number game. No cryptocurrency wallet, chain data, or blockchain connection is used. The final decimal digit of the generated local hash is the result.</p><p>Digit, color and range rules match this demo’s Win Go: exact digit 9×, red/green/big/small 1.8×, violet 4×.</p>',
      k3: '<p>Three six-sided dice are rolled. Small totals are 3–10; Big totals are 11–18. Odd/even refers to the sum.</p><ul><li>Exact total: 6×</li><li>Big, Small, Odd or Even: 1.8×</li></ul>',
      fived: '<p>Five digits are drawn for positions A–E. Choose a position, then a digit, range or parity. The Sum tab uses all five digits added together: Small 0–22, Big 23–45.</p><ul><li>Exact position digit: 9×</li><li>Range or parity: 1.8×</li></ul>',
      motorace: '<p>Choose one of five riders. Each practice round generates a new finishing order. The animation reveals that order; it is not a live race.</p><p>A matching winner returns 4× the selected practice amount.</p>',
    };
    ctx.openModal({ title: `${title} · practice rules`, html: `${common}${details[gameId]}<p><strong>How a round works:</strong> select a result, choose 1–10,000 credits, then start. Multipliers show the total returned, including the selected amount. A losing round returns zero. Quick mode takes 6 seconds; switch it off to use the selected full duration. Reveal now skips the wait in this local demo.</p><p>Leaving an unfinished round cancels it and returns its credits. Results are generated locally and are not predictions of any real game.</p>`, actions:[{label:'Got it',primary:true,onClick:close=>close()}] });
  }

  function setRunning(running) {
    root.classList.toggle('g-running',running);
    root.querySelectorAll('[data-choice],[data-position],[data-duration],[data-amount],[data-amount-step],[data-quick],[data-action="random"]').forEach(element=>element.disabled=running);
    stakeInput.disabled=running;
    q('[data-start]').disabled=running;
    q('[data-start] span').textContent=running?'Round in progress…':'Play practice round';
    q('[data-action="reveal"]').hidden=!running;
  }

  function startRound(event) {
    event.preventDefault();
    if (activeRound || disposed) return;
    q('#g-amount-error').textContent='';
    if (!selection) { q('#g-amount-error').textContent='Choose a result before starting.'; q('[data-choices] button')?.focus(); return; }
    const valid=validateStake(stakeInput.value,ctx.getState().balance);
    if (!valid.ok) { q('#g-amount-error').textContent=valid.message; stakeInput.focus(); return; }
    const seconds=q('[data-quick]').checked?6:duration;
    const round={id:`${gameId}-${Date.now()}-${++roundSerial}`,game:gameId,title,stake:valid.stake,selection:{...selection},outcome:createOutcome(gameId),start:Date.now(),seconds};
    try { ctx.updateState(state=>reserveRound(state,round)); }
    catch(error) { q('#g-amount-error').textContent=error.message; return; }
    // A store can reject an update rather than throwing; never animate an unreserved round.
    if (!ctx.getState().history.some(entry=>entry.id===round.id&&entry.status==='pending')) { q('#g-amount-error').textContent='The round could not be started. Please try again.'; return; }
    activeRound=round;
    setRunning(true);
    updateWallet();
    q('[data-stage]').innerHTML=stageMarkup();
    q('[data-result-panel]').hidden=true;
    q('[data-round-label]').textContent=q('[data-quick]').checked?'QUICK PRACTICE ROUND':'FULL PRACTICE ROUND';
    q('[data-round-title]').textContent=selectionLabel(selection);
    q('[data-stage-caption]').textContent=gameId==='motorace'?'Riders are on the circuit':gameId==='trx'?'Generating a local result…':'Your practice round is running';
    q('[data-round-status]').textContent='Playing';
    sound(360,.08);
    tick();
    interval=setInterval(tick,100);
    renderHistory();
  }

  function tick() {
    if (!activeRound || disposed) return;
    const elapsed=(Date.now()-activeRound.start)/1000;
    const progress=Math.min(1,elapsed/activeRound.seconds);
    const timer=formatTime(activeRound.seconds-elapsed);
    if(q('[data-timer]').textContent!==timer)q('[data-timer]').textContent=timer;
    root.style.setProperty('--round-progress',progress);
    const motionReduced=ctx.getState().preferences.reducedMotion || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
    if(gameId==='motorace'&&!motionReduced){
      const trackWidth=q('.g-race-track').clientWidth;
      const travel=Math.max(0,trackWidth-100);
      root.querySelectorAll('[data-racer]').forEach(element=>{
        const lane=Number(element.dataset.racer);
        const rank=activeRound.outcome.ranking.indexOf(lane);
        const base=Math.pow(progress,.8+(rank*.08))*(1-rank*.055);
        const ripple=Math.sin(elapsed*(1.9+lane*.21))*.012*Math.sin(Math.PI*progress);
        element.style.transform=`translateX(${Math.max(0,base+ripple)*travel}px)`;
      });
    } else if(!motionReduced){
      if(gameId==='k3')q('[data-stage]').querySelectorAll('.g-die').forEach(element=>element.classList.add('rolling'));
      else if(gameId==='fived')root.querySelectorAll('[data-digit]').forEach((digit,i)=>digit.textContent=String((Math.floor(elapsed*12)+i*3)%10));
      else q('[data-number]').textContent=String(Math.floor(elapsed*10)%10);
    }
    if(progress>=1)finishRound();
  }

  function finishRound() {
    if(!activeRound||disposed)return;
    const round=activeRound;
    const revealHadFocus=q('[data-action="reveal"]')===document.activeElement;
    activeRound=null;
    clearInterval(interval); interval=null;
    ctx.updateState(state=>settleRound(state,round.id,round.outcome));
    const entry=ctx.getState().history.find(item=>item.id===round.id);
    if(entry?.status==='cancelled') {
      setRunning(false);
      q('[data-timer]').textContent='00:00';
      q('[data-round-label]').textContent='ROUND CANCELLED';
      q('[data-round-title]').textContent='Practice credits returned';
      q('[data-round-status]').textContent='Cancelled';
      q('[data-stage-caption]').textContent='This practice round was cancelled in another session';
      q('[data-stage]').innerHTML=stageMarkup();
      updateWallet();
      const panel=q('[data-result-panel]');
      panel.hidden=false;
      panel.classList.remove('g-won');
      panel.innerHTML=`<span class="g-result-icon">${ctx.icon('refresh',26)}</span><div><strong>Round cancelled</strong><p>Your practice round was cancelled in another session.</p><span>${format(entry.reward)} practice credits returned</span></div><button type="button" data-action="again" aria-label="Play again">${ctx.icon('play',18)}<span>Play again</span></button>`;
      renderHistory();
      if(revealHadFocus)panel.querySelector('[data-action="again"]')?.focus({preventScroll:true});
      return;
    }
    lastOutcome=round.outcome;
    setRunning(false);
    q('[data-timer]').textContent='00:00';
    q('[data-round-label]').textContent='ROUND COMPLETE';
    q('[data-round-title]').textContent=gameId==='motorace'?`Rider ${lastOutcome.winner} wins`:`Result: ${lastOutcome.display}`;
    q('[data-round-status]').textContent='Complete';
    q('[data-stage-caption]').textContent='New practice round ready when you are';
    paintOutcome(lastOutcome);
    updateWallet();
    const won=entry?.status==='won';
    const panel=q('[data-result-panel]');
    panel.hidden=false;
    panel.classList.toggle('g-won',won);
    panel.innerHTML=`<span class="g-result-icon">${ctx.icon(won?'trophy':'refresh',26)}</span><div><strong>${won?'Nice match!':'A different result this time'}</strong><p>${esc(selectionLabel(round.selection))} · Result ${esc(lastOutcome.display)}</p><span>${won?`+${format(entry.reward)} practice credits`:`${format(round.stake)} practice credits used`}</span></div><button type="button" data-action="again" aria-label="Play again">${ctx.icon('play',18)}<span>Play again</span></button>`;
    renderHistory();
    if(revealHadFocus)panel.querySelector('[data-action="again"]')?.focus({preventScroll:true});
    if(won)sound(720,.12);else sound(240,.08);
  }

  function paintOutcome(outcome) {
    if(gameId==='k3')q('[data-stage]').innerHTML=`<div class="g-dice-stage">${outcome.dice.map(face=>dice(face)).join('')}<span class="g-dice-sum">Σ ${outcome.sum}</span></div>`;
    else if(gameId==='fived'){root.querySelectorAll('[data-digit]').forEach((digit,i)=>digit.textContent=outcome.digits[i]);q('[data-sum]').textContent=outcome.sum;}
    else if(gameId==='motorace'){
      const travel=Math.max(0,q('.g-race-track').clientWidth-100);
      root.querySelectorAll('[data-racer]').forEach(element=>{const rank=outcome.ranking.indexOf(Number(element.dataset.racer));element.style.transform=`translateX(${travel*(1-rank*.055)}px)`;element.classList.toggle('winner',rank===0);});
    }else {q('[data-number]').textContent=outcome.number;q('[data-number]').dataset.color=outcome.colors[0];if(gameId==='trx')q('[data-hash]').textContent=outcome.hash;}
  }

  function renderHistory() {
    const history=(ctx.getState().history||[]).filter(entry=>entry.game===gameId);
    const complete=history.filter(entry=>entry.status==='won'||entry.status==='lost');
    const content=q('[data-history-content]');
    if(historyTab==='chart'){
      const outcomes=complete.slice(0,30).map(entry=>entry.outcome).filter(Boolean);
      const labels=gameId==='motorace'?[1,2,3,4,5]:gameId==='k3'?Array.from({length:16},(_,i)=>i+3):Array.from({length:10},(_,i)=>i);
      const frequencies=labels.map(n=>outcomes.filter(o=>(gameId==='k3'?o.sum:gameId==='motorace'?o.winner:o.number)===n).length);
      const max=Math.max(1,...frequencies);
      content.innerHTML=`<div class="g-chart-head"><strong>${gameId==='fived'?'Position A result frequency':'Result frequency'}</strong><span>${outcomes.length} local rounds</span></div><div class="g-bar-chart" aria-label="Frequency of your local results">${labels.map((n,i)=>`<div><span class="g-bar-count">${frequencies[i]}</span><i style="height:${Math.max(3,(frequencies[i]/max)*100)}px"></i><b>${n}</b></div>`).join('')}</div><p class="g-chart-note">Past practice results do not predict future results.</p>`;
      return;
    }
    const list=historyTab==='results'?complete:history;
    if(!list.length){content.innerHTML=`<div class="g-empty">${ctx.icon('history',32)}<strong>Your first round starts here</strong><p>${historyTab==='results'?'Completed results will appear after you play.':'Your selections and practice credits will be recorded here.'}</p></div>`;return;}
    content.innerHTML=`<div class="g-table-wrap"><table class="g-round-table"><thead><tr><th>Round</th><th>${historyTab==='results'?'Result':'Selection'}</th><th>${historyTab==='results'?'Range':'Credits'}</th></tr></thead><tbody>${list.slice(0,20).map(entry=>{
      const outcome=entry.outcome;
      const summary=outcome?(gameId==='k3'?outcome.sum:gameId==='fived'?outcome.digits.join(''):gameId==='motorace'?`#${outcome.winner}`:outcome.number):'—';
      const range=outcome?(gameId==='k3'?(outcome.sum>=11?'Big':'Small'):gameId==='fived'?`Σ ${outcome.sum}`:gameId==='motorace'?outcome.ranking.join('·'):outcome.size):entry.status;
      return `<tr><td><strong>${esc(entry.id.slice(-8))}</strong><small>${new Date(entry.at).toLocaleTimeString('en-IN', {hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})} IST</small></td><td>${historyTab==='results'?`<b class="g-result-number ${outcome?.colors?.[0]||''}">${esc(summary)}</b>`:`<strong>${esc(selectionLabel(entry.selection))}</strong><small>${esc(entry.status)}</small>`}</td><td>${historyTab==='results'?`<span class="g-table-tag">${esc(range)}</span>`:`<strong class="${entry.status==='won'?'positive':''}">${entry.status==='pending'?'Pending':entry.status==='cancelled'?'Returned':entry.reward>0?'+'+format(entry.reward):'−'+format(entry.stake)}</strong>`}</td></tr>`;
    }).join('')}</tbody></table></div><p class="g-table-caption">${list.length} local ${list.length===1?'round':'rounds'} · showing ${Math.min(20,list.length)}</p>`;
  }

  function sound(frequency,length) {
    if(!ctx.getState().preferences.sound)return;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      audioContext ||= new Audio();
      if(audioContext.state==='suspended')audioContext.resume();
      const oscillator=audioContext.createOscillator();const gain=audioContext.createGain();
      oscillator.frequency.value=frequency;gain.gain.setValueAtTime(.045,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+length);
      oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start();oscillator.stop(audioContext.currentTime+length);
    }catch{/* Audio is optional; blocked audio must not interrupt a round. */}
  }

  function onClick(event) {
    const button=event.target.closest('button');if(!button||button.disabled)return;
    const action=button.dataset.action;
    if(action==='back'){ctx.navigate('catalog');return;}
    if(action==='rules'){showRules();return;}
    if(action==='sound'){
      ctx.updateState(state=>({...state,preferences:{...state.preferences,sound:!state.preferences.sound}}));
      const on=ctx.getState().preferences.sound;button.setAttribute('aria-pressed',String(on));button.setAttribute('aria-label',on?'Mute sounds':'Enable sounds');ctx.toast(on?'Game sounds enabled':'Game sounds muted');sound(520,.07);return;
    }
    if(action==='reveal'){finishRound();return;}
    if(action==='again'){q('[data-ticket-form]').requestSubmit();return;}
    if(button.dataset.tab){historyTab=button.dataset.tab;root.querySelectorAll('[data-tab]').forEach(tab=>{tab.setAttribute('aria-selected',String(tab===button));tab.tabIndex=tab===button?0:-1;});q('[data-history-content]').setAttribute('aria-labelledby',button.id);renderHistory();return;}
    if(activeRound)return;
    if(button.dataset.duration){duration=Number(button.dataset.duration);root.querySelectorAll('[data-duration]').forEach(tab=>{const active=tab===button;tab.classList.toggle('active',active);tab.setAttribute('aria-pressed',String(active));});q('[data-timer]').textContent=formatTime(q('[data-quick]').checked?6:duration);return;}
    if(button.dataset.position){position=button.dataset.position==='sum'?'sum':Number(button.dataset.position);selection=null;root.querySelectorAll('[data-position]').forEach(tab=>{tab.classList.toggle('active',tab===button);tab.setAttribute('aria-pressed',String(tab===button));});root.querySelectorAll('.g-digit-column').forEach((col,i)=>col.classList.toggle('highlight',position===i));renderChoices();return;}
    if(button.dataset.choice){selection={kind:button.dataset.choice,value:button.dataset.value,...(gameId==='fived'?{position}:{})};renderChoices();q('#g-amount-error').textContent='';sound(440,.045);return;}
    if(button.dataset.amount){stakeInput.value=button.dataset.amount;updatePotential();return;}
    if(button.dataset.amountStep){stakeInput.value=Math.max(1,Math.min(10000,(Number(stakeInput.value)||0)+Number(button.dataset.amountStep)));updatePotential();return;}
    if(action==='random'){
      const buttons=Array.from(root.querySelectorAll('[data-choice]'));const random=buttons[Math.floor(Math.random()*buttons.length)];random?.click();return;
    }
  }
  function onGameKeydown(event){
    const tab=event.target.closest('[data-tab]');
    if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const tabs=[...root.querySelectorAll('[data-tab]')];
    const index=tabs.indexOf(tab);
    const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
    event.preventDefault();tabs[next].click();tabs[next].focus();
  }
  function onChange(event){if(event.target.matches('[data-quick]'))q('[data-timer]').textContent=formatTime(event.target.checked?6:duration);}
  root.addEventListener('click',onClick);
  root.addEventListener('change',onChange);
  root.addEventListener('keydown',onGameKeydown);
  stakeInput.addEventListener('input',updatePotential);
  q('[data-ticket-form]').addEventListener('submit',startRound);

  return function cleanup() {
    if(disposed)return;
    disposed=true;
    clearInterval(interval);
    if(activeRound){const id=activeRound.id;activeRound=null;ctx.updateState(state=>cancelRound(state,id));}
    if(audioContext)audioContext.close().catch(()=>{});
    root.removeEventListener('click',onClick);
    root.removeEventListener('change',onChange);
    root.removeEventListener('keydown',onGameKeydown);
    stakeInput.removeEventListener('input',updatePotential);
    q('[data-ticket-form]')?.removeEventListener('submit',startRound);
  };
}
