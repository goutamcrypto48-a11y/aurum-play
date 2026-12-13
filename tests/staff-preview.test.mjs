import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {previewContent} from '../staff/preview.mjs';
import {sections} from '../staff/panel.mjs';
import {routes} from '../account-staging/routes.mjs';
test('staff UI preview is available only in staff build and renders all sample sections',()=>{
 for(const path of ['/preview/','/preview.mjs']){assert.ok(routes(true).has(path));assert.equal(routes(false).has(path),false);}
 for(const section of sections)assert.ok(previewContent(section).length>50);
 assert.match(previewContent('Overview'),/Example dashboard activity/);
 assert.match(previewContent('Customers'),/example-a@example.invalid/);
 assert.match(previewContent('Rooms'),/DEMO-ROOM-01/);
 assert.equal(previewContent('Unknown'),'');
});
test('demo is isolated from live authentication and network calls',async()=>{
 const html=await readFile(new URL('../staff/preview.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../staff/preview.mjs',import.meta.url),'utf8');
 assert.match(html,/Read-only preview — example data/);assert.match(html,/connect-src 'none'/);assert.match(html,/form-action 'none'/);
 assert.doesNotMatch(html,/account\.mjs|profile-api\.mjs/);
 assert.doesNotMatch(js,/\bfetch\s*\(|createProfileApi|localStorage|sessionStorage|XMLHttpRequest|WebSocket/);
 assert.match(js,/control\.disabled=true/);assert.match(js,/event\.preventDefault\(\)/);
});
