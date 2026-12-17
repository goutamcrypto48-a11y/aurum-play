import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,access} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {routes} from '../account-staging/routes.mjs';
import {catalog,catalogArtPath} from '../account-staging/catalog.mjs';
import {emitAssets} from '../scripts/static-assets.mjs';

test('public assets use versioned paths and auth and arcade documents retain independent CSPs',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'aurum-static-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const player=routes(false);
 await emitAssets(dir,player);
 const content=path=>readFile(join(dir,path),'utf8');
 const html=await content('index.html'),arcade=await content('arcade/index.html');
 const id=html.match(/\/static\/([a-f0-9]{20})\/account.mjs/)[1];
 assert.ok(arcade.includes('/static/'+id+'/arcade/app.mjs'));
 assert.ok((await content('/static/'+id+'/catalog.mjs')).includes('/art/'+id+'/'));
 assert.ok((await content('/static/'+id+'/account.mjs')).includes("fetch('/config.json'"));
 assert.ok(html.includes('href="/manifest.webmanifest"'));
 for(const g of catalog){
   assert.match(catalogArtPath(g),/\.webp$/);
   await access(join(dir,'art',id,g.cover+'.webp'));
 }
 assert.equal([...player.keys()].filter(k=>k.startsWith('/art/')&&k.endsWith('.svg')).length,0);
 const {headers}=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url)));
 const header=(src,key='Cache-Control')=>headers.filter(x=>x.source===src).flatMap(x=>x.headers).find(h=>h.key===key)?.value;
 assert.equal(header('/(.*)'),undefined);
 for(const path of ['art','assets','static'])assert.equal(header('/'+path+'/:version/:file*'),'public, max-age=31536000, immutable');
 for(const path of ['/','/arcade/','/guide/','/sw.js'])assert.equal(header(path),'public, max-age=0, must-revalidate');
 assert.equal(header('/config.json'),'private, no-store');
 assert.match(header('/arcade(.*)','Content-Security-Policy'),/connect-src 'none'/);
 assert.match(header('/','Content-Security-Policy'),/frame-ancestors 'none'/);
});
