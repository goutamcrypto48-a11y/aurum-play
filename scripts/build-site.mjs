import { readFile, rm, rename } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { siteTarget } from './site-target.mjs';

const target = siteTarget(process.env);
const dir = 'output/' + target;
await rm('output/site', { recursive: true, force: true });
execFileSync(process.execPath, ['scripts/build-hub.mjs', ...(target === 'staff' ? ['--staff'] : [])], { stdio: 'inherit' });
const state = JSON.parse(await readFile(dir + '/health.json', 'utf8'));
const html = await readFile(dir + '/index.html', 'utf8');
const paused = target === 'staff' && process.env.AURUM_STAFF_ACCESS !== 'mfa-required';
const matches = target === 'player' ? html.includes('id="guest-lobby"') :
  paused ? html.includes('Staff access is paused') : html.includes('data-staff="true"');
if (state.scope !== target || !matches || (state.access === 'paused') !== paused) {
  throw new Error('Build role or access mode mismatch');
}
await rename(dir, 'output/site');
console.log('Aurum deployment:', target, paused ? 'paused' : 'ready');
