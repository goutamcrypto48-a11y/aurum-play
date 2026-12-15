// Local cold page loads. Block external requests and never send account credentials.
import { chromium } from '@playwright/test';
import { createAccountStagingServer } from '../account-staging/server.mjs';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
try {
  for (const staff of [false, true]) {
    const s = createAccountStagingServer({
      publishableKey: 'sb_publishable_mock_01234567890123456789',
      staff,
    });
    await new Promise((r) => s.listen(0, '127.0.0.1', r));
    try {
      const origin = 'http://127.0.0.1:' + s.address().port;
      for (const path of staff ? ['/'] : ['/', '/arcade/', '/guide/']) {
        for (const width of [360, 768, 1366]) {
          const p = await browser.newPage({
            viewport: { width, height: 820 },
            serviceWorkers: 'block',
          });
          await p.route('**/*', (r) =>
            new URL(r.request().url()).origin === origin
              ? r.continue()
              : r.abort(),
          );
          const errors = [];
          p.on('pageerror', (e) => errors.push(e.name));
          await p.goto(origin + path);
          await p.waitForLoadState('networkidle');
          const result = await p.evaluate(() => {
            const r = performance.getEntriesByType('resource');
            const size = (rows) =>
              rows.reduce((sum, x) => sum + x.encodedBodySize, 0);
            return {
              domMs: Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),
              bytes: size([
                ...performance.getEntriesByType('navigation'),
                ...r,
              ]),
              js: size(r.filter((x) => x.name.endsWith('.mjs'))),
              images: r.filter((x) => x.initiatorType === 'img').length,
              overflow: document.documentElement.scrollWidth > innerWidth,
            };
          });
          console.log(
            JSON.stringify({ staff, path, width, ...result, errors }),
          );
          if (errors.length || result.overflow) process.exitCode = 1;
          await p.close();
        }
      }
    } finally {
      s.close();
    }
  }
} finally {
  await browser.close();
}
