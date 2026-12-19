import { range, rand, shuffle } from './engine.mjs';
import {mineCellAppearance} from './neo-motion.mjs';
export const adjacent = (i, j, w) =>
  Math.abs((i % w) - (j % w)) +
    Math.abs(Math.floor(i / w) - Math.floor(j / w)) ===
  1;
const neighbors = (i, w) =>
  [i - w, i - 1, i + 1, i + w].filter(
    (j) => j >= 0 && j < w * w && adjacent(i, j, w),
  );
export function triples(b, w) {
  const clear = new Set();
  for (let i = 0; i < b.length; i++)
    for (const d of [1, w]) {
      if (d === 1 && i % w > w - 3) continue;
      if (b[i] && b[i] === b[i + d] && b[i] === b[i + d * 2])
        for (let k = 0; k < 3; k++) clear.add(i + k * d);
    }
  return [...clear];
}
export function marks(answer, word) {
  let spare = [...answer],
    out = spare.map((v, i) => (v === word[i] ? 'hint' : 'fixed'));
  out.forEach((v, i) => {
    if (v === 'hint') spare[i] = null;
  });
  return out.map((v, i) => {
    let j = spare.indexOf(word[i]);
    if (v === 'hint' || j < 0) return v;
    spare[j] = null;
    return 'on';
  });
}
export function play(n, c) {
  const {
    msg,
    stats,
    grid: plainGrid,
    button,
    stage,
    controls,
    el,
    on,
    intro,
    end,
    stopped,
  } = c;
  // Generated pieces decorate the existing cells; puzzle values and actions stay intact.
  const grid = (...args) => {
    const board = plainGrid(...args);
    const gems = {'🟠':'amber','🟣':'amethyst','🔷':'sapphire','🟢':'emerald','⭐':'star'};
    const bubbles = {'🔴':'red','🟡':'gold','🔵':'blue'};
    for (const [i, cell] of [...board.children].entries()) {
      const value = String(args[1][i] ?? '');
      if (n === 27 && gems[value]) {
        cell.dataset.gem = gems[value];
        cell.setAttribute('aria-label', 'Row '+(Math.floor(i/args[0])+1)+', column '+(i%args[0]+1)+' '+gems[value]);
      }
      if (n === 28 && bubbles[value]) {
        cell.dataset.token = bubbles[value];
        cell.setAttribute('aria-label', 'Row '+(Math.floor(i/8)+1)+', column '+(i%8+1)+' '+bubbles[value]+' bubble');
      }
      if (n === 31 || n === 43) {
        const piece = {'●':'explorer','▣':'crate','⚑':'flag','★':'star'}[value];
        if (piece) cell.dataset.puzzlePiece = piece;
        else if (cell.classList.contains('alt')) cell.dataset.puzzlePiece = 'wall';
      }
    }
    return board;
  };
  let sel = -1,
    steps = 0,
    score = 0;
  function moveKeys(move) {
    const keys = ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
    ['↑', '←', '↓', '→'].forEach((x, i) => button(x, () => move(i)));
    on(document, 'keydown', (e) => {
      if (keys.includes(e.key) && !stopped()) {
        e.preventDefault();
        move(keys.indexOf(e.key));
      }
    });
  }
  if (n === 26) {
    intro(
      'SUDOKU',
      'Select a blank, then a digit. Each row, column and 3×3 box needs 1–9. Incorrect entries count as mistakes.',
    );
    const swap = shuffle(range(9).map((i) => i + 1));
    const digits = (s) => [...s].map((x) => swap[Number(x) - 1] || '');
    let b = digits(
        '530070000600195000098000060800060003400803001700020006060000280000419005000080079',
      ),
      solution = digits(
        '534678912672195348198342567859761423426853791713924856961537284287419635345286179',
      );
    let fixed = b.slice();
    function draw() {
      stats(['Left', b.filter((x) => !x).length], ['Errors', steps]);
      const board = grid(
        9,
        b,
        (i) => {
          if (!fixed[i]) sel = i;
          draw();
        },
        (i) => (i === sel ? 'on' : fixed[i] ? 'fixed' : b[i] ? 'hint' : 'alt'),
      );
      board.classList.add('sudoku');
      if (b.every(Boolean)) end('Solved · ' + steps + ' mistakes');
    }
    for (let k = 1; k <= 9; k++)
      button(k, () => {
        if (sel < 0) return;
        if (k === solution[sel]) {
          b[sel] = k;
          sel = -1;
        } else steps++;
        draw();
      });
    return draw();
  }
  if (n === 27) {
    intro(
      'MATCH THREE',
      'Swap adjacent gems to make lines of three or more. Score 10 per gem, including cascades. Reach 600 in 20 swaps.',
    );
    const gems = ['🟠', '🟣', '🔷', '🟢', '⭐'];
    let b = [],
      w = 6;
    const gem = () => gems[rand(5)],
      swap = (i, j) => {
        [b[i], b[j]] = [b[j], b[i]];
      };
    function mix() {
      do {
        b = range(36).map(gem);
      } while (triples(b, w).length || !canMove());
    }
    function canMove() {
      return b.some((_, i) =>
        neighbors(i, w).some((j) => {
          swap(i, j);
          let yes = triples(b, w).length;
          swap(i, j);
          return yes;
        }),
      );
    }
    mix();
    function draw() {
      stats(['Points', score], ['Swaps', 20 - steps]);
      grid(
        w,
        b,
        (i) => {
          if (sel < 0 || !adjacent(i, sel, w)) {
            sel = i;
            draw();
            return;
          }
          swap(sel, i);
          let clear = triples(b, w);
          if (!clear.length) swap(sel, i);
          else steps++;
          while (clear.length) {
            score += 10 * clear.length;
            clear.forEach((j) => (b[j] = null));
            for (let x = 0; x < w; x++) {
              let col = range(w)
                .map((y) => b[y * w + x])
                .filter(Boolean);
              for (let y = w - 1; y >= 0; y--)
                b[y * w + x] = col.pop() || gem();
            }
            clear = triples(b, w);
          }
          sel = -1;
          if (!canMove()) mix();
          draw();
        },
        (i) => (sel === i ? 'on' : ''),
      );
      if (score >= 600 || steps >= 20)
        end((score >= 600 ? 'Goal reached' : 'Out of swaps') + ' · ' + score);
    }
    return draw();
  }
  if (n === 28) {
    intro(
      'BUBBLE SHOOTER',
      'Tap a column to shoot upwards. Connect three of one color to pop them. Unsupported clusters fall. Clear before bubbles reach the bottom.',
    );
    const colors = ['🔴', '🟡', '🔵'];
    let b = range(64).map((i) => (i < 24 ? colors[rand(3)] : ''));
    function draw() {
      let available = colors.filter((x) => b.includes(x)),
        ball = available[rand(available.length)];
      stats(['Popped', score], ['Shots', steps]);
      grid(8, b, (i) => {
        let j = (i % 8) + 56;
        while (j >= 8 && !b[j - 8]) j -= 8;
        b[j] = ball;
        steps++;
        const group = new Set([j]);
        for (let k of group)
          neighbors(k, 8).forEach((a) => {
            if (b[a] === ball) group.add(a);
          });
        if (group.size >= 3) {
          group.forEach((a) => (b[a] = ''));
          const keep = new Set(range(8).filter((a) => b[a]));
          for (let k of keep)
            neighbors(k, 8).forEach((a) => {
              if (b[a]) keep.add(a);
            });
          b = b.map((v, k) => (keep.has(k) ? v : ''));
          score = 24 + steps - b.filter(Boolean).length;
        }
        draw();
      });
      if (!available.length || b.slice(56).some(Boolean))
        end(
          (available.length ? 'Bottom reached' : 'Board clear') + ' · ' + score,
        );
      else msg('Next bubble ' + ball + ' · choose a column');
    }
    return draw();
  }
  if (n === 29) {
    intro(
      'MINESWEEPER',
      'Reveal all safe squares. The number counts nearby mines. Use Flag to mark suspected mines.',
    );
    let mines,
      flags = new Set(),
      open = new Set(),
      flag = false;
    let previousOpen=new Set();
    let around = (i) =>
      range(64).filter(
        (j) =>
          j !== i &&
          Math.abs((i % 8) - (j % 8)) <= 1 &&
          Math.abs((i >> 3) - (j >> 3)) <= 1,
      );
    const num = (i) => around(i).filter((k) => mines.has(k)).length;
    button('Flag mode', (b) => {
      flag = !flag;
      b.classList.toggle('on', flag);
      b.setAttribute('aria-pressed', String(flag));
    });
    function draw(lost = false) {
      const focused=Array.from(stage.querySelectorAll('.matrix button')).indexOf(document.activeElement);
      stats(['Safe', open.size + '/54'], ['Flags', flags.size]);
      const board=grid(
        8,
        range(64).map((i) =>
          lost && mines.has(i)
            ? '✹'
            : flags.has(i)
              ? '⚑'
              : open.has(i)
                ? num(i) || '·'
                : '',
        ),
        (i) => {
          if (open.has(i)) return;
          if (flag) {
            if (flags.has(i)) flags.delete(i);
            else flags.add(i);
            return draw();
          }
          if (flags.has(i)) return;
          mines ??= new Set(
            shuffle(
              range(64).filter((j) => j !== i && !around(i).includes(j)),
            ).slice(0, 10),
          );
          if (mines.has(i)) return draw(true);
          const todo = new Set([i]);
          for (let j of todo) {
            if (flags.has(j)) continue;
            open.add(j);
            if (!num(j)) around(j).forEach((k) => todo.add(k));
          }
          draw();
        },
        (i,v) => (open.has(i) ? 'fixed' : flags.has(i) ? 'on' : 'alt')+' '+mineCellAppearance(v)+(open.has(i)&&!previousOpen.has(i)?' mine-just-open':''),
      );
      board.classList.add('mine-board');
      board.setAttribute('aria-label','Minesweeper eight by eight puzzle');
      [...board.children].forEach((cell,i)=>{
        const v=cell.textContent;
        const state=v==='✹'?'mine':v==='⚑'?'flagged':v==='·'?'clear':v?v+' adjacent mines':'unexplored';
        cell.setAttribute('aria-label','Row '+(Math.floor(i/8)+1)+', column '+(i%8+1)+' · '+state);
      });
      previousOpen=new Set(open);
      if(focused>=0&&!lost&&open.size<54)board.children[focused]?.focus({preventScroll:true});
      if (lost || open.size === 54)
        end(
          lost
            ? 'Mine hit · ' + open.size + ' safe'
            : 'All safe squares cleared',
        );
    }
    return draw();
  }
  if (n === 30) {
    intro(
      'NONOGRAM',
      'The top and left clues give consecutive filled blocks in order. Tap to toggle tiles. Leave at least one gap between runs.',
    );
    const pattern = [
      '0111010001111111000110001',
      '0101011111111110111000100',
      '0010001110111110010000100',
    ][rand(3)];
    const clue = (a) =>
      a
        .join('')
        .split(/0+/)
        .filter(Boolean)
        .map((x) => x.length)
        .join('·') || '0';
    let b = Array(25).fill(0);
    function draw() {
      stats(['Taps', steps]);
      let cells = [''];
      for (let x = 0; x < 5; x++)
        cells.push(clue(range(5).map((y) => pattern[5 * y + x])));
      for (let y = 0; y < 5; y++)
        cells.push(
          clue([...pattern.slice(5 * y, 5 * y + 5)]),
          ...b.slice(5 * y, 5 * y + 5).map((x) => (x ? '◆' : '')),
        );
      grid(
        6,
        cells,
        (i) => {
          if (i < 6 || i % 6 === 0) return;
          let j = i - Math.floor(i / 6) - 6;
          b[j] ^= 1;
          steps++;
          draw();
        },
        (i) => (i < 6 || i % 6 === 0 ? 'fixed' : cells[i] ? 'on' : ''),
      );
      if (b.join('') === pattern) end('Picture complete in ' + steps + ' taps');
    }
    return draw();
  }
  if (n === 31 || n === 43 || n === 52) {
    const maze = n === 43,
      parking = n === 52;
    intro(
      maze ? 'MAZE ESCAPE' : parking ? 'PARKING PUZZLE' : 'SOKOBAN',
      maze
        ? 'Navigate to the flag using arrows or adjacent squares.'
        : parking
          ? 'Select a car, then an empty square along its axis. Slide the red car to the right edge. Cars cannot jump.'
          : 'Push both crates onto stars. You cannot pull crates. Use Undo if stuck.',
    );
    let history = [];
    if (parking) {
      let b = [...'........A.B.RRA.B...CCB...D.....D...'];
      const horiz = 'RC';
      function draw() {
        stats(['Slides', steps]);
        const board = grid(
          6,
          b.map((x) =>
            x === '.' ? '' : x === 'R' ? '▶' : horiz.includes(x) ? '↔' : '↕',
          ),
          (i) => {
            if (b[i] !== '.') {
              sel = i;
              return draw();
            }
            if (sel < 0) return;
            let v = b[sel],
              a = range(36).filter((j) => b[j] === v),
              d = horiz.includes(v) ? 1 : 6;
            if (
              d === 1
                ? Math.floor(i / 6) !== Math.floor(sel / 6)
                : i % 6 !== sel % 6
            )
              return;
            let edge = i < sel ? a[0] : a.at(-1),
              delta = i - edge;
            for (let j = edge; j !== i; ) {
              j += Math.sign(delta) * d;
              if (b[j] !== '.') return;
            }
            history.push([...b]);
            for (let j of a) b[j] = '.';
            for (let j of a) b[j + delta] = v;
            steps++;
            sel = -1;
            draw();
          },
          (i) =>
            sel >= 0 && b[i] === b[sel]
              ? 'on'
              : b[i] === 'R'
                ? 'bad'
                : b[i] === '.'
                  ? ''
                  : 'hint',
        );
        // A single generated vehicle spans each car's existing occupied cells.
        // The original cells continue to own selection and movement.
        for (const car of [...new Set(b)].filter(v => v !== '.')) {
          const occupied = b.flatMap((v, i) => v === car ? [i] : []);
          for (const i of occupied) {
            board.children[i].dataset.car = car;
            board.children[i].setAttribute('aria-label', 'Car '+car+' '+(horiz.includes(car)?'horizontal':'vertical')+', row '+(Math.floor(i/6)+1)+', column '+(i%6+1));
          }
          const start = board.children[occupied[0]];
          start.dataset.carStart = (horiz.includes(car) ? 'h' : 'v') + occupied.length;
          const art = el('span', start, '', 'parking-car');
          art.setAttribute('aria-hidden', 'true');
        }
        if (b[17] === 'R') end('Parked in ' + steps + ' slides');
      }
      button('Undo', () => {
        if (history.length) {
          b = history.pop();
          steps--;
          sel = -1;
          draw();
        }
      });
      return draw();
    }
    let w = maze ? 11 : 7,
      map = maze
        ? Array(121).fill('#')
        : [...'########     ## . . ## $ $ ##  @  ##     ########'];
    if (maze) {
      function carve(i) {
        map[i] = ' ';
        for (let d of shuffle([-w, -1, w, 1])) {
          let j = i + 2 * d;
          if (
            j > w &&
            j < w * (w - 1) &&
            j % w > 0 &&
            j % w < w - 1 &&
            (Math.abs(d) !== 1 || Math.floor(j / w) === Math.floor(i / w)) &&
            map[j] === '#'
          ) {
            map[i + d] = ' ';
            carve(j);
          }
        }
      }
      carve(12);
      map[12] = '@';
      map[108] = '.';
    }
    let pos = map.indexOf('@'),
      boxes = range(w * w).filter((i) => map[i] === '$');
    function move(t) {
      let d = [-w, -1, w, 1][t],
        j = pos + d;
      if (map[j] === '#') return;
      let k = boxes.indexOf(j);
      if (k >= 0 && (map[j + d] === '#' || boxes.includes(j + d))) return;
      history.push([pos, [...boxes]]);
      if (k >= 0) boxes[k] += d;
      pos = j;
      steps++;
      draw();
    }
    moveKeys(move);
    button('Undo', () => {
      if (history.length) {
        [pos, boxes] = history.pop();
        steps--;
        draw();
      }
    });
    function draw() {
      stats(['Moves', steps]);
      grid(
        w,
        map.map((x, i) =>
          pos === i
            ? '●'
            : boxes.includes(i)
              ? '▣'
              : x === '.'
                ? maze
                  ? '⚑'
                  : '★'
                : '',
        ),
        (i) => {
          if (adjacent(i, pos, w)) move([-w, -1, w, 1].indexOf(i - pos));
        },
        (i) =>
          pos === i
            ? 'on'
            : boxes.includes(i) && map[i] === '.'
              ? 'hint'
              : map[i] === '#'
                ? 'alt'
                : 'fixed',
      );
      if (maze ? map[pos] === '.' : boxes.every((i) => map[i] === '.'))
        end('Solved · ' + steps + ' moves');
    }
    return draw();
  }
  if (n === 32) {
    intro(
      'PICTURE JIGSAW',
      'Tap two fragments to swap them. Reassemble the picture shown in the guide.',
    );
    let order = shuffle(range(12));
    function draw() {
      stats(['Swaps', steps]);
      const board = grid(
        4,
        order.map(() => ''),
        (i) => {
          if (sel < 0) sel = i;
          else {
            [order[sel], order[i]] = [order[i], order[sel]];
            sel = -1;
            steps++;
          }
          draw();
        },
        (i) => (sel === i ? 'on' : ''),
      );
      board.classList.add('jigsaw');
      order.forEach((k, j) => {
        let e = board.children[j];
        e.classList.add('piece' + k);
        e.setAttribute('aria-label', 'Fragment ' + (k + 1));
      });
      if (order.every((v, i) => v === i))
        end('Picture complete · ' + steps + ' swaps');
    }
    return draw();
  }
  if (n === 33) {
    intro(
      'WORD SEARCH',
      'Tap the first and last letter of each hidden word. Search horizontally, vertically and diagonally.',
    );
    const words = ['PLAY', 'GOLD', 'TEAM', 'SUN', 'STAR'],
      found = new Set(),
      used = new Set();
    let b = range(64).map(() => String.fromCharCode(65 + rand(26)));
    [
      [0, 9],
      [6, 8],
      [56, 1],
      [36, 1],
      [8, 8],
    ].forEach(([j, d], k) =>
      [...words[k]].forEach((v, i) => (b[j + d * i] = v)),
    );
    function draw() {
      msg(words.map((x) => (found.has(x) ? '✓ ' + x : x)).join(' · '));
      stats(['Found', found.size]);
      grid(
        8,
        b,
        (i) => {
          if (sel === -1) {
            sel = i;
            return draw();
          }
          let dx = (i % 8) - (sel % 8),
            dy = (i >> 3) - (sel >> 3);
          if (!dx || !dy || Math.abs(dx) === Math.abs(dy)) {
            let indexes = range(1 + Math.max(Math.abs(dx), Math.abs(dy))).map(
              (k) => sel + k * (Math.sign(dx) + 8 * Math.sign(dy)),
            );
            let word = indexes.map((j) => b[j]).join('');
            if (words.includes(word)) {
              found.add(word);
              indexes.forEach((j) => used.add(j));
            }
          }
          sel = -1;
          draw();
        },
        (i) => (sel === i ? 'on' : used.has(i) ? 'hint' : ''),
      );
      if (found.size === 5) end('All five words found');
    }
    return draw();
  }
  const cross = n === 34;
  intro(
    cross ? 'MINI CROSSWORD' : 'WORD GUESS',
    cross
      ? 'A word square. The same clues work across and down. Enter each row. 1. Round toy 2. Region 3. Guide a team 4. Young men.'
      : 'Find the five-letter word in six guesses. Green is correct, gold belongs elsewhere, grey is absent. Duplicate letters count individually.',
  );
  const answer = cross
    ? 'BALLAREALEADLADS'
    : [
        'GRAPE',
        'CLOUD',
        'TIGER',
        'RIVER',
        'SCORE',
        'TRAIN',
        'SPARK',
        'PLANT',
        'SHINE',
        'FLAME',
      ][rand(10)];
  let b = [],
    colors = [],
    len = cross ? 4 : 5;
  const input = el('input', controls);
  input.placeholder = len + ' letters';
  input.maxLength = len;
  input.setAttribute('aria-label', 'Your word');
  input.autocomplete = 'off';
  function draw() {
    stats([cross ? 'Rows' : 'Attempts', b.length / len]);
    grid(
      len,
      range(cross ? 16 : 30).map((i) => b[i] || ''),
      () => {},
      (i) => colors[i] || '',
    );
  }
  function send() {
    let word = input.value.trim().toUpperCase();
    input.value = '';
    if (word.length !== len || !/^[A-Z]+$/.test(word))
      return msg('Enter ' + len + ' English letters');
    steps++;
    if (cross && answer.slice(b.length, b.length + 4) !== word)
      return msg('Try another answer for row ' + (1 + b.length / 4));
    b.push(...word);
    colors.push(...(cross ? Array(4).fill('hint') : marks(answer, word)));
    draw();
    msg(cross ? 'Row correct' : 'Keep guessing');
    if (cross ? b.length === 16 : word === answer || steps === 6)
      end(
        cross || word === answer
          ? 'Solved in ' + steps + ' guesses'
          : 'The word was ' + answer,
      );
  }
  button('Submit', send, 'primary');
  on(input, 'keydown', (e) => {
    if (e.key === 'Enter') send();
  });
  draw();
}
