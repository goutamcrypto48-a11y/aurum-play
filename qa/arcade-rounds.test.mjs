// Isolated browser QA. Only the clock and random sequence are deterministic.
// The production game code supplies all input handling, collisions, scoring and results.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { createAccountStagingServer } from '../account-staging/server.mjs';
import { catalog } from '../account-staging/catalog.mjs';
test('complete individual arcade rounds with a test clock', async (t) => {
  const server = createAccountStagingServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  });
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(5000);
  await p.addInitScript(() => {
    let now = 1,
      next = 1,
      seed = 12345;
    const q = new Map();
    window.requestAnimationFrame = (fn) => {
      q.set(next, fn);
      return next++;
    };
    window.cancelAnimationFrame = (id) => q.delete(id);
    window.stepFrames = (count = 1) => {
      while (count-- && q.size) {
        now += 66;
        const callbacks = [...q.values()];
        q.clear();
        for (const fn of callbacks) fn(now);
      }
    };
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/arcade/';
  await p.goto(base);
  for (const { id, number: n } of catalog.filter((g) =>
    [
      17, 25, 27, 28, 30, 43, 18, 19, 20, 21, 22, 23, 24, 26, 29, 32, 35, 36,
      37, 38, 39, 40, 41, 42, 44, 45, 46, 47, 48, 49, 50, 51, 53, 54, 55, 56,
      57, 58, 59,
    ].includes(g.number),
  )) {
    await t.test(id, async () => {
      await p.goto(base + '#game=' + id);
      await p
        .locator('.stage-' + id + ' > *')
        .first()
        .waitFor({ state: 'attached' });
      const result = await p.evaluate((n) => {
        const $ = (s) => document.querySelector(s),
          cells = () => [...document.querySelectorAll('#stage .matrix button')],
          done = () => !!$('#stage .result');
        const btn = (title) =>
          [...document.querySelectorAll('#controls button')].find(
            (b) => b.textContent === title,
          );
        const press = (k) =>
          document.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
        const tap = (x, y) => {
          let c = $('canvas'),
            r = c.getBoundingClientRect();
          for(const type of ['pointerdown','pointerup']) c.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 1,
              clientX: r.left + (x * r.width) / 360,
              clientY: r.top + (y * r.height) / 360,
            }),
          );
        };
        if ($('canvas')) {
          btn('Start').click();
          const c = $('canvas');
          // Synthetic pointer events have no hardware pointer to capture.
          c.setPointerCapture = () => {};
          if (n === 41 || n === 49) press('ArrowRight');
          if (n === 53 || n === 57) tap(35, 301);
          for (let i = 0; i < (n === 58 ? 85 : 36) && !done(); i++) {
            if ([19, 58, 59].includes(n)) tap(i % 2 ? 120 : 180, 45);
            if (n === 44) btn('Drop').click();
            if (n === 46) btn('Jump').click();
            if (n === 54) btn('Shoot').click();
            if (n === 55) tap(62, 78);
            stepFrames(n === 46 ? 7 : n === 44 ? 4 : 130);
          }
        } else if (n === 17 || n === 25) {
          const pick = (a) => a[Math.floor(Math.random() * a.length)];
          for (let i = 0; i < 550 && !done(); i++) {
            const status = $('#message').textContent;
            const gold = status.startsWith('Gold');
            const own = gold ? '🟡' : '🔵',
              other = gold ? '🔵' : '🟡';
            const indexes = (token) =>
              cells().flatMap((b, i) =>
                b.textContent.includes(token) ? [i] : [],
              );
            if (status.includes('remove')) {
              for (const j of indexes(other)) {
                cells()[j].click();
                if (!$('#message').textContent.includes('remove')) break;
              }
            } else if (status.includes('place')) {
              cells()[pick(indexes('○'))].click();
            } else {
              const choices = indexes(own);
              while (choices.length && !$('.matrix .hint')) {
                const j = pick(choices);
                choices.splice(choices.indexOf(j), 1);
                cells()[j].click();
              }
              pick([...document.querySelectorAll('.matrix .hint')]).click();
            }
          }
        } else if (n === 27) {
          for (let turn = 0; turn < 20 && !done(); turn++) {
            const gems = cells().map((b) => b.textContent);
            let moved = false;
            for (let j = 0; j < 36 && !moved; j++)
              for (const k of [j + 1, j + 6]) {
                if (k > 35 || (k === j + 1 && j % 6 === 5)) continue;
                const swap = gems.slice();
                [swap[j], swap[k]] = [swap[k], swap[j]];
                if (
                  swap.some(
                    (v, i) =>
                      (i % 6 < 4 && v === swap[i + 1] && v === swap[i + 2]) ||
                      (v === swap[i + 6] && v === swap[i + 12]),
                  )
                ) {
                  cells()[j].click();
                  cells()[k].click();
                  moved = true;
                  break;
                }
              }
            if (!moved) throw Error('No legal match');
          }
        } else if (n === 28) {
          for (let i = 0; i < 300 && !done(); i++) cells()[0].click();
        } else if (n === 30) {
          let answer = {
            3: '0111010001111111000110001',
            '1·1': '0101011111111110111000100',
            1: '0010001110111110010000100',
          }[cells()[6].textContent];
          for (let i = 0; i < 25; i++)
            if (answer[i] === '1')
              cells()[7 + Math.floor(i / 5) * 6 + (i % 5)].click();
        } else if (n === 43) {
          const path = new Map([[12, []]]);
          for (const [pos, steps] of path)
            for (const j of [pos - 11, pos + 11, pos + 1, pos - 1]) {
              if (!path.has(j) && !cells()[j].classList.contains('alt'))
                path.set(j, [...steps, j]);
            }
          for (let i of path.get(108)) cells()[i].click();
        } else if (n === 18 || n === 20) {
          for (let i = 0; i < 1500 && !done(); i++)
            $('#controls button').click();
        } else if (n === 21) {
          for (let i = 0; i < 60 && !done(); i++) $('.matrix .hint').click();
        } else if (n === 22) {
          for (let i = 0; i < 81 && !done(); i++) cells()[i].click();
        } else if (n === 23 || n === 29) {
          for (let i = 0; i < 64 && !done(); i++) cells()[i].click();
        } else if (n === 24) {
          for (let i = 0; i < 200 && !done(); i++)
            cells()
              .find(
                (b) => b.classList.contains('on') && Number(b.textContent) > 0,
              )
              .click();
        } else if (n === 26) {
          for (let i = 0; i < 81 && !done(); i++) {
            if (cells()[i].textContent) continue;
            cells()[i].click();
            for (let k = 1; k <= 9 && !cells()[i].textContent; k++)
              btn(String(k)).click();
          }
        } else if (n === 32) {
          for (let i = 0; i < 12 && !done(); i++) {
            let j = cells().findIndex((x) => x.classList.contains('piece' + i));
            if (i !== j) {
              cells()[i].click();
              cells()[j].click();
            }
          }
        } else if (n === 35) {
          for (let i = 0; i < 6 && !done(); i++) {
            $('#controls input').value = 'STORM';
            btn('Submit').click();
          }
        }
        return {
          end: $('#stage .result')?.innerText,
          hud: $('#stats').innerText,
          again: !!btn('Play again'),
        };
      }, n);
      assert.ok(
        result.again &&
          result.end &&
          !/NaN|undefined/.test(result.hud + result.end),
        JSON.stringify(result),
      );
      assert.deepEqual(errors, []);
    });
  }
});
