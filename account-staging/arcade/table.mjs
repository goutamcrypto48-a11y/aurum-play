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
  const { button, grid, intro, msg, stats, end, signal, stage, el, controls } =
    c;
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
  if (n === 18 || n === 20) {
    const ludo = n === 18,
      goal = ludo ? 57 : 100,
      track = ludo ? 52 : 100;
    let pos = [
        [],
        Array(ludo ? 4 : 1).fill(ludo ? -1 : 0),
        Array(ludo ? 4 : 1).fill(ludo ? -1 : 0),
      ],
      die = 0;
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
    const at = (v, k) =>
      ludo ? (v < 0 || v >= 52 ? -1 : (v + (k - 1) * 26) % 52) : v - 1;
    intro(
      'LOCAL RACE',
      ludo
        ? 'Two-player sprint. Roll six to launch a pawn or roll again. Blue starts at 27. Eight marked squares are safe. Reach 57 exactly with all four.'
        : 'Roll to climb to 100 exactly. Arrows indicate ladders and snakes. Overshoots stay in place.',
    );
    function move(i) {
      let v = pos[p][i];
      v = v < 0 ? 0 : v + die;
      if (!ludo) v = jumps[v] || v;
      const t = at(v, p);
      pos[p][i] = v;
      if (ludo && t >= 0 && ![0, 8, 13, 21, 26, 34, 39, 47].includes(t))
        pos[3 - p] = pos[3 - p].map((a) => (at(a, 3 - p) === t ? -1 : a));
      const win = pos[p].every((x) => x === goal),
        last = side(p) + ' rolled ' + die + ' → ' + v;
      if (!win && (!ludo || die !== 6)) next();
      die = 0;
      draw();
      msg(last);
      if (win) end(side(p) + ' wins the race');
    }
    function draw() {
      controls.replaceChildren();
      stat();
      const w = ludo ? 8 : 10;
      let cells = range(ludo ? 56 : 100).map((j) => {
        let i = ludo
          ? j
          : Math.floor(j / 10) * 10 +
            (Math.floor(j / 10) % 2 ? 9 - (j % 10) : j % 10);
        if (i >= track) return '';
        let tokens = [1, 2]
          .map((k) => (pos[k].some((v) => at(v, k) === i) ? chip(k) : ''))
          .join('');
        return (
          tokens ||
          (!ludo && jumps[i + 1]
            ? (jumps[i + 1] > i + 1 ? '↑' : '↓') + jumps[i + 1]
            : i +
              1 +
              (ludo && [0, 8, 13, 21, 26, 34, 39, 47].includes(i) ? '☆' : ''))
        );
      });
      grid(
        w,
        cells,
        () => {},
        () => 'fixed',
      ).classList.add('race');
      el(
        'div',
        stage,
        [1, 2]
          .map(
            (k) =>
              side(k) +
              ' ' +
              pos[k].map((x) => (x < 0 ? '–' : ludo ? x : x)).join(' · '),
          )
          .join('\n'),
        'readout',
      );
      if (!die)
        button(
          'Roll die',
          () => {
            die = 1 + rand(6);
            const allowed = pos[p]
              .map((x, i) => ((x < 0 ? die === 6 : x + die <= goal) ? i : -1))
              .filter((i) => i >= 0);
            if (!allowed.length) {
              let v = die;
              die = 0;
              next();
              draw();
              msg('Rolled ' + v + ' · no move');
            } else if (!ludo) move(0);
            else {
              draw();
              msg('Rolled ' + die + ' · choose a pawn');
              allowed.forEach((i) => button('Pawn ' + (i + 1), () => move(i)));
            }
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
  if (n === 23) {
    intro(
      'FLEET HUNT',
      'Find the hidden ships of lengths 4, 3, 3, 2 and 2 in 36 shots. Red squares are hits, dots are misses.',
    );
    for (let len of [4, 3, 3, 2, 2]) {
      for (;;) {
        let i = rand(64),
          dx = rand(2),
          a = range(len).map((j) => line(i, dx * j, (1 - dx) * j));
        if (a.every((t) => t >= 0 && !b[t])) {
          a.forEach((t) => (b[t] = 1));
          break;
        }
      }
    }
    let shots = new Set(),
      hits = 0;
    function draw() {
      stats(['Hits', hits + '/14'], ['Shots', 36 - shots.size]);
      grid(
        8,
        b.map((x, i) => (shots.has(i) ? (x ? '✹' : '·') : '')),
        (i) => {
          if (!shots.has(i)) {
            shots.add(i);
            hits += b[i];
            draw();
          }
        },
        (i) => (!shots.has(i) ? '' : b[i] ? 'bad' : 'fixed'),
      );
      if (hits === 14 || shots.size === 36)
        end(
          hits === 14
            ? 'Fleet cleared in ' + shots.size + ' shots'
            : hits + ' of 14 targets found',
        );
    }
    return draw();
  }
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
