import { arena } from './motion.mjs';
import { range, rand } from './engine.mjs';
const descriptions = {
  19: [
    'CARROM',
    'Solo board · 24 shots. Tap the baseline to position, then tap above to aim. Farther taps add power. Each disc scores one. Cover the red queen with another disc on this shot or the next for three extra. A pocketed striker costs one and cancels an uncovered queen.',
  ],
  53: [
    'AIR HOCKEY',
    'Drag your gold paddle across the bottom half. Score through the top goal. First to five wins.',
  ],
  54: [
    'BASKETBALL',
    'Tap to release the moving ball. Lead the hoop as the ball rises. Ten shots, two points per basket.',
  ],
  55: [
    'PENALTY KICKS',
    'Tap a spot inside the goal to shoot past the moving keeper. Take five penalties.',
  ],
  56: [
    'CRICKET BATTING',
    'Play a two-over innings. Tap Swing as the ball reaches the gold crease. Three wickets ends your innings.',
  ],
  57: [
    'TABLE TENNIS',
    'Drag the lower bat or use arrows. Return the ball after its bounce. Win to 11 by two clear points.',
  ],
  58: [
    'BOWLING',
    'Tap the lane to aim. Two rolls per frame unless you strike. Play ten frames. A strike adds your next two rolls and a spare adds one. Earn extra rolls in the tenth. Only settled frames count in your score.',
  ],
  59: [
    'MINI GOLF',
    'Tap to putt toward a point. Longer distances add power. Bank off walls and avoid the bunker. Sink three putts in 15 strokes.',
  ],
  60: [
    'ARCHERY CHALLENGE',
    'Tap to stop the moving sight. Score up to ten per shot based on distance from the bullseye. Ten shots.',
  ],
};
export function play(n, c) {
  return arena({...c, canvasNumber:n}, ...descriptions[n], (a) => {
    const {
        g,
        sprite,
        surface,
        circle,
        rect,
        line,
        label,
        hud,
        finish,
        control,
        held,
        aim,
        clamp,
        colors,
        beep,
      } = a,
      [gold, mint, red, sky, white] = colors;
    let x = 180,
      y = 300,
      dx = 0,
      dy = 0,
      s = 0,
      shots = 0,
      opp = 0,
      live = false,
      t = 0,
      u = 180,
      v = 60,
      objects = [];
    const respond = (x, y) => {
      u = clamp(x, 22, 338);
      v = clamp(y, 202, 340);
    };
    const paddle = (x, y, color) => {
      if(sprite(color===red?'malletRed':'malletGold',x-21,y-21,42,42))return;
      circle(x, y, 21, color);
      circle(x, y, 12, '#312943');
    };
    if (n === 53 || n === 57) {
      let hockey = n === 53,
        ai = 180;
      u = 180;
      v = 307;
      function serve() {
        x = 180;
        y = 180;
        dx = rand(2) ? 1.8 : -1.8;
        dy = rand(2) ? 3.6 : -3.6;
      }
      serve();
      aim(respond, respond);
      control('←');
      control('→');
      return {
        step() {
          u = clamp(u + (held.has('→') - held.has('←')) * 5, 20, 340);
          ai += clamp(x - ai, -2.8, 2.8);
          x += dx;
          y += dy;
          if (x < 10 || x > 350) {
            dx = x < 10 ? Math.abs(dx) : -Math.abs(dx);
            x = clamp(x, 10, 350);
          }
          for (let [px, py, sign] of [
            [ai, 46, 1],
            [u, hockey ? v : 314, -1],
          ]) {
            let hit = hockey
              ? Math.hypot(px - x, py - y) < 31
              : Math.abs(py - y) < 10 && Math.abs(x - px) < 42;
            if (hit && dy * sign < 0) {
              dx = clamp((x - px) * 0.17, -5, 5);
              // Retain lateral momentum on a central hit so the puck cannot
              // bounce indefinitely along the same line outside the goal.
              if (hockey && Math.abs(dx) < 0.85) dx = x < 180 ? 0.85 : -0.85;
              dy = sign * Math.min(6, Math.abs(dy) + 0.12);
              beep();
            }
          }
          if (y < 7 || y > 353) {
            if (hockey && Math.abs(x - 180) > 62) {
              dy = y < 7 ? Math.abs(dy) : -Math.abs(dy);
              y = clamp(y, 7, 353);
            } else {
              if (y < 7) s++;
              else opp++;
              serve();
              if (
                Math.max(s, opp) >= (hockey ? 5 : 11) &&
                (hockey || Math.abs(s - opp) >= 2)
              )
                return finish(s, s > opp ? 'Won' : 'Rival scored ' + opp);
            }
          }
          hud(s, 'Rival ' + opp);
        },
        draw() {
          if(surface(4,2,2,356,356))rect(2,2,356,356,hockey?'#21324b33':'#11615b99');
          else rect(2, 2, 356, 356, hockey ? '#21324b' : '#11615b');
          line(0, 180, 360, 180, 3, white);
          if (hockey) {
            rect(118, 0, 124, 8, mint);
            rect(118, 352, 124, 8, red);
            paddle(ai, 46, red);
            paddle(u, v, gold);
          } else {
            line(180, 0, 180, 360, 1, white);
            rect(ai - 34, 40, 68, 12, red);
            rect(u - 34, 308, 68, 12, gold);
            circle(x, y + 9, 5, '#0006');
          }
          const radius=hockey?10:6+4*Math.abs(Math.sin((y*Math.PI)/135));
          if(!sprite(hockey?'puck':'pingpong',x-radius,y-radius,radius*2,radius*2))
            circle(x,y,radius,white);
        },
      };
    }
    if (n === 54 || n === 55 || n === 60) {
      let basket = n === 54,
        bow = n === 60,
        hit = 0,
        limit = n === 55 ? 5 : 10;
      const shoot = (px, py) => {
        if (live) return;
        if (bow) {
          let points = Math.max(
            0,
            10 - Math.floor(Math.hypot(x - 180, y - 169) / 14),
          );
          objects.push([x, y]);
          s += points;
          hit = points;
          shots++;
          beep();
          if (shots === 10) return finish(s, 'Ten arrows');
          return;
        }
        if (!basket && (px < 30 || px > 330 || py < 40 || py > 165)) return;
        live = true;
        t = 0;
        u = px;
        v = py;
        dx = x;
        shots++;
      };
      aim(shoot);
      if (basket || bow)
        control(bow ? 'Release' : 'Shoot', () => shoot(0, 0), 'action');
      return {
        step() {
          if (bow) {
            x = 180 + 122 * Math.sin(a.t / 32);
            y = 169 + 100 * Math.cos(a.t / 23);
          } else if (!live) {
            x = basket ? 180 + 138 * Math.sin(a.t / 34) : 180;
            y = 300;
          } else {
            t++;
            if (basket) {
              y = 300 - 9 * t + 0.09 * t * t;
              if (t === 70) {
                hit = Math.abs(x - 180) < 23 ? 2 : 0;
                s += hit;
                beep();
              }
            } else {
              x = 180 + ((u - 180) * t) / 35;
              y = 300 + ((v - 300) * t) / 35;
              if (t === 35) {
                hit =
                  Math.abs(x - (180 + 104 * Math.sin(a.t / 25))) < 39 && y > 77
                    ? 0
                    : 1;
                s += hit;
                beep();
              }
            }
            if (t >= (basket ? 90 : 36)) {
              live = false;
              if (shots === limit) return finish(s, 'Round complete');
            }
          }
          hud(s, shots + '/' + limit + ' · +' + hit);
        },
        draw() {
          if (bow) {
            for (let i = 10; i >= 1; i--)
              circle(
                180,
                169,
                i * 14,
                [gold, red, sky, '#312943', white][Math.floor((i - 1) / 2)],
              );
            objects.forEach(([u, v]) => circle(u, v, 4, '#100f13'));
            line(x - 15, y, x + 15, y, 2, white);
            line(x, y - 15, x, y + 15, 2, white);
            circle(x, y, 3, '#100f13');
          } else if (basket) {
            rect(130, 62, 100, 6, white);
            rect(149, 109, 62, 5, red);
            for (let j = 0; j <= 5; j++)
              line(150 + j * 12, 114, 160 + j * 8, 150, 1, white);
            if(!sprite('basketball',x-15,y-15,30,30,t*.015)){
              circle(x, y, 15, '#fa8435');
              line(x - 15, y, x + 15, y, 2, '#241829');
            }
          } else {
            rect(0, 170, 360, 190, '#13573c33');
            rect(21, 31, 318, 144, white);
            rect(30, 40, 300, 125, '#21324b');
            for (let i = 30; i < 331; i += 20) line(i, 40, i, 165, 1, '#fff3');
            let k = 180 + 104 * Math.sin(a.t / 25);
            if(!sprite('keeper',k-38,77,76,79)){
              circle(k, 89, 12, gold);
              rect(k - 15, 101, 30, 55, red);
              rect(k - 38, 107, 76, 9, red);
            }
            if(!sprite('football',x-12,y-12,24,24,t*.025))circle(x, y, 12, white);
          }
        },
      };
    }
    if (n === 56) {
      let wickets = 0,
        speed = 3,
        feedback = '';
      y = 20;
      const swing = () => {
        if (!live) return;
        let d = Math.abs(285 - y),
          runs = d < 6 ? 6 : d < 13 ? 4 : d < 24 ? 2 : d < 36 ? 1 : 0;
        s += runs;
        feedback = runs ? '+' + runs : 'Wicket';
        if (!runs) wickets++;
        shots++;
        live = false;
        t = 0;
        beep();
        if (shots === 12 || wickets === 3)
          finish(s, s + ' / ' + wickets + ' · Innings complete');
      };
      control('Swing', swing, 'action');
      aim(swing);
      return {
        step() {
          if (!live) {
            if (++t >= 40) {
              live = true;
              y = 24;
              speed = 2.6 + rand(40) / 10;
            }
          } else {
            y += speed;
            if (y > 330) swing();
          }
          hud(s, wickets + ' out · ' + shots + '/12');
        },
        draw() {
          if(surface(6,100,0,160,360))rect(100,0,160,360,'#87614555');
          else rect(100, 0, 160, 360, '#876145');
          rect(100, 282, 160, 5, gold);
          for (let i = -1; i <= 1; i++) rect(178 + i * 10, 300, 4, 32, white);
          if (live) {
            if(!sprite('cricket',169,y-11,22,22,y*.012)){
              circle(180, y, 11, red);
              rect(177, y - 9, 3, 18, white);
            }
            if(!sprite('bat',208,233,14,82,.25))line(225, 235, 205, 313, 13, gold);
          } else {
            if(!sprite('bat',179,234,14,104,-1.28))line(135, 270, 235, 300, 14, gold);
            label(feedback, 180, 185, 23);
          }
        },
      };
    }
    if (n === 59) {
      let holes = [
          [270, 55],
          [60, 96],
          [290, 90],
        ],
        start = () => {
          x = 54;
          y = 306;
          dx = dy = 0;
        };
      start();
      aim((px, py) => {
        if (live) return;
        dx = (px - x) / 28;
        dy = (py - y) / 28;
        shots++;
        live = true;
      });
      return {
        step() {
          if (!live) return;
          let ox = x,
            oy = y;
          x += dx;
          y += dy;
          dx *= 0.979;
          dy *= 0.979;
          if (x < 20 || x > 340) {
            x = clamp(x, 20, 340);
            dx *= -0.85;
          }
          if (y < 20 || y > 340) {
            y = clamp(y, 20, 340);
            dy *= -0.85;
          }
          if (x > 90 && x < 260 && y > 155 && y < 201) {
            if (oy <= 155 || oy >= 201) dy *= -0.8;
            else dx *= -0.8;
            x = ox;
            y = oy;
          }
          let [hx, hy] = holes[s];
          if (Math.hypot(x - hx, y - hy) < 15 && Math.hypot(dx, dy) < 6) {
            s++;
            beep();
            live = false;
            start();
            if (s === 3) return finish(shots, 'Completed · strokes');
          }
          if (Math.hypot(dx, dy) < 0.12) live = false;
          if (!live && shots >= 15) return finish(s, 'Holes in 15 strokes');
          hud(s, shots + ' strokes');
        },
        draw() {
          if(!surface(5,10,10,340,340))rect(10, 10, 340, 340, '#186954');
          rect(98, 163, 154, 30, '#d2a371');
          let [u, v] = holes[Math.min(s, 2)];
          circle(u, v, 14, '#10251c');
          line(u, v, u, v - 36, 2, white);
          rect(u, v - 36, 20, 12, red);
          if(!sprite('golf',x-8,y-8,16,16))circle(x, y, 8, white);
        },
      };
    }
    const bowling = n === 58;
    let frame = 1,
      ball = 1;
    const deliveries = [];
    const scorecard = bowling
      ? c.el('div', c.stage, '', 'bowling-sheet')
      : null;
    if(scorecard&&c.controls.after){
      c.controls.after(scorecard);
      c.signal.addEventListener('abort',()=>scorecard.remove(),{once:true});
    }
    function renderFrames(game) {
      scorecard.replaceChildren();
      for (let f = 0; f < 10; f++) {
        const entry = game.frames[f];
        const slot = c.el('div', scorecard);
        c.el('small', slot, 'F' + (f + 1));
        const pins =
          entry?.rolls ??
          (game.frame === f + 1
            ? deliveries.slice(deliveries.length - game.ball + 1)
            : []);
        const symbols = pins.map((n, i) => {
          if (i === 1 && pins[0] < 10 && n + pins[0] === 10) return '/';
          if (i === 2 && pins[0] === 10 && pins[1] < 10 && pins[1] + n === 10)
            return '/';
          return n === 10 ? 'X' : n || '–';
        });
        c.el('b', slot, symbols.join(' ') || '·');
        c.el('span', slot, entry?.score ?? '');
      }
    }
    if (bowling) renderFrames(scoreBowling(deliveries));
    function rack() {
      objects = [];
      if (bowling) {
        for (let j = 0; j < 4; j++)
          for (let i = 0; i <= j; i++)
            objects.push({
              x: 180 + (i - j / 2) * 28,
              y: 118 - j * 24,
              dx: 0,
              dy: 0,
            });
      } else {
        objects.push({ x: 180, y: 180, dx: 0, dy: 0, queen: true });
        for (const [count, radius] of [
          [6, 23],
          [12, 46],
        ]) {
          for (let i = 0; i < count; i++) {
            const angle = (i * 2 * Math.PI) / count;
            objects.push({
              x: 180 + radius * Math.cos(angle),
              y: 180 + radius * Math.sin(angle),
              dx: 0,
              dy: 0,
              light: i % 2 === 0,
            });
          }
        }
      }
    }
    rack();
    let striker = { x: 180, y: 304, dx: 0, dy: 0 };
    let queenState = 'on board';
    function place(x) {
      const free = range(225)
        .map((i) => 68 + i)
        .filter((t) =>
          objects.every((o) => o.out || Math.hypot(t - o.x, 304 - o.y) >= 25),
        );
      if (free.length)
        striker.x = free.reduce((a, b) =>
          Math.abs(a - x) <= Math.abs(b - x) ? a : b,
        );
      else
        c.msg('Baseline occupied · the nearest disc will move on the break.');
    }
    function replaceQueen() {
      for (let r = 0; r <= 150; r += 15)
        for (let i = 0; i < 24; i++) {
          const x = 180 + r * Math.cos((i * Math.PI) / 12),
            y = 180 + r * Math.sin((i * Math.PI) / 12);
          if (objects.every((o) => Math.hypot(o.x - x, o.y - y) >= 22)) {
            objects.push({ x, y, dx: 0, dy: 0, queen: true });
            return;
          }
        }
    }
    if (!bowling) {
      control('←', () => {
        if (!live) place(striker.x - 30);
      });
      control('→', () => {
        if (!live) place(striker.x + 30);
      });
    }
    aim((u, v) => {
      if (live) return;
      if (v >= 284 && !bowling) {
        place(u);
        return;
      }
      if (v >= 296) return;
      const d = Math.hypot(u - striker.x, v - 304);
      const power = bowling ? 10 : clamp(d / 20, 4, 15);
      striker.dx = ((u - striker.x) / d) * power;
      striker.dy = ((v - 304) / d) * power;
      live = true;
      shots++;

      t = 0;
    });
    return {
      step() {
        if (!live) return;
        t++;
        let all = [striker, ...objects];
        for (let o of all) {
          if (o.out) continue;
          o.x += o.dx;
          o.y += o.dy;
          o.dx *= bowling ? 0.99 : 0.982;
          o.dy *= bowling ? 0.99 : 0.982;
          if (bowling) {
            if (o.x < 68 || o.x > 292 || o.y < 18) o.out = true;
            if (o !== striker && Math.hypot(o.dx, o.dy) > 0.8) o.hit = true;
          } else if (
            Math.min(o.x, 360 - o.x) < 37 &&
            Math.min(o.y, 360 - o.y) < 37
          ) {
            o.out = true;
            // Score together at rest so pocket order cannot change the cover rule.
            beep();
          } else {
            if (o.x < 25 || o.x > 335) {
              o.x = clamp(o.x, 25, 335);
              o.dx *= -0.88;
            }
            if (o.y < 25 || o.y > 335) {
              o.y = clamp(o.y, 25, 335);
              o.dy *= -0.88;
            }
          }
        }
        all.forEach((o, i) => {
          if (o.out) return;
          for (let q of all.slice(i + 1)) {
            if (q.out) continue;
            let x = q.x - o.x,
              y = q.y - o.y,
              d = Math.hypot(x, y) || 0.001;
            const contact = o === striker ? 25 : 22;
            if (d >= contact) continue;
            if (!bowling) {
              const nudge = (contact - d) / (2 * d);
              o.x -= x * nudge;
              o.y -= y * nudge;
              q.x += x * nudge;
              q.y += y * nudge;
            }
            let f = ((o.dx - q.dx) * x + (o.dy - q.dy) * y) / (d * d);
            if (f > 0) {
              o.dx -= f * x;
              o.dy -= f * y;
              q.dx += f * x;
              q.dy += f * y;
              if (bowling && q !== striker) q.hit = true;
            }
          }
        });
        if (
          t > 260 ||
          all.every((o) => o.out || Math.hypot(o.dx, o.dy) < 0.15)
        ) {
          live = false;
          const foul = !!striker.out;
          striker = { x: 180, y: 304, dx: 0, dy: 0 };
          if (bowling) {
            deliveries.push(objects.filter((o) => o.hit || o.out).length);
            const game = scoreBowling(deliveries);
            renderFrames(game);
            frame = game.frame;
            ball = game.ball;
            s = game.score;
            if (game.done)
              return finish(s, s === 300 ? 'Perfect game' : 'Ten frames');
            if (game.pins === 10) rack();
            else objects = objects.filter((o) => !o.out && !o.hit);
          } else {
            const removed = objects.filter((o) => o.out);
            const state = scoreCarrom(
              queenState,
              removed.filter((o) => !o.queen).length,
              removed.some((o) => o.queen),
              foul,
            );
            queenState = state.queen;
            s += state.points;
            objects = objects.filter((o) => !o.out);
            for (const o of objects) o.dx = o.dy = 0;
            if (state.replace) replaceQueen();
            place(180);
            c.msg(
              (foul ? 'Striker foul · ' : '') +
                (state.replace
                  ? 'Queen returned'
                  : queenState === 'cover'
                    ? 'Cover the queen now'
                    : queenState === 'covered'
                      ? 'Queen covered'
                      : 'Queen on board'),
            );
            if (!objects.some((o) => !o.queen) || shots === 24)
              return finish(
                s,
                (!objects.length ? 'Board cleared' : 'Pocket score') +
                  (queenState === 'covered'
                    ? ' · queen covered'
                    : ' · no queen bonus'),
              );
          }
        }
        hud(
          s,
          bowling
            ? 'Frame ' + frame + ' · Roll ' + ball
            : 'Shot ' + shots + '/24',
        );
      },
      draw() {
        if (bowling) {
          rect(0,0,68,360,'#101b2ce0');rect(292,0,68,360,'#101b2ce0');
          if(!surface(6,68,0,224,360))rect(68, 0, 224, 360, '#997144');
          for (let i = 1; i < 8; i++) rect(68 + 28 * i, 0, 1, 360, '#dba369');
        } else {
          if(!surface(8,12,12,336,336))rect(12, 12, 336, 336, '#bc8953');
          circle(180, 180, 70, '#6f402d');
          circle(180, 180, 67, '#dca870');
          circle(180, 180, 17, '#934a31');
          circle(180, 180, 13, '#e2ae73');
          for (const [x, y] of [
            [27, 27],
            [333, 27],
            [27, 333],
            [333, 333],
          ])
            line(
              x,
              y,
              x + (x < 180 ? 52 : -52),
              y + (y < 180 ? 52 : -52),
              2,
              '#733e2e',
            );
          for (const v of [56, 304]) {
            line(68, v, 292, v, 3, '#733e2e');
            line(v, 68, v, 292, 3, '#733e2e');
            for (const u of [68, 292]) {
              circle(u, v, 7, '#923f2c');
              circle(v, u, 7, '#923f2c');
            }
          }
          for (let u of [27, 333])
            for (let v of [27, 333]) circle(u, v, 17, '#211a23');
        }
        rect(68, 304, 224, 2, gold);
        objects.forEach((o, i) => {
          if (!o.out) {
            const piece=bowling?'pin':o.queen?'queen':o.light?'discLight':'discDark';
            if(sprite(piece,o.x-11,o.y-(bowling?17:11),22,bowling?30:22))return;
            circle(
              o.x,
              o.y,
              11,
              bowling
                ? white
                : o.queen
                  ? '#ad193e'
                  : o.light
                    ? '#fff6df'
                    : '#231e29',
            );
            if (!bowling) {
              circle(
                o.x,
                o.y,
                8,
                o.queen ? red : o.light ? '#ebdcbe' : '#464155',
              );
              circle(
                o.x,
                o.y,
                6,
                o.queen ? '#cc2144' : o.light ? '#fff6df' : '#231e29',
              );
            }
            if (bowling) rect(o.x - 8, o.y, 16, 4, red);
          }
        });
        if (!striker.out&&!sprite(bowling?'bowling':'striker',striker.x-14,striker.y-14,28,28))
          circle(striker.x, striker.y, 14, sky);
      },
    };
  });
}

// Strike and spare bonuses use the next physical deliveries, including fills in the tenth.
export function scoreBowling(rolls) {
  const frames = [];
  let pos = 0,
    score = 0,
    pins = 10,
    frame = 1,
    ball = 1;
  const take = () => {
    const n = rolls[pos++];
    if (!Number.isInteger(n) || n < 0 || n > pins)
      throw Error('Invalid pin count');
    pins -= n;
    return n;
  };
  for (; frame <= 10 && pos < rolls.length; frame++) {
    const start = pos;
    const first = take();
    if (first === 10) pins = 10;
    else if (pos === rolls.length) {
      ball = 2;
      break;
    } else take();
    if (frame === 10) {
      const bonus = first === 10 || pins === 0;
      if (pins === 0) pins = 10;
      const need = bonus ? 3 : 2;
      while (pos - start < need && pos < rolls.length) {
        take();
        if (!pins) pins = 10;
      }
      if (pos - start < need) {
        ball = pos - start + 1;
        break;
      }
    }
    const end =
      frame === 10 ? pos : first === 10 ? pos + 2 : !pins ? pos + 1 : pos;
    if (end <= rolls.length)
      score += rolls.slice(start, end).reduce((a, b) => a + b, 0);
    frames.push({
      score: end <= rolls.length ? score : null,
      rolls: rolls.slice(start, pos),
    });
    pins = 10;
  }
  if (pos !== rolls.length) throw Error('Too many rolls');
  return { frame, ball, pins, score, frames, done: frame > 10 };
}

export function scoreCarrom(previous, discs, queenPocketed, foul) {
  const atRisk = previous === 'cover' || queenPocketed;
  const earns = atRisk && !foul && discs > 0;
  const replace = atRisk && !earns && (foul || previous === 'cover');
  return {
    points: discs + (earns ? 3 : 0) - (foul ? 1 : 0),
    replace,
    queen: earns
      ? 'covered'
      : replace
        ? 'on board'
        : queenPocketed
          ? 'cover'
          : previous,
  };
}
