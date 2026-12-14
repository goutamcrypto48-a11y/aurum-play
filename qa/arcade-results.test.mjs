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
    'all 60 local covers decode and no heavy games preload',
    async () => {
      const before = await page.evaluate(() =>
        performance.getEntriesByType('resource').map((x) => x.name),
      );
      assert.equal(
        before.some((s) => /\/(motion|chess|sports|table|logic)\.mjs$/.test(s)),
        false,
      );
      for (let i = 0; i < 60; i++) {
        await card(i).scrollIntoViewIfNeeded();
        await page.waitForFunction(
          (i) =>
            document.querySelectorAll('#cards .cover img')[i].naturalWidth ===
            640,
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
