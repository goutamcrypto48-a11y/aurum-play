import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const root=process.cwd();const dist=path.join(root,'dist');
const list=await fs.readdir(dist);for(const file of list.filter(f=>f.endsWith('.js'))){execFileSync(process.execPath,['--check',path.join(dist,file)],{stdio:'inherit'});}
const source=await Promise.all(list.filter(f=>/\.(html|js|css)$/.test(f)).map(f=>fs.readFile(path.join(dist,f),'utf8')));
const activeHosts=source.join('\n').match(/https?:\/\/(?!www\.w3\.org)[^\s"'<>]+/g)||[];
if(activeHosts.length)throw new Error('Review unexpected external URLs: '+activeHosts.join(', '));
for(const name of ['index.html','app.js','home.js','catalog.js','store.js','ui.js','games.js','game-rules.js','pages.js','workflows.js','styles.css','games.css','pages.css','workflows.css','studio.css'])await fs.access(path.join(dist,name));
for(const name of ['wingo','k3','fived','trx','motorace','rewards','hero','sum','tictactoe']){const stat=await fs.stat(path.join(dist,'assets',name+'.webp'));if(stat.size<1000)throw new Error('Invalid delivery raster asset '+name);}
console.log('PASS: JavaScript syntax, required modules, original raster assets, and external endpoint isolation.');
