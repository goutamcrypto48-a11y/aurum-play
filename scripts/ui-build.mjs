// The two existing Vercel projects use a dependency-free build. Commit these
// reproducible first-party CDN files whenever the UI dependency lock changes.
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {copyFile,readFile,writeFile,mkdir} from 'node:fs/promises';
const dir='account-staging/ui/';
await mkdir(dir,{recursive:true});
await build({entryPoints:['scripts/ui-vendor.mjs'],bundle:true,platform:'browser',format:'esm',target:'es2020',minify:true,legalComments:'inline',outfile:dir+'kit.mjs'});
execFileSync(process.execPath,['node_modules/@tailwindcss/cli/dist/index.mjs','-i','scripts/ui-input.css','-o',dir+'tailwind.css','--minify']);
await copyFile('node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2',dir+'outfit.woff2');
const parts=['GSAP · https://gsap.com/standard-license/'];
for(const pkg of ['tailwindcss','canvas-confetti','lucide','howler','@fontsource-variable/outfit']){
 const file='node_modules/'+pkg+'/LICENSE'+(pkg==='howler'?'.md':'');
 parts.push(pkg+'\n'+(await readFile(file,'utf8')).trim());
}
await writeFile(dir+'licenses.txt',parts.join('\n\n').replace(/[ \t]+$/gm,'')+'\n');
