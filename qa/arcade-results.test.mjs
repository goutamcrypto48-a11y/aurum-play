// Local acceptance scenarios. No remote API requests or accounts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { createAccountStagingServer } from '../account-staging/server.mjs';
test('free arcade finishes, navigation, real image decoding and offline recovery', async (t) => {
  const server = createAccountStagingServer({
    publishableKey: 'sb_publishable_mock_01234567890123456789',
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const root = 'http://127.0.0.1:' + server.address().port;
  let errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(4000);
  await page.goto(root + '/arcade/');
  const card = (i) => page.locator('#cards .cover img').nth(i);
  await t.test(
    'all 72 local covers decode and no heavy games preload',
    async () => {
      const before = await page.evaluate(() =>
        performance.getEntriesByType('resource').map((x) => x.name),
      );
      assert.equal(
        before.some((s) => /\/(motion|chess|sports|table|logic|club)\.mjs$/.test(s)),
        false,
      );
      for (let i = 0; i < 72; i++) {
        await card(i).scrollIntoViewIfNeeded();
        await page.waitForFunction(
          (i) =>
            document.querySelectorAll('#cards .cover img')[i].naturalWidth ===
            (i>=60?752:640),
          i,
        );
      }
    },
  );
  const launch = async (id) => {
    await page.goto(root + '/arcade/#game=' + id);
    await page
      .locator('#stage.stage-' + id + ' > *')
      .first()
      .waitFor();
  };
  const cells = async (indexes) => {
    for (const i of indexes)
      await page.locator('#stage .matrix button').nth(i).tap();
  };
  const finish = async (re) => {
    await page.locator('#stage .result').waitFor();
    assert.match(await page.locator('#stage .result').innerText(), re);
    await page.getByRole('button', { name: 'Play again', exact: true }).tap();
    await page.locator('#stage .result').waitFor({ state: 'detached' });
  };
  await t.test('memory match by revealed cards', async () => {
    await launch('memory');
    await page.evaluate(async () => {
      const remembered = new Map();
      const pick = (i) => document.querySelectorAll('.memory-card')[i].click();
      const available = () =>
        [...document.querySelectorAll('.memory-card')].flatMap((x, i) =>
          x.disabled ? [] : [i],
        );
      const inspect = (i) => {
        pick(i);
        const value =
          document.querySelectorAll('.memory-card')[i].querySelector('.card-face small').textContent;
        if(!value)throw new Error('Missing revealed face at '+i);
        remembered.set(i, value);
        return value;
      };
      for (let turn = 0; turn < 18 && available().length; turn++) {
        let a = available(),
          first =
            a.find((i) =>
              a.some(
                (j) =>
                  j !== i &&
                  remembered.has(i) &&
                  remembered.get(i) === remembered.get(j),
              ),
            ) ?? a.find((i) => !remembered.has(i));
        let value = inspect(first);
        let b = available(),
          second =
            b.find((i) => remembered.get(i) === value) ??
            b.find((i) => !remembered.has(i)) ??
            b[0];
        inspect(second);
        await new Promise((resolve) => setTimeout(resolve, 710));
      }
    });
    assert.match(await page.innerText('#message'), /six pairs/);
  });
  await t.test('2048 terminates on a full board with no merges', async () => {
    await launch('merge');
    await page.evaluate(() => {
      let seed = 123;
      for (
        let i = 0;
        i < 3000 &&
        !document.querySelector('#message').textContent.includes('No moves');
        i++
      ) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        document.querySelectorAll('[data-do=direction]')[seed >>> 30].click();
      }
    });
    assert.match(await page.innerText('#message'), /No moves/);
  });
  await t.test('sliding puzzle solved from visible tiles', async () => {
    await launch('slide');
    await page.evaluate(() => {
      let initial = [...document.querySelector('.slide-board').children]
        .map((b) => b.textContent || '0')
        .join('');
      let q = [initial],
        prev = new Map([[initial, null]]);
      for (let a of q) {
        if (a === '123456780') break;
        let k = a.indexOf('0');
        for (let j of [k + 1, k - 1, k + 3, k - 3]) {
          if (j < 0 || j >= 9 || Math.abs((j % 3) - (k % 3)) > 1) continue;
          let b = [...a];
          b[k] = b[j];
          b[j] = '0';
          let next = b.join('');
          if (!prev.has(next)) {
            prev.set(next, [a, j]);
            q.push(next);
          }
        }
      }
      let path = [],
        key = '123456780';
      while (key !== initial) {
        let [a, j] = prev.get(key);
        path.unshift(j);
        key = a;
      }
      for (let j of path)
        document.querySelector('.slide-board').children[j].click();
    });
    assert.match(await page.innerText('#message'), /Puzzle solved/);
  });
  await t.test('four discs, alternating columns', async () => {
    await launch('connect');
    for (let i of [0, 1, 0, 1, 0, 1, 0])
      await page.locator('[data-do=drop]').nth(i).tap();
    assert.match(await page.innerText('#message'), /Player 1 wins/);
    await page.getByRole('button',{name:'Game history',exact:true}).tap();
    assert.match(await page.locator('#session-log').innerText(),/Player 1 wins/);
    await page.reload();
    await page.locator('#stage.stage-connect > *').first().waitFor();
    await page.getByRole('button',{name:'Game history',exact:true}).tap();
    assert.match(await page.locator('#session-log').innerText(),/Player 1 wins/);
    await page.getByRole('button',{name:'Game history',exact:true}).tap();
    for (let i of [0,1,0,1,0,1,0]) await page.locator('[data-do=drop]').nth(i).tap();
    await page.getByRole('button',{name:'Play again',exact:true}).tap();
    assert.equal(await page.locator('.disc.p0').count(),42);
    await page.getByRole('button',{name:'How to play',exact:true}).tap();
    assert.equal(await page.locator('#guide-button').getAttribute('aria-expanded'),'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#guide-button').getAttribute('aria-expanded'),'false');
  });
  await t.test('sequence rejects an incorrect signal', async () => {
    await launch('pattern');
    await page.locator('[data-do=pattern-start]').tap();
    let index = Number(
      await page.locator('.pattern-pad.lit').getAttribute('data-i'),
    );
    await page
      .locator('.pattern-pad')
      .nth((index + 1) % 4)
      .tap();
    assert.match(await page.innerText('#message'), /Not quite/);
  });
  await t.test('reflex waits for the ready state', async () => {
    await launch('reaction');
    await page.locator('.reaction-area').tap();
    await page.locator('.reaction-ready').tap({ timeout: 7000 });
    assert.match(await page.innerText('#message'), /recorded/);
  });
  await t.test('hit all twenty targets', async () => {
    await launch('target');
    for (let i = 0; i < 20; i++) await page.locator('.target-on').tap();
    assert.match(await page.innerText('#message'), /Completed/);
  });
  await t.test('solve a shuffled word', async () => {
    await launch('word');
    const { words } = await import('../account-staging/arcade/rules.mjs');
    const signature = (x) => [...x].sort().join('');
    let letters = signature(await page.locator('.word-letters').textContent());
    for (let w of words.filter((w) => signature(w) === letters)) {
      await page.fill('#word-input', w);
      await page.keyboard.press('Enter');
      if ((await page.innerText('#message')).includes('Nicely')) break;
    }
    assert.match(await page.innerText('#message'), /Nicely/);
  });
  await t.test('chess ends in checkmate and permits replay', async () => {
    await launch('chess');
    await cells([53, 45, 12, 28, 54, 38, 3, 39]);
    await finish(/Checkmate/);
  });
  await t.test('parking legal slides reach exit', async () => {
    await launch('parking-puzzle');
    await cells([8, 2, 10, 34, 12, 17]);
    await finish(/Parked/);
  });
  await t.test('sokoban can be solved without a dead end', async () => {
    await launch('sokoban');
    for (const k of ['Left', 'Up', 'Down', 'Right', 'Right', 'Up'])
      await page.keyboard.press('Arrow' + k);
    await finish(/Solved/);
  });
  await t.test('word search finds all targets', async () => {
    await launch('word-search');
    await cells([0, 27, 6, 30, 56, 59, 36, 38, 8, 32]);
    await finish(/five words/);
  });
  await t.test('ten archery releases and play again', async () => {
    await launch('archery');
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    for (let i = 0; i < 10; i++)
      await page.getByRole('button', { name: 'Release', exact: true }).tap();
    await finish(/Ten arrows/);
  });
  await t.test(
    'slow local connection and offline replay of a loaded puzzle',
    async () => {
      const session = await page.context().newCDPSession(page);
      await session.send('Network.enable');
      await session.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 180,
        downloadThroughput: 150000,
        uploadThroughput: 50000,
      });
      await launch('crossword');
      await page.context().setOffline(true);
      for (const w of ['ball', 'area', 'lead', 'lads']) {
        await page.locator('#controls input').fill(w);
        await page.keyboard.press('Enter');
      }
      await finish(/Solved/);
      await page.context().setOffline(false);
      await page.reload();
      await page.locator('#controls input').waitFor();
    },
  );
  assert.deepEqual(errors, []);
});
