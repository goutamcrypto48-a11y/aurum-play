import {catalog,premieres} from './catalog.mjs';
import {STAGING_ORIGIN} from './profile-api.mjs';
export const headers={'Cache-Control':'no-store','Content-Security-Policy':`default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; worker-src 'self'; manifest-src 'self'; connect-src 'self' ${STAGING_ORIGIN} ${STAGING_ORIGIN.replace('https:','wss:')}; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
export function routes(staff){
 const map=new Map();
 const add=(path,file=path.slice(1))=>{
   const type={woff2:'font/woff2',txt:'text/plain',png:'image/png',html:'text/html',mjs:'text/javascript',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',webmanifest:'application/manifest+json'}[file.split('.').pop()];
   map.set(path,[new URL(file,import.meta.url),type]);
 };
 const prefix=staff?'../staff/':'';
 add('/',prefix+'index.html');add('/panel.mjs',prefix+'panel.mjs');add('/puzzles.mjs',prefix+'puzzles.mjs');
 for(const path of ['account.css','payments.mjs','utr.mjs','live.mjs','account.mjs','profile-api.mjs','shared.mjs','auth-input.mjs'])add('/'+path);
 add('/assets/aurum-mark.svg','../source-import/dist/assets/aurum-mark.svg');
 if(staff){add('/auth-qr.mjs','upi-qr.mjs');add('/staff.css','../staff/staff.css');add('/statement.mjs','../staff/statement.mjs');}
 if(!staff){
   for(const file of ['kit.mjs','effects.mjs','tailwind.css','outfit.woff2','licenses.txt'])add('/ui/'+file);
   add('/upi.mjs');add('/upi-qr.mjs');
   add('/guide/','guide.html');add('/practice.mjs');add('/daily.mjs');add('/progression.mjs');add('/feedback.mjs');add('/catalog.mjs');add('/gold.css');add('/playroom.css');add('/art/category-pieces.webp');add('/art/favicon.png');
   for(const name of ['emblem','hero-small','hero-wide','arcade-icons','scene-horizon','scene-felt','scene-temple','scene-reef','canvas-action','canvas-sports','canvas-worlds','dom-board','dom-play','dom-surfaces','dom-car','dom-car-horizontal',...catalog.map(g=>g.cover)])add('/art/'+name+'.webp');
   add('/art/neo-skill.webp');
   add('/arcade/premieres.mjs');add('/arcade/premieres.css');
   for(const file of ['play-pieces','javelin','hand-duel','crown-flip',...premieres.map(g=>g.cover)])add('/art/'+file+'.webp');
   for(const file of ['club','engine','table','logic','motion','chess','sports','neo-motion','canvas-art'])add('/arcade/'+file+'.mjs');
   add('/arcade/','arcade/index.html');
   for(const name of ['style.css','tables.css','dom-art.css','app.mjs','rules.mjs'])add('/arcade/'+name);
   for(const name of ['fived','hero','k3','motorace','rewards','trx','wingo','sum','tictactoe'])add('/assets/'+name+'.webp','../source-import/dist/assets/'+name+'.webp');
   add('/manifest.webmanifest');add('/sw.js');
 }
 return map;
}
