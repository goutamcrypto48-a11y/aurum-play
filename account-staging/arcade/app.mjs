import { catalog } from '../catalog.mjs';
import { mount } from './engine.mjs';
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
const dirs = [
  ['up', '↑'],
  ['left', '←'],
  ['down', '↓'],
  ['right', '→'],
];
let active = null,
  s = null,
  filter = 'All',
  sound = false,
  audio = null,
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
  dispose?.();
  dispose = null;
  epoch++;
  for (const id of timers) clearTimeout(id);
  timers.clear();
}
function beep() {
  if (!sound) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const o = audio.createOscillator(),
      g = audio.createGain(),
      t = audio.currentTime;
    o.frequency.value = 520;
    g.gain.setValueAtTime(0.035, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(g);
    g.connect(audio.destination);
    o.start();
    o.stop(t + 0.08);
  } catch {}
}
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
  $('stats').innerHTML = pairs
    .map(([k, v]) => '<div><small>' + k + '</small><b>' + v + '</b></div>')
    .join('');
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
function cards() {
  covers?.disconnect();
  const q = $('search').value.trim().toLowerCase();
  const categories = ['All', ...new Set(games.map((g) => g.cat))];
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
  const visible = games.filter(
    (g) =>
      (filter === 'All' || g.cat === filter) &&
      [g.name, g.cat, g.desc || ''].join(' ').toLowerCase().includes(q),
  );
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
          ' class="game-card"><div class="cover"><img loading="lazy" decoding="async" width="640" height="400" alt="" data-src="/art/' +
          g.cover +
          '.webp"><span>' +
          String(g.number).padStart(2, '0') +
          '</span></div><div class="card-info"><div><small>' +
          g.cat +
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
function start(id) {
  cancel();
  active = games.find((g) => g.id === id);
  if (!active || active.number <= 7) {
    lobby();
    return;
  }
  s = init(id);
  $('lobby').hidden = true;
  $('game').hidden = false;
  stage.className = 'stage stage-' + id;
  $('game-title').textContent = active.name;
  $('game-kicker').textContent = active.cat.toUpperCase();
  $('game-tag').textContent =
    id === 'connect' ? 'LOCAL TWO PLAYER' : 'FREE SKILL GAME';
  $('detail-cover').src = '/art/' + active.cover + '.webp';
  $('game-help').textContent = active.help || '';
  if (active.number > 15) {
    dispose = mount(active, {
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
}
function lobby() {
  cancel();
  const old = active;
  active = null;
  s = null;
  $('game').hidden = true;
  $('lobby').hidden = false;
  cards();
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
  const id = location.hash.match(/^#game=([a-z0-9-]+)$/)?.[1];
  if (games.some((g) => g.id === id)) {
    if (active?.id !== id) start(id);
  } else lobby();
}
function open(id) {
  if (active?.id === id) start(id);
  else location.hash = 'game=' + id;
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
  let h = '';
  controls.innerHTML = '';
  switch (active.id) {
    case 'memory': {
      const pairs = s.matched.length / 2;
      if (pairs === 6) best('memory', s.moves, true);
      stats(
        ['Pairs', pairs + '/6'],
        ['Turns', s.moves],
        ['Best', best('memory')],
      );
      h =
        '<div class="board memory-board" aria-label="Memory cards">' +
        s.deck
          .map((v, i) => {
            const shown = s.open.includes(i) || s.matched.includes(i),
              matched = s.matched.includes(i);
            return (
              '<button data-do="memory" data-i="' +
              i +
              '" data-key="m' +
              i +
              '" aria-label="Card ' +
              (i + 1) +
              (shown ? ' ' + v : ' hidden') +
              '" class="memory-card ' +
              (shown ? 'revealed ' : '') +
              (matched ? 'matched' : '') +
              '" ' +
              (matched || s.open.includes(i) || s.open.length === 2
                ? 'disabled'
                : '') +
              '><span>' +
              (shown ? marks[v] : '✧') +
              '</span><small>' +
              (shown ? v : 'AURUM') +
              '</small></button>'
            );
          })
          .join('') +
        '</div>';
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
          ? 'Watch the sequence.'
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
  stage.innerHTML = h;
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
  const i = Number(b?.dataset?.i);
  beep();
  switch (a) {
    case 'memory': {
      const n = memoryPick(s, i);
      if (n === s) return;
      s = n;
      render();
      if (n.open.length === 2)
        later(() => {
          s = memoryResolve(s);
          render();
        }, 650);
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
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.open) {
    open(b.dataset.open);
    return;
  }
  if (b.dataset.filter) {
    filter = b.dataset.filter;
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
    sound = !sound;
    b.textContent = sound ? 'Sound on' : 'Sound off';
    b.setAttribute('aria-pressed', String(sound));
    beep();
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
window.addEventListener('pagehide', cancel);
route();
