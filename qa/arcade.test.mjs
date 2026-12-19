import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { createAccountStagingServer } from '../account-staging/server.mjs';
import { catalog } from '../account-staging/catalog.mjs';
test('catalog, all local launchers, input, restart, return and responsive widths', async (t) => {
  const server = createAccountStagingServer({
    publishableKey: 'sb_publishable_mock_01234567890123456789',
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  });
  t.after(() => browser.close());
  let errors = [];
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const width of [360, 768, 1366, 320]) {
    const p = await browser.newPage({
      viewport: { width, height: 820 },
      hasTouch: true,
    });
    p.setDefaultTimeout(4500);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text().slice(0, 120));
    });
    const check = async (id) => {
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        'overflow ' + width + ' ' + id,
      );
      assert.deepEqual(errors, [], id);
    };
    await p.goto(base);
    await p.locator('#guest-grid .guest-card').first().waitFor();
    assert.equal(await p.locator('#guest-grid .guest-card').count(),72);
    assert.equal(await p.locator('#access').isVisible(),false);
    await p.fill('#guest-search','chess');
    assert.equal(await p.locator('#guest-grid .guest-card').count(),1);
    const chess=p.locator('#guest-grid a.guest-card');
    assert.equal(await chess.getAttribute('href'),'/arcade/#game=chess');
    await chess.tap();
    await p.locator('.stage-chess .matrix').waitFor();
    await p.goto(base);
    await p.locator('#guest-grid [data-guest-target="game:sum"]').tap();
    await p.locator('#login').waitFor();
    assert.match(await p.locator('#auth-destination').innerText(),/Sum Sprint/);
    await check('login');
    if (process.env.QA_CAPTURE)
      await p.screenshot({ path: '/tmp/auth' + width + '.png' });
    await p.locator('#back-to-lobby').tap();
    assert.equal(await p.locator('#access').isVisible(),false);
    await p.locator('[data-guest-auth="signup"]').tap();
    await p.locator('#signup').waitFor();
    assert.equal(await p.locator('#signup input[name=display_name]').isVisible(),true);
    assert.equal(await p.locator('#signup input[name=password]').getAttribute('minlength'),'12');
    assert.equal(await p.locator('#signup input[name=accepted]').isChecked(),false);
    await p.locator('#back-to-lobby').tap();
    await p.goto(base+'/#play=chess');
    await p.locator('#login').waitFor();
    assert.match(await p.locator('#auth-destination').innerText(),/Chess/);
    await p.goto(base + '/arcade/');
    await p.locator('#cards .game-card').first().waitFor();
    assert.equal(await p.locator('#cards .game-card').count(), 72);
    assert.equal(await p.locator('#cards a').count(), 7);
    await check('catalog');
    if (process.env.QA_CAPTURE)
      await p.screenshot({ path: '/tmp/gallery' + width + '.png' });
    await p.fill('#search', 'chess');
    assert.equal(await p.locator('#cards .game-card').count(), 1);
    await p.fill('#search', '');
    if (width === 360 || process.env.QA_FULL) {
      for (const { id, number: n } of catalog.slice(7)) {
        console.log(width, id);
        await p.locator('#cards [data-open="' + id + '"]').tap();
        await p.locator('#stage > *').first().waitFor();
        await check(id);
        const art=await p.evaluate(async()=>{
          const cover=document.getElementById('detail-cover'),mini=document.getElementById('mini-cover');
          await Promise.all([cover.decode(), mini.decode()]);
          return [cover.naturalWidth, cover.naturalHeight, mini.currentSrc===cover.currentSrc, mini.clientWidth>0,document.querySelector('#game-help').textContent.length>12];
        });
        assert.ok(art[0]>=512&&art[1]>=320&&Math.abs(art[0]/art[1]-1.6)<0.01,id+' cover must decode at a useful landscape resolution');
        assert.deepEqual(art.slice(2),[true,width<=960,true],id);
        if(id==='jigsaw'){
          const pos=await p.locator('.jigsaw button').evaluateAll(nodes=>nodes.map(tile=>getComputedStyle(tile).backgroundPosition));
          assert.equal(new Set(pos).size,12);
        }
        if(id==='chess'){
          assert.equal(await p.locator('.matrix .ebony').count(),16);
          assert.equal(await p.locator('.matrix .ivory').count(),16);
        }
        // Score bursts add a temporary canvas to the body, even in card games.
        const playfield = p.locator('#stage canvas');
        if (await playfield.count()) {
          assert.equal(await playfield.count(), 1, id);
          await p.getByRole('button', { name: 'Start', exact: true }).tap();
          await playfield.tap({ position: { x: 83, y: 75 } });
          const b = p.locator('#controls button').nth(2);
          if (await b.count()) await b.tap();
          if ((await p.locator('.result').count()) === 0)
            await p.getByRole('button', { name: 'Pause', exact: true }).tap();
        } else if (n === 16) {
          const cells = p.locator('.matrix button');
          await cells.nth(52).tap();
          await cells.nth(36).tap();
          assert.match(await p.locator('#stats').innerText(), /black/i);
        } else if (n === 34) {
          for (let word of ['BALL', 'AREA', 'LEAD', 'LADS']) {
            await p.fill('#controls input', word);
            await p.getByRole('button', { name: 'Submit', exact: true }).tap();
          }
          await p.locator('.result').waitFor();
        } else if (n === 35) {
          await p.fill('#controls input', 'crane');
          await p.getByRole('button', { name: 'Submit', exact: true }).tap();
        } else if (n === 18 || n === 20) await p.getByText('Roll die').tap();
        else if (n === 31 || n === 43)
          await p.getByRole('button', { name: '↑', exact: true }).tap();
        else if (n === 21) await p.locator('.hint').first().tap();
        else if (n === 52) {
          await p.locator('.matrix button').nth(8).tap();
          await p.locator('.matrix button').nth(2).tap();
        } else {
          const first = p
            .locator('#stage button:enabled,#controls button:enabled')
            .first();
          if (await first.count()) await first.tap();
        }
        await check(id);
        await p.locator('#restart').tap();
        await p.locator('#stage > *').first().waitFor();
        await check(id);
        await p.locator('#back').tap();
        await p.locator('#lobby').waitFor();
      }
    }
    await p.close();
  }
  assert.deepEqual(errors, []);
});

test('an interrupted game download can resume on the same title after reconnect', async (t) => {
  const server = createAccountStagingServer({
    publishableKey: 'sb_publishable_mock_01234567890123456789',
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  });
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 360, height: 740 } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const url =
    'http://127.0.0.1:' + server.address().port + '/arcade/#game=chess';
  await p.route('**/arcade/chess.mjs', (r) => r.abort('internetdisconnected'), {
    times: 1,
  });
  await p.goto(url);
  const reload = p.getByRole('button', { name: 'Reload game' });
  await reload.waitFor();
  await p.context().setOffline(true);
  await p.waitForFunction(
    () => document.querySelector('#controls button')?.disabled,
  );
  await p.context().setOffline(false);
  await reload.click();
  await p.locator('#stage .matrix button').first().waitFor();
  assert.equal(p.url(), url);
  assert.equal(await p.locator('#stage .matrix button').count(), 64);
  assert.deepEqual(errors, []);
});
test('two-player fleet hides both boards on handover and restores solo on restart', async (t) => {
  const server = createAccountStagingServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  });
  t.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 320, height: 700 },
    hasTouch: true,
  });
  p.setDefaultTimeout(5000);
  await p.goto(
    'http://127.0.0.1:' + server.address().port + '/arcade/#game=battleships',
  );
  const tap = (name) => p.getByRole('button', { name, exact: true }).tap();
  const board = p.locator('#stage .matrix button');
  await tap('Two players');
  assert.equal(await board.count(), 0);
  await tap('Ready · Gold');
  await tap('My fleet');
  assert.equal(
    (await board.allTextContents()).filter((x) => x === '◆').length,
    17,
  );
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  );
  await tap('Return to search');
  await board.first().tap();
  assert.equal(await board.count(), 0);
  await tap('Ready · Blue');
  assert.equal((await board.allTextContents()).join(''), '');
  const ended = await p.evaluate(() => {
    const click = () => document.querySelector('#controls button').click();
    for (let i = 1; i < 200 && !document.querySelector('#stage .result'); i++) {
      document.querySelector('#stage .matrix button:enabled').click();
      if (!document.querySelector('#stage .result')) click();
    }
    return document.querySelector('#stage .result')?.textContent;
  });
  assert.match(ended, /wins/);
  await p.locator('#restart').tap();
  await p.getByText('Two players', { exact: true }).waitFor();
  assert.equal(await board.count(), 64);
});

test('restoring a cached arcade page remounts the current game',async t=>{
 const server=createAccountStagingServer({publishableKey:'sb_publishable_mock_01234567890123456789'});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 const errors=[];p.on('pageerror',error=>errors.push(error.message));
 await p.goto('http://127.0.0.1:'+server.address().port+'/arcade/#game=chess');
 await p.locator('#stage .matrix button').first().waitFor();
 await p.evaluate(()=>{
   window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
 });
 await p.locator('#stage .matrix button').first().waitFor();
 await p.locator('#stage .matrix button').nth(52).tap();
 await p.locator('#stage .matrix button').nth(36).tap();
 assert.match(await p.locator('#stats').innerText(),/black/i);
 assert.deepEqual(errors,[]);
});
