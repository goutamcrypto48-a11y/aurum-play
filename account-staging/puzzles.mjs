import { catalog } from './catalog.mjs';
import { esc, when } from './shared.mjs';
const games = ['slide', 'maze-escape', 'sokoban', 'nonogram', 'sudoku', 'jigsaw', 'word-search', 'crossword'];
const guides = [
  'Slide a tile next to the empty space. Arrange 1–8 in reading order with the gap at the end.',
  'Move the gold pawn to the green exit. Tap an adjacent space or use the arrow keys.',
  'Push each crate onto a green target. Crates move one square at a time and cannot be pulled.',
  'Numbers show consecutive filled squares, separated by gaps. Tap to fill, mark empty with ×, then clear.',
  'Select a blank and choose a digit. Use each digit once in every row, column and outlined box.',
  'Choose two picture pieces to swap. Match the preview using as few swaps as you can.',
  'Select the two ends of a word. Search across, down and diagonally in either direction.',
  'Use the same clues across and down. Select a square and enter a letter. Verify the filled grid to check your answers.',
];
const title = (id) => catalog.find((g) => g.id === id);
const clue = (bits) =>
  bits
    .split(/[^1]+/)
    .filter(Boolean)
    .map((s) => s.length)
    .join(' ') || '0';
export function solved(l, b) {
  if (l.game === 'sudoku') {
    const n=l.width, w=Math.sqrt(n);
    if(b.includes('0'))return false;
    for(let i=0;i<n;i++){
      for(const series of [j=>n*i+j,j=>n*j+i,j=>(w*Math.floor(i/w)+Math.floor(j/w))*n+(i%w)*w+j%w]){
        if(new Set(Array.from({length:n},(_,j)=>b[series(j)])).size!==n)return false;
      }
    }
    return true;
  }
  if(l.game==='jigsaw')return [...b].every((v,i)=>v.charCodeAt(0)===65+i);
  if(l.game==='word-search')return [...b].filter(v=>/[a-z]/.test(v)).length===l.clues.words.join('').length;
  if(l.game==='crossword')return l.complete || !b.includes('.');
  if (l.game === 'slide') return b === '123456780';
  if (l.game === 'maze-escape') return b.endsWith('@');
  if (l.game === 'sokoban') return l.clues.goals.every((i) => b[i] === '$');
  const n = l.width;
  return (
    l.clues.rows.every(
      (r, i) => clue(b.slice(i * n, i * n + n)) === r.join(' '),
    ) &&
    l.clues.cols.every(
      (r, i) =>
        clue([...b].filter((_, j) => j % n === i).join('')) === r.join(' '),
    )
  );
}
export function move(l, board, j) {
  const n = l.width,
    b = [...board],
    i = b.indexOf(l.game === 'slide' ? '0' : '@');
  const near = (x, y) =>
    Math.abs((x % n) - (y % n)) +
      Math.abs(Math.floor(x / n) - Math.floor(y / n)) ===
    1;
  if(!Number.isSafeInteger(j)||j<0)return null;
  if(['sudoku','jigsaw','word-search','crossword'].includes(l.game)){
    const k=Math.floor(j/100);j%=100;
    if(j>=b.length)return null;
    if(l.game==='sudoku'||l.game==='crossword'){
      const digit=l.game==='sudoku';
      if(digit?(k>n||l.clues.fixed[j]!=='0'):k>26)return null;
      const v=digit?String(k):k?String.fromCharCode(k+64):'.';
      if(b[j]===v)return null;
      b[j]=v;
    }else{
      if(k>=b.length||k===j)return null;
      if(l.game==='jigsaw')[b[k],b[j]]=[b[j],b[k]];
      else{
        const dx=Math.abs(k%n-j%n),dy=Math.abs(Math.floor(k/n)-Math.floor(j/n));
        if(dx&&dy&&dx!==dy)return null;
        const span=Math.max(dx,dy);
        let word='';
        for(let t=0;t<=span;t++){
          const idx=k+t*(j-k)/span;
          word+=b[idx].toUpperCase();b[idx]=b[idx].toLowerCase();
        }
        if(!l.clues.words.some(x=>x===word||[...x].reverse().join('')===word)||b.join('')===board)return null;
      }
    }
    return b.join('');
  }
  if (j >= b.length) return null;
  if (l.game === 'nonogram') {
    b[j] = String((+b[j] + 1) % 3);
    return b.join('');
  }
  if (!near(i, j) || b[j] === '#') return null;
  if (l.game === 'slide') [b[i], b[j]] = [b[j], b[i]];
  else {
    if (b[j] === '$') {
      const k = j + j - i;
      if (!near(j, k) || b[k] !== '.') return null;
      b[k] = '$';
    }
    b[i] = '.';
    b[j] = '@';
  }
  return b.join('');
}
export function openClub(root, initial, send, notify) {
  let state = initial,
    l,
    steps = [],
    positions = [],
    retry,
    conflict = false, chosen = null;
  const button = (id, s, disabled = false) =>
    '<button type="button" data-tool="' +
    id +
    '" ' +
    (disabled ? 'disabled' : '') +
    '>' +
    s +
    '</button>';
  const dirty = () => !!steps.length;
  const guard = () => !dirty() || confirm('Leave without saving these moves?');
  const select = (g, k) => {
    notify('');
    chosen=null;
    l = state.levels.find((x) => x.game === g && x.level === k);
    steps = [];
    positions = [l.board];
    retry = null;
    conflict = false;
    paint();
    root.querySelector('h2').focus();
  };
  function shelf() {
    notify('');
    l = null;
    steps = [];
    retry = null;
    positions = [];
    const count = state.levels.filter((x) => x.best).length;
    root.innerHTML =
      '<section class="panel club-title"><p class="eyebrow">PUZZLE CLUB</p><h2 tabindex="-1">Your puzzle trail</h2><p>Save to your account and continue on another device. No wallet points are used or awarded.</p><progress max="' + state.levels.length + '" value="' +
      count +
      '" aria-label="Levels solved"></progress><b> ' +
      count +
      ' of ' + state.levels.length + ' medals earned</b></section>' +
      (state.paused
        ? '<p role="status">Play is paused. Your progress is safe.</p>'
        : '') +
      '<div class="club-shelf">' +
      games
        .map((g) => {
          const game = title(g),
            rows = state.levels.filter((x) => x.game === g);
          return (
            '<article class="panel"><img src="/art/' +
            game.cover +
            '.webp" alt="" loading="lazy" width="640" height="400"><h3>' +
            game.name +
            '</h3>' +
            rows
              .map(
                (x) =>
                  '<button class="club-level secondary" data-level="' +
                  x.level +
                  '" data-id="' +
                  g +
                  '" ' +
                  (!x.enabled || state.paused ? 'disabled' : '') +
                  '><span>Level ' +
                  x.level +
                  '</span><span>' +
                  (!x.enabled
                    ? 'Maintenance'
                    : x.complete
                      ? '✓ Solved'
                      : x.moves
                        ? 'Resume · ' + x.moves
                        : 'Play') +
                  '</span></button>' +
                  (x.best
                    ? '<small>Best ' +
                      x.best +
                      ' moves · Rank #' +
                      x.rank +
                      '</small>'
                    : ''),
              )
              .join('') +
            '</article>'
          );
        })
        .join('') +
      '</div>';
    for (const el of root.querySelectorAll('[data-level]'))
      el.onclick = () => select(el.dataset.id, +el.dataset.level);
  }
  function paint(focus = null) {
    const b = positions.at(-1),
      n = l.width,
      non = l.game === 'nonogram',
      slide = l.game === 'slide',
      done = solved(l, b);
    const sudoku=l.game==='sudoku', cross=l.game==='crossword', picture=l.game==='jigsaw', search=l.game==='word-search';
    const closed = l.complete || (done && !cross) || conflict || steps.length >= 160;
    const alphabet=sudoku?'123456789'.slice(0,n):'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const keypad=!(cross||sudoku)||closed?'':'<div class="club-pad">'+[...alphabet,'Clear'].map((v,i)=>
      '<button type="button" data-value="'+((i+1)%(alphabet.length+1))+'" '+(chosen===null?'disabled':'')+'>'+v+'</button>').join('')+'</div>';
    const description = cross?'<ol>'+l.clues.hints.map(h=>'<li>'+esc(h)+'</li>').join('')+'</ol>':
      search?'<div class="hunt-list">'+l.clues.words.map(word=>'<b>'+esc(word)+'</b>').join('')+'</div>':
      picture?'<img class="puzzle-preview" src="/art/jigsaw.webp" width="160" height="100" alt="Finished picture">':'';

    let cells = '';
    if (non)
      cells =
        '<span></span>' +
        l.clues.cols
          .map((c) => '<small>' + c.map(Number).join('<br>') + '</small>')
          .join('');
    for (let i = 0; i < b.length; i++) {
      if (non && i % n === 0)
        cells +=
          '<small>' + l.clues.rows[i / n].map(Number).join(' ') + '</small>';
      const c = b[i],
        goal =
          l.clues.goals?.includes(i) ||
          (l.game === 'maze-escape' && i === b.length - 1);
      if(sudoku||cross||search||picture){
        const fixed=sudoku&&l.clues.fixed[i]!=='0', marked=search&&/[a-z]/.test(c);
        const face=picture?'':c==='0'||c==='.'?'':c.toUpperCase();
        const label=picture?'Fragment '+(c.charCodeAt(0)-64):face||'blank';
        const group=Math.sqrt(n);
        const cl=(fixed?' given':'')+(chosen===i?' picked':'')+(marked?' marked':'')+(picture?' fragment':'')+
          (sudoku && (i+1)%group===0 && (i+1)%n?' edge-right':'')+(sudoku && (Math.floor(i/n)+1)%group===0 && i<n*(n-1)?' edge-bottom':'');
        cells+='<button type="button" class="tile'+cl+'" data-cell="'+i+'" aria-pressed="'+(chosen===i)+'" aria-label="Row '+(1+Math.floor(i/n))+', column '+(i%n+1)+', '+esc(label)+(fixed?', given':'')+(marked?', found':'')+'" '+(closed||fixed?'disabled':'')+'>'+esc(face)+'</button>';
        continue;
      }
      const label = slide
        ? c === '0'
          ? 'gap'
          : c
        : non
          ? ['blank', 'filled', 'marked empty'][c]
          : { '#': 'wall', '@': 'player', $: 'crate', '.': 'floor' }[c];
      const symbol = slide
        ? c === '0'
          ? ''
          : c
        : non
          ? ['', '', '×'][c]
          : { '#': '', '@': '●', $: '▣', '.': goal ? '◎' : '' }[c];
      cells +=
        '<button type="button" class="tile ' +
        (goal ? 'goal ' : '') +
        (c === '#' || (slide && c === '0')
          ? 'wall'
          : non && c === '1'
            ? 'filled'
            : c === '$'
              ? 'crate'
              : '') +
        '" data-cell="' +
        i +
        '" aria-label="Row ' +
        (1 + Math.floor(i / n)) +
        ', column ' +
        ((i % n) + 1) +
        ', ' +
        esc(label) +
        (goal ? ', target' : '') +
        '" ' +
        (closed || c === '#' ? 'disabled' : '') +
        '>' +
        esc(symbol) +
        '</button>';
    }
    root.innerHTML =
      '<section class="panel puzzle"><div class="row">' +
      button('back', 'All puzzles') +
      '<b>Level ' +
      l.level +
      ' / 3</b></div><h2 tabindex="-1">' +
      title(l.game).name +
      '</h2><p>' +
      guides[games.indexOf(l.game)] +
      '</p>' + description +
      '<div class="puzzle-grid size-' +
      n +
      (non ? ' picross' : '') +
      '" role="group" aria-label="Puzzle board">' +
      cells +
      '</div>' + keypad +
      '<p aria-live="polite">' +
      (l.complete
        ? 'Solved · Best ' + l.best + ' moves · Rank #' + l.rank
        : cross && done && !steps.length
          ? 'Check the clues and correct the grid.'
          : done
          ? 'Ready to verify'
          : steps.length >= 160
            ? 'Save to keep playing'
            : 'Moves ' + (l.moves + steps.length)) +
      '</p>' +
      '<small>' +
      (conflict
        ? 'Progress changed elsewhere. Load the latest save.'
        : steps.length
          ? 'Unsaved moves · ' + steps.length
          : l.updated
            ? 'Saved ' + when(l.updated)
            : 'New level') +
      '</small><div class="row">' +
      (conflict
        ? button('load', 'Load latest')
        : l.complete
          ? (l.level < 3 ? button('next', 'Next level') : '') +
            button('reset', 'Play again')
          : button(
              'save',
              done ? 'Verify solution' : 'Save progress',
              !dirty(),
            ) +
            button('undo', 'Undo', !dirty()) +
            button('reset', 'Restart')) +
      '</div></section>';
    const grid = root.querySelector('.puzzle-grid');
    if(picture){
      for(const [i,tile] of [...grid.children].entries()){
        const pos=b.charCodeAt(i)-65;
        tile.style.backgroundSize=(100*n)+'% '+(100*n)+'%';
        tile.style.backgroundPosition=(100*(pos%n)/(n-1))+'% '+(100*Math.floor(pos/n)/(n-1))+'%';
      }
    }
    function apply(j) {
      if (closed) return;
      const next = move(l, b, j);
      if (!next) {
        root.querySelector('[aria-live]').textContent =
          search?'Select the ends of a new word.':sudoku||cross?'Choose a different value.':'Choose an available neighbouring square.';
        return;
      }
      steps.push(j);
      positions.push(next);
      notify('');
      chosen=null;
      paint(j%100);
    }
    grid.onclick = (e) => {
      if (e.target.dataset.cell == null||closed)return;
      const idx=+e.target.dataset.cell;
      if(sudoku||cross||search||picture){
        if(chosen===idx)chosen=null;
        else if(chosen===null||cross||sudoku)chosen=idx;
        else return apply(chosen*100+idx);
        paint(idx);
      }else apply(idx);
    };
    for(const btn of root.querySelectorAll('[data-value]'))btn.onclick=()=>{
      if(chosen!==null)apply(chosen+100*Number(btn.dataset.value));
    };
    grid.onkeydown = (e) => {
      if(cross||sudoku){
        if(chosen!==null){
          const k=alphabet.indexOf(e.key.toUpperCase());
          if(k>=0||e.key==='Backspace'||e.key==='Delete'){e.preventDefault();apply(chosen+100*(k+1));}
        }
        return;
      }
      if (non||search||picture) return;
      const delta = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[
        e.key
      ];
      if (delta) {
        e.preventDefault();
        apply(b.indexOf(slide ? '0' : '@') + delta);
      }
    };
    root.querySelectorAll('[data-tool]').forEach(
      (btn) =>
        (btn.onclick = () => {
          const a = btn.dataset.tool;
          if (a === 'back') {
            if (guard()) {
              shelf();
              root.querySelector('h2').focus();
            }
            return;
          }
          if (a === 'next') return select(l.game, l.level + 1);
          if (a === 'undo') {
            chosen=null;steps.pop();
            positions.pop();
            return paint();
          }
          if (
            a === 'reset' &&
            !l.complete &&
            !confirm('Restart this level? Your best score will stay saved.')
          )
            return;
          const payload =
            a === 'load'
              ? {}
              : {
                  game: l.game,
                  level: l.level,
                  revision: l.revision,
                  steps: a === 'reset' ? [] : [...steps],
                };
          const signature = JSON.stringify([a, payload]);
          if (signature !== retry?.signature)
            retry = { signature, key: crypto.randomUUID() };
          send(a === 'load' ? 'read' : a, payload, retry.key, (next) => {
            if (!next) {
              conflict = true;
              paint();
              return;
            }
            state = next;
            const { game, level } = l;
            if (
              state.paused ||
              !state.levels.find((x) => x.game === game).enabled
            ) {
              shelf();
              return;
            }
            select(game, level);
            notify(
              l.complete
                ? 'Solution verified. Medal earned.'
                : cross && !l.board.includes('.') ? 'Saved. Check your answers against the clues.' : 'Progress loaded.',
            );
          });
        }),
    );
    if (focus !== null)
      grid
        .querySelector('[data-cell="' + focus + '"]')
        ?.focus({ preventScroll: true });
  }
  shelf();
  return { guard, dirty };
}
