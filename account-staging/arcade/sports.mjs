import { arena } from './motion.mjs';
import { range, rand } from './engine.mjs';
const descriptions = {
  19: [
    'CARROM',
    'Tap the board to launch the striker toward that point. Pocket the nine coins in 15 shots. A pocketed striker costs one point.',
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
    'Tap the lane to aim. Two rolls per frame unless you strike. Play three frames and score one point per pin.',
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
  return arena(c, ...descriptions[n], (a) => {
    const {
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
          rect(2, 2, 356, 356, hockey ? '#21324b' : '#11615b');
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
          circle(
            x,
            y,
            hockey ? 10 : 6 + 4 * Math.abs(Math.sin((y * Math.PI) / 135)),
            white,
          );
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
            circle(x, y, 15, '#fa8435');
            line(x - 15, y, x + 15, y, 2, '#241829');
          } else {
            rect(0, 170, 360, 190, '#13573c');
            rect(21, 31, 318, 144, white);
            rect(30, 40, 300, 125, '#21324b');
            for (let i = 30; i < 331; i += 20) line(i, 40, i, 165, 1, '#fff3');
            let k = 180 + 104 * Math.sin(a.t / 25);
            circle(k, 89, 12, gold);
            rect(k - 15, 101, 30, 55, red);
            rect(k - 38, 107, 76, 9, red);
            circle(x, y, 12, white);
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
          rect(100, 0, 160, 360, '#876145');
          rect(100, 282, 160, 5, gold);
          for (let i = -1; i <= 1; i++) rect(178 + i * 10, 300, 4, 32, white);
          if (live) {
            circle(180, y, 11, red);
            rect(177, y - 9, 3, 18, white);
            line(225, 235, 205, 313, 13, gold);
          } else {
            line(135, 270, 235, 300, 14, gold);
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
          rect(10, 10, 340, 340, '#186954');
          rect(98, 163, 154, 30, '#d2a371');
          let [u, v] = holes[Math.min(s, 2)];
          circle(u, v, 14, '#10251c');
          line(u, v, u, v - 36, 2, white);
          rect(u, v - 36, 20, 12, red);
          circle(x, y, 8, white);
        },
      };
    }
    const bowling = n === 58;
    let frame = 1,
      rolls = 0;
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
      } else
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++)
            objects.push({ x: 180 + i * 24, y: 170 + j * 24, dx: 0, dy: 0 });
    }
    rack();
    let striker = { x: 180, y: 304, dx: 0, dy: 0 };
    aim((u, v) => {
      if (live || v >= 296) return;
      const d = Math.hypot(u - 180, v - 304);
      striker.dx = ((u - 180) / d) * 10;
      striker.dy = ((v - 304) / d) * 10;
      live = true;
      shots++;
      rolls++;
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
            s += o === striker ? -1 : 1;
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
            if (d >= (o === striker ? 25 : 22)) continue;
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
          striker = { x: 180, y: 304, dx: 0, dy: 0 };
          if (bowling) s += objects.filter((o) => o.hit || o.out).length;
          objects = objects.filter((o) => !o.out && !o.hit);
          if (bowling && (rolls === 2 || !objects.length)) {
            frame++;
            rolls = 0;
            rack();
          }
          if (bowling ? frame > 3 : !objects.length || shots === 15)
            return finish(s, bowling ? 'Pins down' : 'Pocket score');
        }
        hud(s, bowling ? 'Frame ' + frame : 'Shot ' + shots + '/15');
      },
      draw() {
        if (bowling) {
          rect(68, 0, 224, 360, '#997144');
          for (let i = 1; i < 8; i++) rect(68 + 28 * i, 0, 1, 360, '#dba369');
        } else {
          rect(12, 12, 336, 336, '#bc8953');
          circle(180, 170, 65, '#966746');
          for (let u of [27, 333])
            for (let v of [27, 333]) circle(u, v, 17, '#211a23');
        }
        rect(68, 304, 224, 2, gold);
        objects.forEach((o, i) => {
          if (!o.out) {
            circle(o.x, o.y, 11, bowling ? white : i % 2 ? white : '#231e29');
            if (bowling) rect(o.x - 8, o.y, 16, 4, red);
          }
        });
        if (!striker.out) circle(striker.x, striker.y, 14, sky);
      },
    };
  });
}
