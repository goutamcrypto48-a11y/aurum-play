import {makeCues} from '../feedback.mjs';
import { catalog,premieres,searchPremieres,lobbyCategory,filterOptions,spotlight,lobbyQuery,readArcadeSound,writeArcadeSound,mountReferenceUI,referenceMemoryLabel,referenceMemorySymbol,referenceMemoryBack } from '../catalog.mjs';
import { gamePack, mount } from './engine.mjs';
import { captureMotion,playMotion,neoArtPath } from './neo-motion.mjs';
let dispose;
import {
  memoryStart,
  memoryPick,
  memoryResolve,
  slideStart,
  slideMove,
  slideSolved,
  mergeStart,
  mergeMove,
  spawnTile,
  mergeOver,
  connectWinner,
  connectDrop,
  patternPick,
  reactionHit,
  nextTarget,
  words,
  scramble,
  correctWord,
  readRoundHistory,
  appendRoundHistory,
} from './rules.mjs';
const $ = (id) => document.getElementById(id),
  stage = $('stage'),
  controls = $('controls');
const originals = [
  [
    'memory',
    'Memory Match',
    'Memory',
    'Find six matching pairs.',
    'Turn over two cards. Match all six pairs in the fewest turns.',
    '2–4 min',
  ],
  [
    'merge',
    '2048 Merge',
    'Puzzle',
    'Combine tiles and reach 2048.',
    'Swipe or use the arrow controls. Equal tiles merge once per move. Aim for 2048.',
    '3–8 min',
  ],
  [
    'slide',
    'Tile Shift',
    'Puzzle',
    'Rebuild the numbered board.',
    'Move a tile next to the empty space. Arrange 1–8, with the blank at bottom right.',
    '2–5 min',
  ],
  [
    'connect',
    'Four in a Row',
    'Two player',
    'A classic local duel.',
    'Two players alternate dropping discs. Four in a row, column or diagonal wins.',
    '2–5 min',
  ],
  [
    'pattern',
    'Signal Sequence',
    'Memory',
    'Watch the lights. Repeat the pattern.',
    'Watch the labelled pads flash, then repeat the sequence. Each correct round adds a signal.',
    '1–3 min',
  ],
  [
    'reaction',
    'Quick Reflex',
    'Reflex',
    'Wait for green. Then tap.',
    'Start, wait for READY, then tap. Tapping early invalidates the attempt.',
    '30 sec',
  ],
  [
    'target',
    'Target Dash',
    'Reflex',
    'Hit twenty targets accurately.',
    'Tap the highlighted square. Your time starts at the first hit and ends at 20 hits.',
    '1–2 min',
  ],
  [
    'word',
    'Word Twist',
    'Word',
    'Unscramble the letters.',
    'Type the common English word formed by the letters. Use a hint or skip if you get stuck.',
    '1–5 min',
  ],
].map(([id, name, cat, desc, help, time]) => ({
  id,
  name,
  cat,
  desc,
  help,
  time,
}));
const marks = {
  SUN: '☀',
  MOON: '☾',
  STAR: '★',
  LEAF: '◆',
  GEM: '✦',
  WAVE: '≈',
};
const games = catalog.map((g) => ({
  ...g,
  ...originals.find((x) => x.id === g.id),
}));
// These side rounds share their host's pack and lifecycle, but keep separate scores.
const sideRounds=[
  ['javelin','Javelin Flight','sky-climb'],
  ['hand-duel','Hand Duel','dice-duel'],
  ['crown-flip','Crown Flip','prism-wheel']
].map(([id,name,host])=>({...games.find(g=>g.id===host),id,cover:id,name,host}));
const playable=[...games,...sideRounds,...premieres];
const dirs = [
  ['up', '↑'],
  ['left', '←'],
  ['down', '↓'],
  ['right', '→'],
];
let active = null,
  s = null,
  filter = 'All',
  sound = readArcadeSound(),
  cues = makeCues(),
  epoch = 0,
  scroll = false;
const timers = new Set();
function later(fn, ms) {
  const e = epoch,
    id = setTimeout(() => {
      timers.delete(id);
      if (e === epoch) fn();
    }, ms);
  timers.add(id);
}
function cancel() {
  globalThis.aurumFX?.cleanup();
  cues.silence();
  dispose?.();
  dispose = null;
  epoch++;
  for (const id of timers) clearTimeout(id);
  timers.clear();
}
function beep(cue='tap') {
  if(sound&&!document.hidden)cues.play(cue,active?.cat);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)cues.silence()});
const records = new Map();
function best(id, n, low = false) {
  const old = records.get(id);
  if (Number.isFinite(n) && (old == null || (low ? n < old : n > old)))
    records.set(id, n);
  return records.get(id) ?? '—';
}
function msg(t) {
  $('message').textContent = t;
}
function stats(...pairs) {
  const row=$('stats');
  while(row.childElementCount>pairs.length)row.lastElementChild.remove();
  pairs.forEach(([key,value],i)=>{
    let chip=row.children[i];
    const before=Number.parseFloat(chip?.lastChild.textContent);
    const changed=chip&&chip.firstChild.textContent===String(key)&&chip.lastChild.textContent!==String(value);
    if(!chip){
      chip=document.createElement('div');
      chip.append(document.createElement('small'),document.createElement('b'));
      row.append(chip);
    }
    if(chip.firstChild.textContent!==String(key))chip.firstChild.textContent=key;
    if(chip.lastChild.textContent!==String(value))chip.lastChild.textContent=value;
    if(changed&&/^(Pairs|Hits|Gems|Solved|Goals|Score|Cleared)$/.test(key)&&Number.parseFloat(value)>before)
      globalThis.aurumFX?.score(stage);
    if(changed&&/^(Pairs|Solved|Top tile|Best|Goals|Hits)$/.test(key)&&
      !matchMedia('(prefers-reduced-motion: reduce)').matches)
      chip.lastChild.animate?.([{transform:'scale(1.12)'},{transform:'scale(1)'}],{duration:170,easing:'ease-out'});
  });
}
function rng() {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}
function chooseWord(except) {
  const a = words.filter((w) => w !== except);
  return a[Math.floor(Math.random() * a.length)];
}
function init(id) {
  switch (id) {
    case 'memory':
      return memoryStart();
    case 'merge': {
      const n = {
        seed: (Math.random() * 4294967296) >>> 0,
        score: 0,
        history: [],
      };
      let r = () => {
        n.seed = (Math.imul(n.seed, 1664525) + 1013904223) >>> 0;
        return n.seed / 4294967296;
      };
      n.board = mergeStart(r);
      return n;
    }
    case 'slide':
      return { board: slideStart(), moves: 0, history: [] };
    case 'connect':
      return { board: Array(42).fill(0), player: 1, history: [] };
    case 'pattern':
      return { seq: [], index: 0, lit: -1, phase: 'idle', round: 0 };
    case 'reaction':
      return { phase: 'idle', readyAt: 0, ms: null };
    case 'target':
      return {
        target: nextTarget(-1),
        hits: 0,
        misses: 0,
        start: null,
        ms: null,
      };
    case 'word': {
      const word = chooseWord();
      return {
        word,
        letters: scramble(word),
        score: 0,
        hint: false,
        done: false,
      };
    }
  }
}
function setGuide(shown,focus=false){
  $('game-guide').classList.toggle('expanded',shown);
  if(shown)globalThis.aurumFX?.enter($('game-guide'));
  $('guide-button').setAttribute('aria-expanded',String(shown));
  $('guide-button').textContent=shown?'Close rules':'How to play';
  globalThis.aurumFX?.decorate($('guide-button'),'CircleHelp');
  if(focus&&shown){$('guide-title').focus({preventScroll:true});$('game-guide').scrollIntoView({block:'nearest'});}
  else if(focus)$('guide-button').focus({preventScroll:true});
}
$('guide-button').onclick=()=>setGuide(!$('game-guide').classList.contains('expanded'),true);
document.addEventListener('error',e=>{
  const img=e.target;
  if(!(img instanceof HTMLImageElement)||!img.src||img.dataset.retry===img.src)return;
  const source=img.src;img.dataset.retry=source;
  const retry=()=>{if(img.isConnected && img.src===source)img.src=source;};
  if(navigator.onLine)setTimeout(retry,800);
},true);
window.addEventListener('online',()=>{
  for(const img of document.images)if(img.src&&img.complete&&!img.naturalWidth)img.src=img.src;
});
const tips = {
  memory:'A turn counts when the second card turns over. Remember the symbols and their positions. Six perfect turns clear the board.',
  slide:'Keep the top row in order while moving the remaining tiles around the gap. Undo a move if it blocks your next tile.',
  connect:'Choose a column with room. Discs fall to the lowest space. Watch diagonals as well as rows and columns. A full board without a line is a draw.',
  pattern:'Wait for the lights to finish. Begin each answer with the first signal, then repeat the entire growing sequence.',
  reaction:'Let the waiting phase finish. The shorter the time between READY and your tap, the better.',
  word:'Rearrange every letter exactly once. Try the hint if you get stuck. Skipping replaces the current word.',
  'snakes-ladders':'Climb from the bottom of a ladder and slide from the head of a snake. Near 100 you may need to wait for the exact roll.',
  reversi:'Trap an uninterrupted line of opposing discs between your new disc and one of yours. Secure corners first because they cannot be flipped.',
  'dots-boxes':'Take the fourth edge to claim a square. Avoid giving away a third edge early. One move can finish two neighbouring squares.',
  mancala:'Count the pits to your store before choosing. An extra turn can set up a capture on the opposite side.',
  'nine-mens-morris':'A mill is three pieces on a single connected line. Look for a move that closes one mill while opening another.',
  'match-three':'Only adjacent swaps that make a match count. Look for intersections to start a chain as the board refills.',
  'bubble-shooter':'Choose a column with a matching group above it. Breaking its connection to the ceiling also drops unsupported bubbles.',
  nonogram:'Read a clue like 2 1 as two filled cells, a gap and a single filled cell. Compare row clues with column clues before filling a tile.',
  sokoban:'Stand behind a crate to push it. Leave an escape route. A crate pushed into an empty corner cannot be pulled back.',
  'word-search':'The two letters you select must be on one straight line. Scan for a first letter, then look at its neighbours for the second.',
  crossword:'Read your filled rows downwards as a check. Each column should answer the clue with the same number.',
  'word-guess':'Start with different vowels and common consonants. Keep confirmed letters in place and move any gold letters to new spaces.',
  'brick-breaker':'Follow the ball down to your bat and return it towards a gap in the bricks. Keep track of your three lives.',
  pong:'Guard the left edge. Return to the centre after each hit so you can reach the next shot in either direction.',
  'space-defender':'Line up underneath a crystal before firing. Clear the lowest crystals first to keep them from escaping.',
  'tower-defense':'Keep enough stars to build another tower. Place towers near turns so enemies stay in range longer.',
  'platform-dash':'Line up near the platform edge before jumping. Steer in the air and aim for the middle of the next platform.',
  'endless-runner':'Wait until the obstacle is close before jumping. Land in time for the next obstacle.',
  'maze-escape':'Only connected open cells can be entered. At a dead end, backtrack to the last fork and try another path.',
  'stack-tower':'Watch the moving edge. Drop when the two edges align. Every missed section leaves less room for the next slab.',
  'fruit-slice':'Use short strokes through clusters of fruit. Lift your finger before crossing a bomb.',
  'color-switch':'Time small jumps so the matching colour rotates into your path before the orb reaches the ring.',
  'rhythm-tap':'Watch the bottom timing line. Use a separate tap for each note, even if consecutive notes use the same lane.',
  pinball:'Time each flipper as the ball reaches it. A return towards the bumpers gives you more scoring chances.',
  'traffic-racer':'Look one car ahead. Make small corrections to pass without drifting into the next lane.',
  'kart-racing':'Begin turning before the centre of a bend. Staying on the track helps you keep pace with the other kart.',
  'drift-challenge':'Steer into bends, then release as the road straightens. Keep the car on the track while sliding.',
  'parking-puzzle':'Clear a route to the right edge. Move blocking cars along their own axis before moving the red car.',
  'air-hockey':'Drag from your own half towards the top goal. Return to cover the middle of your goal after each attack.',
  basketball:'Watch the hoop for a full sweep. Release a little ahead of it to allow time for the ball to travel.',
  'football-penalty':'Pick a point inside the goal as the keeper moves away. Each of your five taps uses one attempt.',
  'cricket-batting':'Time your swing at the crease. Save your wickets while you try to score through twelve deliveries.',
  'table-tennis':'Move the bat under the ball before its return. At ten points each, keep playing until someone leads by two.',
  bowling:'Aim through the front pins on the first roll. For a spare, line up with the pins left standing.',
  'mini-golf':'Tap close to the ball for a soft putt. Use a wall to change direction when the bunker blocks the direct route.',
  archery:'Watch the moving sight approach the centre. Stop it as close to the bullseye as you can. A perfect round scores 100.',

  chess:'White moves first. Protect your king from check. Castling needs a clear, safe path. En passant is available only on the immediate reply. Checkmate wins. Stalemate is a draw.',
  checkers:'Take a jump when one is available. If the same piece can capture again, continue with it. Reach the far edge to crown a king.',
  ludo:'Gold and Blue share this device. Numbers on a circle count the pawns. Use the pawn buttons after rolling. A move past home is illegal.',
  jigsaw:'Each tile stays upright. The gold outline marks your first choice. Match the edges and corners to the complete picture above.',
  sudoku:'Start with a row or box with only a few blanks. Check its column before choosing a digit.',
  minesweeper:'Numbers include the diagonal neighbours. Flags help mark danger. To win, uncover every safe cell.',
  snake:'A direct reversal is blocked. Plan a turn before the edge. Pause before leaving the screen.',
  carrom:'Keep a disc in play for the queen. If you miss the cover, the queen returns to the board.',
  battleships:'In two-player mode give the device to the other player at each handover. Only reveal your own turn.',
  merge:'Slide once per move. A newly merged tile cannot merge again on the same turn. Leave an empty square for the next tile.',
  target:'The timer starts on your first correct tap. Aim for a clean round with no misses.',
};
const covers =
  'IntersectionObserver' in window
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) {
              const img = entry.target;
              img.src = img.dataset.src;
              covers.unobserve(img);
            }
        },
        { rootMargin: '160px' },
      )
    : null;
let lastFilter, lastQuery;
function cards() {
  const q = $('search').value.trim().toLowerCase();
  if (lastFilter === filter && lastQuery === q) return;
  lastFilter = filter;
  lastQuery = q;
  covers?.disconnect();
  const categories = filterOptions(games);
  $('filters').innerHTML = categories
    .map(
      (c) =>
        '<button data-filter="' +
        c +
        '" aria-pressed="' +
        (c === filter) +
        '">' +
        c +
        '</button>',
    )
    .join('');
  const visible = [...searchPremieres(q,filter),...lobbyQuery(games,filter,q)];
  const extras=$('extras');
  extras.hidden=filter!==spotlight||!!q;
  if(!extras.hidden&&!extras.childElementCount){
    for(const game of [...sideRounds,games.find(g=>g.id==='cricket-batting')]){
      const b=document.createElement('button');
      b.dataset.open=game.id;b.textContent=game.name;
      extras.append(b);
    }
  }
  $('cards').innerHTML =
    visible
      .map((g) => {
        const account = g.number <= 7;
        const start = account
          ? '<a href="/#play=' + g.id + '"'
          : '<button data-open="' + g.id + '"';
        return (
          '<article class="card">' +
          start +
          ' class="game-card"><div class="cover"><img loading="lazy" decoding="async" width="640" height="400" alt="" data-src="' +
          artPath(g) +
          '"><span>' +
          (g.premiere?'NEW':String(g.number).padStart(2, '0')) +
          '</span><span class="cover-category" aria-hidden="true">'+lobbyCategory(g)+'</span></div><div class="card-info"><div><small>' +
          lobbyCategory(g) +
          ' · ' +
          (account ? 'Sign in' : 'Free play') +
          '</small><h3>' +
          g.name +
          '</h3></div><span class="play-icon" aria-hidden="true">▶</span></div>' +
          (account ? '</a>' : '</button>') +
          '</article>'
        );
      })
      .join('') || '<p class="empty">No games match your search.</p>';
  for (const image of $('cards').querySelectorAll('img[data-src]')) {
    if (covers) covers.observe(image);
    else image.src = image.dataset.src;
  }
}
// Round summaries are local to this tab. Never publish unverified scores.
const historyKey='aurum-local-round-history-v1';
const logs=(()=>{try{return readRoundHistory(sessionStorage.getItem(historyKey),playable.map(g=>g.id))}catch{return new Map()}})();
function logRound(text){
 if(!active)return;
 beep('round');
 if(/cleared|you win|board full|solved|all pairs|summit|perfect game|^won|^victory/i.test(text))globalThis.aurumFX?.score(stage,true);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   $('message').animate?.([{opacity:.7,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:200,easing:'ease-out'});
 appendRoundHistory(logs,active.id,text,new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}));
 try{sessionStorage.setItem(historyKey,JSON.stringify([...logs]))}catch{}
 if(!$('session-log').hidden)showLog();
}
function showLog(){
 const list=$('session-log'),rows=logs.get(active.id)||[];
 list.replaceChildren();
 const title=document.createElement('p');
 title.textContent=rows.length?'This browser tab · Latest first':'Finish a round to see your results here.';
 list.append(title);
 for(const row of rows){
   const entry=document.createElement('div'),at=document.createElement('time');
   at.textContent=row.at;entry.append(at,row.text);list.append(entry);
 }
}
// Keep the board and controls in view on short phones. Older browsers
// retain the inline tools if the native dismissible popover is unavailable.
const compactTools=matchMedia('(orientation:portrait) and (max-height:735px)');
function placeTools(){
 const tools=$('round-tools');
 if(!tools?.hidePopover)return;
 if(tools.matches(':popover-open'))tools.hidePopover();
 tools.toggleAttribute('popover',compactTools.matches);
 $('round-more').hidden=!compactTools.matches;
}
placeTools();
compactTools.addEventListener?.('change',placeTools);
$('round-tools').addEventListener('toggle',e=>{
 if(e.newState==='open'&&stage.dataset.transport==='playing')
   controls.querySelector('[data-transport]')?.click();
});
function dock(panel){
 if(!panel&&$('round-tools').hasAttribute('popover'))$('round-tools').hidePopover();
 for(const [key,id] of [['recent','session-log'],['related','game-list']]){
  const visible=key===panel&&$(id).hidden;
  $(id).hidden=!visible;$(key).setAttribute('aria-expanded',String(visible));
  if(!visible)continue;
  if(key==='recent')showLog();
  else {
   $(id).replaceChildren();
   const suggestions=active.premiere?[...premieres,...games.filter(g=>['high-low','twenty-one','meld-sprint','sky-climb'].includes(g.id))]:
     games.filter(g=>g.number>7).sort((a,b)=>Number(b.cat===active.cat)-Number(a.cat===active.cat));
   for(const game of suggestions.filter(g=>g.id!==active.id).slice(0,6)){
    const b=document.createElement('button'),image=document.createElement('img');
    image.src=artPath(game);image.alt='';b.dataset.open=game.id;
    b.append(image,game.name);$(id).append(b);
   }
  }
  globalThis.aurumFX?.enter($(id));
  $(id).scrollIntoView({block:'nearest'});
 }
}
$('recent').onclick=()=>dock('recent');
$('related').onclick=()=>dock('related');
const artPath=neoArtPath;
function start(id) {
  const next=playable.find(g=>g.id===id);
  if(!next){lobby();return;}
  if(next.number<=7){location.assign('/#play='+next.id);return;}
  dock(null);
  cancel();
  touch=null;
  active=next;
  stage.replaceChildren();
  delete stage.dataset.transport;
  controls.replaceChildren();
  msg('');
  stats();
  s = init(id);
  $('lobby').hidden = true;
  $('game').hidden = false;
  stage.className = 'stage stage-' + id;
  const alternative=active.host?games.find(g=>g.id===active.host):sideRounds.find(g=>g.host===active.id);
  $('alternative').hidden=!alternative;
  if(alternative){
    $('alternative').textContent='Play '+alternative.name+' →';
    $('alternative').dataset.open=alternative.id;
  }
  $('game-title').textContent = active.name;
  document.title=active.name+' · Aurum Play';
  $('game-kicker').textContent = active.cat.toUpperCase();
  $('game-tag').textContent =
    id === 'connect' ? 'LOCAL TWO PLAYER' : 'FREE SKILL GAME';
  const cover=artPath(active);
  $('game').dataset.category=active.cat;
  $('detail-cover').src = $('mini-cover').src = cover;
  $('detail-cover').alt = active.name + ' cover';
  $('guide-title').textContent=active.name;
  $('cloud-hint').hidden=!['slide','sokoban','maze-escape','nonogram','sudoku','jigsaw','word-search','crossword'].includes(id);
  $('game-tips').textContent=tips[id]||'Use Restart to start a fresh round. Your current moves will be cleared.';
  setGuide(false);
  document.body.classList.add('in-game');
  $('restart').before($('sound'));
  $('game-help').textContent = active.help || '';
  if (active.number > 15) {
    dispose = mount(active, {
      sideRound:active.host?active.id:null,
      logRound,
      artwork: $('detail-cover'),
      stage,
      controls,
      stats,
      msg,
      beep,
      later,
      help: $('game-help'),
      tag: $('game-tag'),
    });
  } else render();
  window.scrollTo(0, 0);
  $('game-title').focus({ preventScroll: true });
  globalThis.aurumFX?.enter($('game-title'));
}
function lobby() {
  document.title='Aurum Play · Arcade';
  touch=null;
  document.body.classList.remove('in-game');
  document.querySelector('.top-actions').prepend($('sound'));
  cancel();
  const old = active;
  active = null;
  s = null;
  $('game').hidden = true;
  $('lobby').hidden = false;
  cards();
  mountReferenceUI(document,games);
  if (scroll) {
    scroll = false;
    $('collection').scrollIntoView({ block: 'start' });
  } else if (old) {
    document
      .querySelector('[data-open="' + old.id + '"]')
      ?.focus({ preventScroll: true });
  }
}
function route() {
  if(location.hash==='#spotlight'){
    filter=spotlight;
    $('search').value='';
    scroll=true;
  }
  const id = location.hash.match(/^#game=([a-z0-9-]+)$/)?.[1];
  if (playable.some((g) => g.id === id)) {
    if (active?.id !== id) start(id);
  } else lobby();
}
function open(id) {
  if (active?.id === id) start(id);
  else {
    location.hash = 'game=' + id;
    // Render on the input task. The hashchange handler ignores an active game.
    route();
  }
}
const btn = (action, label, key, extra = '') =>
  '<button data-do="' +
  action +
  '" data-key="' +
  key +
  '" ' +
  extra +
  '>' +
  label +
  '</button>';
function render() {
  if (!active) return;
  const focus = document.activeElement?.dataset?.key;
  const memoryBefore=active.id==='memory' ? captureMotion(stage,'memory') : null;
  let summary='';
  let h = '';
  controls.innerHTML = '';
  switch (active.id) {
    case 'memory': {
      const pairs = s.matched.length / 2;
      if(pairs===6)summary='All pairs · '+s.moves+' turns';
      if (pairs === 6) best('memory', s.moves, true);
      stats(
        ['Pairs', pairs + '/6'],
        ['Turns', s.moves],
        ['Best', best('memory')],
      );
      // Preserve the card nodes, focus, and in-flight flips between taps.
      if (!stage.firstElementChild) {
        stage.innerHTML = '<div class="board memory-board" aria-label="Memory cards">' +
          s.deck.map((_, i) => '<button data-do="memory" data-i="'+i+'" data-key="m'+i+
            '" class="memory-card" aria-label="Card '+(i+1)+' hidden">'+
            '<span class="card-turn" aria-hidden="true"><span class="card-side card-back"><span>'+
            referenceMemoryBack+'</span><small>AURUM</small></span>'+
            '<span class="card-side card-face"><span></span><small></small></span></span></button>').join('')+'</div>';
      }
      const cards = stage.firstElementChild.children;
      s.deck.forEach((v,i) => {
        const card=cards[i], matched=s.matched.includes(i), shown=matched||s.open.includes(i);
        const disabled=shown||s.open.length===2;
        if (card.disabled!==disabled) card.disabled=disabled;
        if (shown===card.classList.contains('revealed') && matched===card.classList.contains('matched')) return;
        card.classList.remove('neo-reveal','neo-match');
        card.classList.toggle('revealed',shown);
        card.classList.toggle('matched',matched);
        const label=shown ? referenceMemoryLabel(v) : '';
        card.setAttribute('aria-label','Card '+(i+1)+' '+(label||'hidden'));
        const face=card.querySelector('.card-face');
        face.firstElementChild.innerHTML=shown ? referenceMemorySymbol(v) : '';
        face.lastElementChild.textContent=label;
      });
      msg(
        pairs === 6
          ? 'All six pairs found!'
          : s.open.length === 2
            ? 'Checking your pair…'
            : s.open.length === 1
              ? 'Find its matching card.'
              : 'Choose any two cards.',
      );
      break;
    }
    case 'merge': {
      const top = Math.max(...s.board);
      if(mergeOver(s.board))summary='Final score · '+s.score;
      stats(['Score', s.score], ['Top tile', top], ['Best', best('merge')]);
      h =
        '<div class="board merge-board" aria-label="2048 board">' +
        s.board
          .map(
            (v) =>
              '<div class="merge-cell ' +
              (v ? 'tile tile-' + Math.min(v, 2048) : '') +
              '">' +
              (v || '') +
              '</div>',
          )
          .join('') +
        '</div>';
      controls.innerHTML =
        '<div class="direction-pad">' +
        dirs
          .map(([dir, label]) =>
            btn(
              'direction',
              label,
              dir,
              'data-dir="' + dir + '" aria-label="Move ' + dir + '"',
            ),
          )
          .join('') +
        '</div>' +
        btn('undo', '↶ Undo', 'undo', s.history.length ? '' : 'disabled');
      msg(
        mergeOver(s.board)
          ? 'No moves left. Restart or undo.'
          : top >= 2048
            ? 'You reached 2048! Keep going or restart.'
            : 'Combine equal tiles using the arrows or swipe.',
      );
      break;
    }
    case 'slide': {
      const done = slideSolved(s.board);
      if (done) best('slide', s.moves, true);
      if(done)summary='Solved · '+s.moves+' moves';
      stats(['Moves', s.moves], ['Best', best('slide')]);
      h =
        '<div class="board slide-board" aria-label="Sliding puzzle">' +
        s.board
          .map((v, i) =>
            v
              ? btn(
                  'slide',
                  v,
                  's' + v,
                  'class="slide-tile" data-i="' +
                    i +
                    '" aria-label="Move tile ' +
                    v +
                    '"',
                )
              : '<div class="blank" aria-label="Empty space"></div>',
          )
          .join('') +
        '</div>';
      controls.innerHTML = btn(
        'undo',
        '↶ Undo move',
        'undo',
        s.history.length ? '' : 'disabled',
      );
      msg(
        done
          ? 'Puzzle solved! ' + s.moves + ' moves.'
          : 'Tap a neighbouring tile to move it.',
      );
      break;
    }
    case 'connect': {
      const w = connectWinner(s.board),
        full = s.board.every(Boolean);
      if(w||full)summary=w?'Player '+w+' wins':'Draw';
      stats(
        ['Turn', w ? 'Finished' : full ? 'Draw' : 'Player ' + s.player],
        ['Moves', s.board.filter(Boolean).length],
      );
      h =
        '<div class="connect-wrap"><div class="column-controls">' +
        Array.from({ length: 7 }, (_, i) =>
          btn(
            'drop',
            '↓',
            'c' + i,
            'data-i="' +
              i +
              '" aria-label="Column ' +
              (i + 1) +
              '" ' +
              (w || full || s.board[i] ? 'disabled' : ''),
          ),
        ).join('') +
        '</div><div class="board connect-board" aria-label="Connect four board">' +
        s.board
          .map(
            (v, i) =>
              '<div class="disc p' +
              v +
              '" aria-label="Row ' +
              (Math.floor(i / 7) + 1) +
              ', column ' +
              ((i % 7) + 1) +
              ': ' +
              (v ? 'Player ' + v : 'Empty') +
              '">' +
              (v === 1 ? '●' : v === 2 ? '◆' : '') +
              '</div>',
          )
          .join('') +
        '</div></div>';
      controls.innerHTML = btn(
        'undo',
        '↶ Undo turn',
        'undo',
        s.history.length ? '' : 'disabled',
      );
      msg(
        w
          ? 'Player ' + w + ' wins!'
          : full
            ? 'It is a draw.'
            : 'Player ' + s.player + ' — choose a column.',
      );
      break;
    }
    case 'pattern': {
      if(s.phase==='lost')summary=s.round+' rounds complete';
      stats(['Round', s.round], ['Best', best('pattern')]);
      h =
        '<div class="board pattern-board">' +
        ['A', 'B', 'C', 'D']
          .map((v, i) =>
            btn(
              'pattern',
              v,
              'p' + i,
              'class="pattern-pad pad-' +
                i +
                (s.lit === i ? ' lit' : '') +
                '" data-i="' +
                i +
                '" ' +
                (s.phase === 'input' ? '' : 'disabled'),
            ),
          )
          .join('') +
        '</div>';
      controls.innerHTML = btn(
        'pattern-start',
        s.phase === 'lost' ? 'Try again' : 'Start sequence',
        'pattern-start',
        'class="primary" ' +
          (['watch', 'input', 'next'].includes(s.phase) ? 'disabled' : ''),
      );
      msg(
        s.phase === 'watch'
          ? (s.lit<0?'Watch the sequence.':'Watch signal '+['A','B','C','D'][s.lit]+'.')
          : s.phase === 'input'
            ? 'Repeat the sequence: ' + s.index + '/' + s.seq.length
            : s.phase === 'next'
              ? 'Correct! Next round…'
              : s.phase === 'lost'
                ? 'Not quite. Completed ' + s.round + ' rounds.'
                : 'Start when ready.',
      );
      break;
    }
    case 'reaction': {
      if(s.phase==='done')summary=s.ms+' ms';
      stats(
        ['Last time', s.ms === null ? '—' : s.ms + ' ms'],
        ['Best', best('reaction')],
      );
      const label = {
        idle: 'Start test',
        waiting: 'Wait…',
        ready: 'TAP NOW',
        early: 'Too soon · retry',
        done: s.ms + ' ms · try again',
      }[s.phase];
      h = btn(
        'reaction',
        '<span aria-hidden="true">↯</span><strong>' +
          label +
          '</strong><small>' +
          (s.phase === 'ready'
            ? 'READY'
            : s.phase === 'waiting'
              ? 'DO NOT TAP YET'
              : 'Tap the panel') +
          '</small>',
        'reaction',
        'class="reaction-area reaction-' + s.phase + '"',
      );
      msg(
        s.phase === 'early'
          ? 'You tapped before the signal. Start another test.'
          : s.phase === 'done'
            ? 'Reaction recorded on this device.'
            : s.phase === 'waiting'
              ? 'Wait for the green READY signal.'
              : s.phase === 'ready'
                ? 'Tap now.'
                : 'Tap to begin.',
      );
      break;
    }
    case 'target': {
      if(s.hits>=20)summary=(s.ms/1000).toFixed(2)+' s · '+s.misses+' misses';
      stats(
        ['Targets', s.hits + '/20'],
        ['Misses', s.misses],
        ['Time', s.ms === null ? '—' : (s.ms / 1000).toFixed(2) + 's'],
      );
      h =
        '<div class="board target-board">' +
        Array.from({ length: 16 }, (_, i) =>
          btn(
            'target',
            s.target === i && s.hits < 20 ? '◎' : '·',
            't' + i,
            'data-i="' +
              i +
              '" aria-label="Square ' +
              (i + 1) +
              (s.target === i && s.hits < 20 ? ' target' : '') +
              '" class="target-cell ' +
              (s.target === i && s.hits < 20 ? 'target-on' : '') +
              '" ' +
              (s.hits >= 20 ? 'disabled' : ''),
          ),
        ).join('') +
        '</div>';
      msg(
        s.hits >= 20
          ? 'Completed in ' +
              (s.ms / 1000).toFixed(2) +
              ' seconds with ' +
              s.misses +
              ' misses.'
          : 'Hit the highlighted target. ' + (20 - s.hits) + ' remaining.',
      );
      break;
    }
    case 'word': {
      if(s.done)summary='Solved · '+s.word;
      stats(['Solved', s.score], ['Best', best('word')]);
      h =
        '<div class="word-stage"><div class="word-letters" aria-label="Scrambled letters">' +
        [...s.letters].map((v) => '<span>' + v + '</span>').join('') +
        '</div><p>' +
        (s.done
          ? 'Correct answer: ' + s.word
          : s.hint
            ? 'Hint: begins with ' + s.word[0]
            : 'Unscramble the letters') +
        '</p><form id="guess"><label for="word-input">Your answer</label><div class="guess-row"><input id="word-input" name="word" autocomplete="off" spellcheck="false" maxlength="16" required ' +
        (s.done ? 'disabled' : '') +
        '><button class="primary" ' +
        (s.done ? 'disabled' : '') +
        '>Check</button></div></form></div>';
      controls.innerHTML =
        btn('hint', 'Show hint', 'hint', s.hint || s.done ? 'disabled' : '') +
        btn('next-word', s.done ? 'Next word →' : 'Skip word →', 'next-word');
      msg(
        s.done ? 'Nicely done. Choose another word.' : 'Use each letter once.',
      );
      break;
    }
  }
  if(summary&&!s.reported)logRound(summary);
  s.reported=!!summary;
  // The original eight skill games share a clear replay affordance. Keep the
  // game's existing undo and next-word controls available where applicable.
  if(summary&&['memory','merge','slide','connect','target'].includes(active.id)){
    controls.insertAdjacentHTML('beforeend',btn('replay','Play again','replay','class="primary"'));
  }
  const previous=active.id==='memory' ? memoryBefore : captureMotion(stage,active.id);
  if (active.id !== 'memory') stage.innerHTML = h;
  playMotion(stage,active.id,previous);
  if (focus) {
    const f = [
      ...stage.querySelectorAll('[data-key]'),
      ...controls.querySelectorAll('[data-key]'),
    ].find((b) => b.dataset.key === focus);
    if (f && !f.disabled) f.focus({ preventScroll: true });
  }
}
function patternRound() {
  s.seq.push(Math.floor(Math.random() * 4));
  s.index = 0;
  s.phase = 'watch';
  s.lit = -1;
  render();
  let i = 0;
  const pulse = () => {
    if (i >= s.seq.length) {
      s.phase = 'input';
      s.lit = -1;
      render();
      return;
    }
    s.lit = s.seq[i++];
    render();
    beep();
    later(() => {
      s.lit = -1;
      render();
      later(pulse, 180);
    }, 420);
  };
  later(pulse, 250);
}
function action(a, b) {
  if (!active) return;
  if(a==='replay'){start(active.id);return;}
  const i = Number(b?.dataset?.i);
  beep(a==='memory'||a==='slide'||a==='drop'?'tile':'tap');
  switch (a) {
    case 'memory': {
      const n = memoryPick(s, i);
      if (n === s) return;
      s = n;
      render();
      if (n.open.length === 2)
        later(() => {
          const oldCount=s.matched.length;
          s = memoryResolve(s);
          if(s.matched.length>oldCount&&s.matched.length<12)beep('match');
          render();
        }, n.deck[n.open[0]] === n.deck[n.open[1]] ? 300 : 540);
      break;
    }
    case 'slide': {
      if (slideSolved(s.board)) return;
      const n = slideMove(s.board, i);
      if (n === s.board) return;
      s.history.push({ board: s.board, moves: s.moves });
      s.board = n;
      s.moves++;
      render();
      break;
    }
    case 'direction': {
      const n = mergeMove(s.board, b.dataset.dir);
      if (!n.changed) return;
      s.history.push({ board: s.board, score: s.score, seed: s.seed });
      if (s.history.length > 100) s.history.shift();
      s.board = spawnTile(n.board, rng);
      s.score += n.score;
      best('merge', s.score);
      render();
      break;
    }
    case 'drop': {
      const n = connectDrop(s.board, i, s.player);
      if (n === s.board) return;
      s.history.push({ board: s.board, player: s.player });
      s.board = n;
      if (!connectWinner(n)) s.player = 3 - s.player;
      render();
      break;
    }
    case 'undo': {
      const prev = s.history?.pop();
      if (prev) {
        Object.assign(s, prev);
        render();
      }
      break;
    }
    case 'pattern-start':
      if (['idle', 'lost'].includes(s.phase)) {
        s.seq = [];
        s.round = 0;
        patternRound();
      }
      break;
    case 'pattern': {
      if (s.phase !== 'input') return;
      const r = patternPick(s.seq, s.index, i);
      if (r === 'miss') {
        s.phase = 'lost';
        render();
      } else if (r === 'complete') {
        s.round++;
        best('pattern', s.round);
        s.phase = 'next';
        render();
        later(patternRound, 600);
      } else {
        s.index++;
        render();
      }
      break;
    }
    case 'reaction': {
      if (['idle', 'done', 'early'].includes(s.phase)) {
        s.phase = 'waiting';
        s.ms = null;
        render();
        later(
          () => {
            if (s.phase === 'waiting') {
              s.phase = 'ready';
              s.readyAt = performance.now();
              render();
            }
          },
          1000 + Math.random() * 2400,
        );
      } else {
        const h = reactionHit(s.phase, performance.now(), s.readyAt);
        if (h?.early) {
          cancel();
          s.phase = 'early';
          render();
        } else if (h?.ms !== undefined) {
          s.ms = h.ms;
          s.phase = 'done';
          best('reaction', h.ms, true);
          render();
        }
      }
      break;
    }
    case 'target': {
      if (s.hits >= 20) return;
      if (i === s.target) {
        const now = performance.now();
        s.start ??= now;
        s.hits++;
        if (s.hits === 20) s.ms = Math.round(now - s.start);
        else s.target = nextTarget(i);
      } else s.misses++;
      render();
      break;
    }
    case 'hint':
      s.hint = true;
      render();
      $('word-input')?.focus();
      break;
    case 'next-word':
      s.word = chooseWord(s.word);
      s.letters = scramble(s.word);
      s.hint = false;
      s.done = false;
      render();
      $('word-input')?.focus();
      break;
  }
}
// Do not preload every tile on hover or scroll. A failed import is handled
// by mount's existing offline/reload path when the player actually opens it.
function prepareGame(e) {
  if (!navigator.onLine || navigator.connection?.saveData || e.button > 0) return;
  const tile = e.target.closest?.('button[data-open]');
  if (!tile || tile.disabled || (e.type === 'focusin' && !tile.matches(':focus-visible'))) return;
  const game = playable.find(g => g.id === tile.dataset.open);
  if (game?.number > 15) gamePack(game.number,game.premiere).catch(() => {});
}
document.addEventListener('pointerdown', prepareGame, {passive:true});
document.addEventListener('focusin', prepareGame);
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.open) {
    open(b.dataset.open);
    return;
  }
  if (b.dataset.filter) {
    filter = b.dataset.filter;
    if(filter===spotlight||location.hash==='#spotlight')history.replaceState(null,'',location.pathname+location.search+(filter===spotlight?'#spotlight':''));
    cards();
    [...$('filters').querySelectorAll('button')]
      .find((x) => x.dataset.filter === filter)
      ?.focus();
    return;
  }
  if (b.dataset.nav) {
    scroll = b.dataset.nav === 'collection';
    if (location.hash) location.hash = '';
    else lobby();
    return;
  }
  if (b.id === 'sound') {
    sound = writeArcadeSound(!sound);
    b.textContent = sound ? 'Sound on' : 'Sound off';
    b.setAttribute('aria-pressed', String(sound));
    if(sound)beep('start');else cues.silence();
    return;
  }
  if (b.id === 'back') {
    location.hash = '';
    return;
  }
  if (b.id === 'restart' && active) {
    start(active.id);
    return;
  }
  if (b.dataset.do) action(b.dataset.do, b);
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'guess') return;
  e.preventDefault();
  if (active?.id !== 'word' || s.done) return;
  if (correctWord(s.word, new FormData(e.target).get('word'))) {
    s.done = true;
    s.score++;
    best('word', s.score);
    beep();
    render();
  } else {
    msg('Not quite. Try rearranging the same letters.');
    $('word-input')?.focus();
  }
});
document.addEventListener('keydown', (e) => {
  if(e.key==='Escape'&&$('game-guide').classList.contains('expanded')){
    e.preventDefault();setGuide(false,true);return;
  }
  if (
    active?.id !== 'merge' ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches?.('input,textarea,select')
  )
    return;
  const dir = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
  }[e.key];
  if (dir) {
    e.preventDefault();
    action('direction', { dataset: { dir } });
  }
});
let touch = null;
stage.addEventListener('pointerdown', (e) => {
  if (active?.id === 'merge' && e.pointerType === 'touch')
    touch = { x: e.clientX, y: e.clientY };
});
stage.addEventListener('pointerup', (e) => {
  if (!touch || active?.id !== 'merge') {
    touch = null;
    return;
  }
  const dx = e.clientX - touch.x,
    dy = e.clientY - touch.y;
  touch = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > 35)
    action('direction', {
      dataset: {
        dir:
          Math.abs(dx) > Math.abs(dy)
            ? dx > 0
              ? 'right'
              : 'left'
            : dy > 0
              ? 'down'
              : 'up',
      },
    });
});
stage.addEventListener('pointercancel', () => {
  touch = null;
});
$('search').addEventListener('input', cards);
window.addEventListener('hashchange', route);
// A cached page may restore its DOM after its timers and input listeners were
// disposed. Recreate the round instead of presenting a frozen game.
window.addEventListener('pagehide', cancel);
function paintSoundPreference(){sound=readArcadeSound();if(!sound)cues.silence();$('sound').textContent=sound?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(sound));}
window.addEventListener('pageshow',event=>{
  paintSoundPreference();
  if(!event.persisted)return;
  const id=location.hash.match(/^#game=([a-z0-9-]+)$/)?.[1];
  if(playable.some(g=>g.id===id))start(id);
  else lobby();
});
paintSoundPreference();
route();
