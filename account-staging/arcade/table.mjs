import { range, rand, shuffle } from './engine.mjs';
const side = (p) => (p === 1 ? 'Gold' : 'Blue'),
  chip = (p) => (p === 1 ? '🟡' : p === 2 ? '🔵' : '');
export const line = (i, dx, dy, w = 8, h = w) => {
  const x = (i % w) + dx,
    y = Math.floor(i / w) + dy;
  return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
};
export function flips(b, i, p) {
  if (b[i]) return [];
  let all = [];
  for (let dx of [-1, 0, 1])
    for (let dy of [-1, 0, 1]) {
      if (!dx && !dy) continue;
      let a = [],
        j = line(i, dx, dy);
      while (j >= 0 && b[j] === 3 - p) {
        a.push(j);
        j = line(j, dx, dy);
      }
      if (b[j] === p) all.push(...a);
    }
  return all;
}
export function jumps(b, p, only = -1) {
  let m = [];
  b.forEach((v, i) => {
    if (Math.abs(v) !== p || (only >= 0 && only !== i)) return;
    for (let dy of v < 0 ? [-1, 1] : [p === 1 ? -1 : 1])
      for (let dx of [-1, 1]) {
        let j = line(i, dx, dy),
          k = line(i, dx * 2, dy * 2);
        if (j >= 0 && !b[j] && only < 0) m.push([i, j]);
        if (j >= 0 && Math.abs(b[j]) === 3 - p && k >= 0 && !b[k])
          m.push([i, k, j]);
      }
  });
  return m.some((a) => a.length === 3) ? m.filter((a) => a.length === 3) : m;
}
export async function play(n, c) {
  const { button, grid: plainGrid, intro, msg, stats, end, signal, stage, el, controls } =
    c;
  // Presentation only: values and accessible labels remain the authoritative board.
  const grid = (...args) => {
    const board = plainGrid(...args);
    for (const [i, cell] of [...board.children].entries()) {
      const value = String(args[1][i] ?? '');
      if (value.includes('🟡') || value.includes('🔵')) {
        cell.dataset.token = value.includes('🟡') ? 'gold' : 'blue';
        if (value.includes('🟡') && value.includes('🔵')) cell.dataset.token = 'both';
        if (value.includes('♛')) cell.dataset.crowned = 'true';
      }
      if (n === 24 && Number(value) > 0) cell.dataset.seeds = 'true';
    }
    return board;
  };
  let p = 1,
    b = Array(64).fill(0),
    sel = -1,
    turns = 0;
  const next = () => {
      p = 3 - p;
      turns++;
    },
    stat = () => stats(['Turn', side(p)], ['Moves', turns]);
  const announce = (a, d) =>
    end(
      (a === d ? 'Draw' : side(a > d ? 1 : 2) + ' wins') +
        ' · ' +
        a +
        ' – ' +
        d,
    );
  const count = (k) => b.filter((v) => Math.abs(v) === k).length;
  const alt = (i) => (((i % 8) + Math.floor(i / 8)) % 2 ? 'alt' : '');
  if (n === 16) {
    const { Chess } = await import('./chess.mjs');
    if (signal.aborted) return;
    const game = new Chess(),
      square = (i) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));
    intro(
      'LOCAL CHESS',
      'Pick a piece and then a highlighted legal square. Select the promotion piece before moving a pawn to the last rank.',
    );
    let promote = 'q';
    for (const [id, label] of Object.entries({
      q: 'Queen',
      r: 'Rook',
      b: 'Bishop',
      n: 'Knight',
    }))
      button(
        label,
        (btn) => {
          promote = id;
          for (const x of controls.children)
            x.classList.toggle('on', x === btn);
        },
        id === 'q' ? 'on' : '',
      );
    function draw() {
      let moves =
        sel < 0 ? [] : game.moves({ square: square(sel), verbose: true });
      grid(
        8,
        game
          .board()
          .flat()
          .map((a) =>
            a
              ? String.fromCodePoint(
                  (a.color === 'w' ? 9812 : 9818) + 'kqrbnp'.indexOf(a.type),
                )
              : '',
          ),
        (i) => {
          let m = moves.find(
            (x) =>
              x.to === square(i) && (!x.promotion || x.promotion === promote),
          );
          if (m) {
            game.move(m);
            sel = -1;
            turns++;
          } else sel = game.get(square(i))?.color === game.turn() ? i : -1;
          draw();
        },
        (i) =>
          sel === i
            ? 'on'
            : moves.some((x) => x.to === square(i))
              ? 'hint'
              : alt(i),
      );
      for(const [i,cell] of [...stage.querySelectorAll('.matrix button')].entries()){
        const a=game.get(square(i));
        const side=a?.color==='b'?'Black':'White';
        const piece={p:'pawn',r:'rook',b:'bishop',q:'queen',k:'king',n:'knight'}[a?.type];
        if(a){
          cell.classList.add(a.color==='b'?'ebony':'ivory');
          cell.textContent=String.fromCodePoint(9818+'kqrbnp'.indexOf(a.type))+'\uFE0E';
          cell.dataset.chess = a.type;
          cell.dataset.side = a.color;
        }
        cell.setAttribute('aria-label',square(i)+(a?' '+side+' '+piece:' empty')+
          (cell.classList.contains('hint')?' · legal move':''));
      }
      let turn = game.turn() === 'w' ? 'White' : 'Black';
      stats(['Turn', turn], ['Plies', turns]);
      msg(game.inCheck() ? 'Check · ' + turn + ' to move' : turn + ' to move');
      if (game.isGameOver())
        end(
          game.isCheckmate()
            ? 'Checkmate · ' + (turn === 'White' ? 'Black' : 'White') + ' wins'
            : 'Draw',
        );
    }
    return draw();
  }
  if (n === 17) {
    intro(
      'LOCAL CHECKERS',
      'Move diagonally forward on dark squares. Captures are mandatory. Continue jumps until none remain. Crowned pieces move both ways.',
    );
    b = b.map((_, i) => (alt(i) ? (i < 24 ? 2 : i >= 40 ? 1 : 0) : 0));
    let chain = -1,
      quiet = 0;
    function draw() {
      let moves = jumps(b, p, chain);
      stat();
      grid(
        8,
        b.map((v) => chip(Math.abs(v)) + (v < 0 ? '♛' : '')),
        (i) => {
          let move = moves.find(([a, t]) => a === sel && t === i);
          if (move) {
            let v = b[sel];
            b[sel] = 0;
            if (move.length === 3) b[move[2]] = 0;
            let crown = v > 0 && (i < 8 || i >= 56);
            b[i] = crown ? -v : v;
            quiet = move.length === 3 || crown ? 0 : quiet + 1;
            if (!crown && move.length === 3 && jumps(b, p, i).length) {
              chain = sel = i;
            } else {
              chain = sel = -1;
              next();
            }
          } else if (moves.some((x) => x[0] === i)) sel = i;
          draw();
        },
        (i) =>
          sel === i
            ? 'on'
            : moves.some((x) => x[0] === sel && x[1] === i)
              ? 'hint'
              : alt(i),
      );
      if (!moves.length)
        end(side(3 - p) + ' wins · ' + count(1) + ' – ' + count(2));
      else if (quiet >= 80) end('Draw · 80 quiet moves');
      else
        msg(side(p) + (moves[0].length === 3 ? ' must capture' : ' to move'));
    }
    return draw();
  }
  if (n === 18) return race(c);
  if (n === 20) {
    const jumps = {
      3: 22,
      8: 31,
      17: 7,
      21: 42,
      28: 84,
      36: 44,
      50: 67,
      54: 34,
      62: 19,
      64: 60,
      71: 91,
      80: 99,
      87: 24,
      93: 73,
      95: 75,
      98: 79,
    };

    const positions = [0, 0, 0];
    intro(
      'LOCAL RACE',
      'Roll to climb to 100 exactly. Arrows indicate ladders and snakes. Overshoots stay in place.',
    );
    function draw() {
      controls.replaceChildren();
      stat();
      grid(
        10,
        range(100).map((j) => {
          const i =
            Math.floor(j / 10) * 10 +
            (Math.floor(j / 10) % 2 ? 9 - (j % 10) : j % 10);
          const square = 100 - i;
          return (
            [1, 2]
              .filter((k) => positions[k] === square)
              .map(chip)
              .join('') ||
            (jumps[square]
              ? (jumps[square] > square ? '↑' : '↓') + jumps[square]
              : square)
          );
        }),
        () => {},
        () => 'fixed',
      ).classList.add('race');
      el(
        'div',
        stage,
        'Gold ' + positions[1] + ' · Blue ' + positions[2],
        'readout',
      );
      button(
        'Roll die',
        () => {
          const roll = rand(6) + 1,
            who = p,
            dest = positions[p] + roll;
          if (dest <= 100) positions[p] = jumps[dest] || dest;
          if (positions[p] !== 100) next();
          draw();
          msg(side(who) + ' rolled ' + roll + ' → ' + positions[who]);
          if (positions[who] === 100) end(side(who) + ' wins the race');
        },
        'primary',
      );
    }
    return draw();
  }
  if (n === 21) {
    intro(
      'LOCAL REVERSI',
      'Select a green square to surround and flip opposing discs. A player without a move passes. Most discs wins.',
    );
    b[27] = b[36] = 1;
    b[28] = b[35] = 2;
    function draw() {
      let allowed = b.map((_, i) => flips(b, i, p));
      stats(['Gold', count(1)], ['Blue', count(2)]);
      msg(side(p) + ' to move');
      grid(
        8,
        b.map(chip),
        (i) => {
          if (!allowed[i].length) return;
          for (let j of [...allowed[i], i]) b[j] = p;
          next();
          if (!b.some((_, k) => flips(b, k, p).length)) next();
          draw();
        },
        (i) => (allowed[i].length ? 'hint' : ''),
      );
      if (!allowed.some((a) => a.length)) announce(count(1), count(2));
    }
    return draw();
  }
  if (n === 22) {
    intro(
      'LOCAL DOTS & BOXES',
      'Tap a gap between dots. Completing a box earns one point and another turn.',
    );
    b = Array(81).fill(0);
    let edges = (i) => ((i % 9) + Math.floor(i / 9)) % 2 === 1;
    function draw() {
      stat();
      msg(side(p) + ' to draw');
      grid(
        9,
        b.map((v, i) =>
          edges(i)
            ? v
              ? i % 2 && Math.floor(i / 9) % 2 === 0
                ? '━'
                : '┃'
              : ''
            : (i % 9) % 2
              ? chip(v)
              : '•',
        ),
        (i) => {
          if (!edges(i) || b[i]) return;
          b[i] = p;
          let made = false;
          for (let y = 1; y < 9; y += 2)
            for (let x = 1; x < 9; x += 2) {
              let j = 9 * y + x;
              if (!b[j] && [1, -1, 9, -9].every((d) => b[j + d])) {
                b[j] = p;
                made = true;
              }
            }
          if (!made) next();
          draw();
        },
        (i) =>
          b[i] === 1 ? 'on' : b[i] === 2 ? 'hint' : edges(i) ? 'alt' : 'fixed',
      );
      let boxes = b.filter((_, i) => !edges(i));
      let a = boxes.filter((x) => x === 1).length,
        d = boxes.filter((x) => x === 2).length;
      if (a + d === 16) announce(a, d);
    }
    return draw();
  }
  if (n === 23) return fleetHunt(c);
  if (n === 24) {
    intro(
      'LOCAL KALAH',
      'Gold owns the bottom row. Blue owns the top. Sow counterclockwise, skipping the opposing store. Finish in your store to play again. Capture opposite seeds when ending in an empty home pit.',
    );
    b = Array(14).fill(4);
    b[6] = b[13] = 0;
    let order = [12, 11, 10, 9, 8, 7, 0, 1, 2, 3, 4, 5];
    function draw() {
      stat();
      msg('Gold store ' + b[6] + ' · Blue store ' + b[13]);
      grid(
        6,
        order.map((x) => b[x]),
        (j) => {
          let i = order[j],
            store = p === 1 ? 6 : 13;
          if (i >= store || i < store - 6 || !b[i]) return;
          let seeds = b[i];
          b[i] = 0;
          while (seeds) {
            i = (i + 1) % 14;
            if (i === (store + 7) % 14) continue;
            b[i]++;
            seeds--;
          }
          if (i < store && i >= store - 6 && b[i] === 1 && b[12 - i]) {
            b[store] += b[i] + b[12 - i];
            b[i] = b[12 - i] = 0;
          }
          if (i !== store) next();
          if (!b.slice(0, 6).some(Boolean) || !b.slice(7, 13).some(Boolean)) {
            for (let e of [6, 13])
              for (let j = e - 6; j < e; j++) {
                b[e] += b[j];
                b[j] = 0;
              }
            draw();
            announce(b[6], b[13]);
            return;
          }
          draw();
        },
        (j) => (Math.floor(order[j] / 7) === p - 1 ? 'on' : 'alt'),
      );
    }
    return draw();
  }
  intro(
    'LOCAL NINE MEN’S MORRIS',
    'Place nine pieces each. Complete a line of three on a ring or across midpoints to capture. Then slide along a line, or fly with only three left. Reduce the other side to two or block all moves.',
  );
  let rings = [
    [0, 3, 6, 27, 48, 45, 42, 21],
    [8, 10, 12, 26, 40, 38, 36, 22],
    [16, 17, 18, 25, 32, 31, 30, 23],
  ];
  const lines = rings
    .flatMap((r) => [0, 2, 4, 6].map((i) => [r[i], r[i + 1], r[(i + 2) % 8]]))
    .concat([1, 3, 5, 7].map((i) => rings.map((r) => r[i])));
  const spots = rings.flat(),
    mill = (i) =>
      lines.some((l) => l.includes(i) && l.every((j) => b[j] === b[i])),
    adj = (a, t) =>
      count(p) === 3 ||
      lines.some(
        (l) =>
          l.includes(a) &&
          Math.abs(l.indexOf(a) - l.indexOf(t)) === 1 &&
          l.includes(t),
      );
  let capture = false;
  b = Array(49).fill(0);
  function draw() {
    stat();
    msg(
      side(p) +
        (capture
          ? ' · remove a rival piece'
          : turns < 18
            ? ' · place a piece'
            : ' · move a piece'),
    );
    grid(
      7,
      b.map((x, i) =>
        spots.includes(i)
          ? chip(x) || '○'
          : i === 24
            ? ''
            : i % 7 === 3 || Math.floor(i / 7) === 3
              ? ''
              : '·',
      ),
      (i) => {
        if (!spots.includes(i)) return;
        if (capture) {
          if (
            b[i] !== 3 - p ||
            (mill(i) && spots.some((j) => b[j] === 3 - p && !mill(j)))
          )
            return;
          b[i] = 0;
          capture = false;
          next();
        } else {
          if (turns >= 18 && b[i] === p) {
            sel = i;
            draw();
            return;
          }
          if (b[i] || (turns >= 18 && (sel < 0 || !adj(sel, i)))) return;
          if (sel >= 0) b[sel] = 0;
          sel = -1;
          b[i] = p;
          if (mill(i)) capture = true;
          else next();
        }
        draw();
      },
      (i) =>
        i === sel
          ? 'on'
          : !spots.includes(i)
            ? 'fixed'
            : sel >= 0 && !b[i] && adj(sel, i)
              ? 'hint'
              : 'alt',
    );
    if (
      !capture &&
      turns >= 18 &&
      (count(p) < 3 ||
        !spots.some((i) => b[i] === p && spots.some((j) => !b[j] && adj(i, j))))
    )
      end(side(3 - p) + ' wins');
  }
  draw();
}

// Two opposite seats on a 52-square ring. Each turns into its own lane after
// the 51st occupied track cell. A six launches a pawn without advancing it.
const safeSquares = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const ring = (step, player) =>
  step < 0 || step >= 51 ? -1 : (step + 26 * (player - 1)) % 52;
const cross = [];
for (let [index, [x, y]] of [
  [1, 6],
  [2, 6],
  [3, 6],
  [4, 6],
  [5, 6],
  [6, 5],
  [6, 4],
  [6, 3],
  [6, 2],
  [6, 1],
  [6, 0],
  [7, 0],
  [8, 0],
].entries()) {
  for (let q = 0; q < 4; q++) {
    cross[q * 13 + index] = 15 * y + x;
    [x, y] = [14 - y, x];
  }
}
export function raceStep(positions, player, index, roll) {
  const start = positions[player][index],
    dest = start < 0 ? 0 : start + roll;
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(roll) ||
    roll < 1 ||
    roll > 6 ||
    dest > 56 ||
    (start < 0 && roll !== 6)
  )
    return;
  const enemy = 3 - player;
  for (let step = start + 1; step <= dest; step++) {
    const square = ring(step, player);
    if (square < 0 || safeSquares.has(square)) continue;
    for (const team of [1, 2]) {
      const count = positions[team].filter(
        (v) => ring(v, team) === square,
      ).length;
      if (count >= 2) return;
    }
  }
  const next = positions.map((team) => team.slice());
  next[player][index] = dest;
  const cell = ring(dest, player);
  const captured =
    cell < 0 || safeSquares.has(cell)
      ? -1
      : next[enemy].findIndex((v) => ring(v, enemy) === cell);
  if (captured >= 0) next[enemy][captured] = -1;
  return {
    next,
    captured: captured >= 0,
    home: dest === 56,
    won: next[player].every((x) => x === 56),
  };
}
function race(c) {
  const { intro, stage, controls, button, msg, stats, el, end } = c;
  let pos = [[], Array(4).fill(-1), Array(4).fill(-1)],
    turn = 1,
    sixes = 0,
    roll = 0,
    steps = 0;
  intro(
    'LOCAL LUDO',
    'Roll six to launch. Two pawns block a plain square. Stars protect everyone. A six, capture or finish earns another roll. A third straight six passes the turn. Get all four home exactly.',
  );
  const pass = () => {
    turn = 3 - turn;
    sixes = 0;
  };
  function draw(note) {
    controls.replaceChildren();
    stage.replaceChildren();
    stats(['Turn', side(turn)], ['Moves', steps], ['Die', roll || '–']);
    const board = el('div', stage, '', 'ludo-cross');
    board.setAttribute('aria-hidden', 'true');
    const cells = range(225).map((i) => {
      const x = i % 15,
        y = Math.floor(i / 15);
      return el(
        'span',
        board,
        '',
        x < 6 && y < 6 ? 'gold-yard' : x > 8 && y > 8 ? 'blue-yard' : '',
      );
    });
    cross.forEach((j, i) => {
      cells[j].className = 'lane';
      if (safeSquares.has(i)) cells[j].textContent = '★';
    });
    for (let i = 0; i < 5; i++) {
      cells[106 + i].className = 'gold-yard';
      cells[118 - i].className = 'blue-yard';
    }
    cells[112].textContent = '◆';
    const pieces = new Map();
    for (const team of [1, 2]) {
      pos[team].forEach((v, i) => {
        const square =
          v < 0
            ? [32, 34, 62, 64][i]
            : v >= 51
              ? 106 + v - 51
              : cross[ring(v, team)];
        const j = team === 2 && (v < 0 || v >= 51) ? 224 - square : square;
        if (!pieces.has(j)) pieces.set(j, [0, 0]);
        pieces.get(j)[team - 1]++;
      });
    }
    for (const [j, [a, b]] of pieces) {
      const cell = cells[j];
      cell.textContent = a && b ? a + '/' + b : String(a + b);
      cell.className = a && b ? 'mixed' : a ? 'gold-pawn' : 'blue-pawn';
    }
    for (const team of [1, 2])
      el(
        'div',
        stage,
        side(team) +
          ' · ' +
          pos[team]
            .map(
              (x, i) =>
                'P' +
                (i + 1) +
                ' ' +
                (x < 0
                  ? 'yard'
                  : x === 56
                    ? 'home'
                    : x >= 51
                      ? 'lane ' + (x - 50)
                      : ring(x, team) + 1),
            )
            .join(' · '),
        'pawn-row',
      );
    if (note) msg(note);
    if (!roll) {
      button(
        'Roll die',
        () => {
          roll = 1 + rand(6);
          sixes = roll === 6 ? sixes + 1 : 0;
          if (sixes === 3) {
            roll = 0;
            pass();
            draw('Three sixes · turn passed');
            return;
          }
          if (!range(4).some((i) => raceStep(pos, turn, i, roll))) {
            const d = roll;
            roll = 0;
            if (d !== 6) pass();
            draw('Rolled ' + d + ' · no legal move');
            return;
          }
          draw(side(turn) + ' rolled ' + roll + ' · choose a pawn');
        },
        'primary',
      );
    } else
      for (let i = 0; i < 4; i++) {
        const move = raceStep(pos, turn, i, roll);
        if (!move) continue;
        button(
          'Pawn ' + (i + 1),
          () => {
            pos = move.next;
            steps++;
            const who = side(turn),
              again = roll === 6 || move.captured || move.home;
            const result =
              who +
              ' · pawn ' +
              (i + 1) +
              (move.captured
                ? ' captured'
                : move.home
                  ? ' reached home'
                  : ' advanced');
            roll = 0;
            if (!again) pass();
            draw(result + (again ? ' · roll again' : ''));
            if (move.won)
              end(who + ' wins · all four home in ' + steps + ' moves');
          },
          'primary',
        );
      }
  }
  draw();
}
export function fleet(size, lengths) {
  const occupied = new Set();
  return lengths.map((length) => {
    const candidates = [];
    for (const i of range(size * size))
      for (const step of [1, size]) {
        if (step === 1 && (i % size) + length > size) continue;
        const ship = range(length).map((j) => i + j * step);
        if (ship.every((j) => j < size * size && !occupied.has(j)))
          candidates.push(ship);
      }
    if (!candidates.length) throw Error('Fleet does not fit');
    const ship = candidates[rand(candidates.length)];
    ship.forEach((i) => occupied.add(i));
    return ship;
  });
}
function fleetHunt(c) {
  const { intro, controls, stage, grid, button, stats, msg, end, el } = c;
  let duel = false,
    turn = 0,
    boards = [fleet(8, [4, 3, 3, 2, 2])],
    shots = [new Set(), new Set()];
  const sunk = (ship, marks) => ship.every((i) => marks.has(i));
  function handover(last) {
    stage.replaceChildren();
    controls.replaceChildren();
    stats(['Next', side(turn + 1)]);
    msg(last);
    el(
      'div',
      stage,
      'Pass the device to ' + side(turn + 1) + '. Keep both fleets private.',
      'readout',
    );
    button('Ready · ' + side(turn + 1), () => draw(), 'primary');
  }
  function draw() {
    const size = duel ? 10 : 8,
      marks = shots[turn],
      target = boards[duel ? 1 - turn : 0];
    const hits = target.flat().filter((i) => marks.has(i)).length,
      cleared = target.filter((ship) => sunk(ship, marks));
    const win = cleared.length === target.length,
      done = win || (!duel && marks.size === 36);
    controls.replaceChildren();
    stats(
      [duel ? 'Turn' : 'Shots left', duel ? side(turn + 1) : 36 - marks.size],
      ['Hits', hits + '/' + target.flat().length],
      ['Sunk', cleared.length + '/5'],
    );
    const map = target.flat(),
      wrecks = cleared.flat();
    const board = grid(
      size,
      range(size * size).map((i) =>
        marks.has(i)
          ? wrecks.includes(i)
            ? '×'
            : map.includes(i)
              ? '✹'
              : '·'
          : done && map.includes(i)
            ? '○'
            : '',
      ),
      (i) => {
        if (marks.has(i)) return;
        marks.add(i);
        const ship = target.find((s) => s.includes(i));
        const note =
          side(turn + 1) +
          ' · ' +
          (ship
            ? sunk(ship, marks)
              ? 'sank a ship of length ' + ship.length
              : 'hit'
            : 'miss');
        if (duel && !target.every((s) => sunk(s, marks))) {
          turn = 1 - turn;
          handover(note);
        } else {
          msg(duel ? note : note.split(' · ')[1]);
          draw();
        }
      },
      (i) =>
        wrecks.includes(i)
          ? 'on'
          : marks.has(i)
            ? map.includes(i)
              ? 'bad'
              : 'fixed'
            : '',
    );
    [...board.children].forEach((b, i) => {
      b.disabled = marks.has(i);
    });
    el(
      'div',
      stage,
      'Remaining lengths · ' +
        (target
          .filter((s) => !sunk(s, marks))
          .map((s) => s.length)
          .join(' · ') || 'none'),
      'readout',
    );
    if (done) {
      end(
        win
          ? (duel ? side(turn + 1) + ' wins' : 'Fleet cleared') +
              ' · ' +
              marks.size +
              ' shots'
          : hits + ' of 14 targets found',
      );
      return;
    }
    if (!duel && marks.size === 0)
      button('Two players', () => {
        duel = true;
        boards = [0, 1].map(() => fleet(10, [5, 4, 3, 3, 2]));
        intro(
          'LOCAL FLEETS',
          'Two random fleets. Take one turn per shot. Pass the device after each choice. View your fleet only in private. Sink all five ships to win.',
        );
        handover('Two fleets ready');
      });
    if (duel)
      button('My fleet', () => {
        controls.replaceChildren();
        const own = boards[turn].flat(),
          incoming = shots[1 - turn];
        const visible = grid(
          10,
          range(100).map((i) =>
            own.includes(i)
              ? incoming.has(i)
                ? '×'
                : '◆'
              : incoming.has(i)
                ? '·'
                : '',
          ),
          () => {},
          (i) =>
            own.includes(i) ? (incoming.has(i) ? 'bad' : 'hint') : 'fixed',
        );
        for (const e of visible.children) e.disabled = true;
        msg(side(turn + 1) + ' · your fleet');
        button(
          'Return to search',
          () => {
            msg('Choose one square');
            draw();
          },
          'primary',
        );
      });
  }
  intro(
    'FLEET HUNT',
    'Find five ships in 36 shots or select Two players before the first shot. Red means hit, gold means sunk, a dot means miss.',
  );
  draw();
}
